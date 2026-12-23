// Caminho completo de um serviço no contrato do DNIT, com Neto, Bruno e Carol.
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { anexar, obterArquivoDoAnexo, removerAnexo } from "@/nucleo/anexos";
import { criarContrato, editarContrato, listarContratos, obterContrato } from "@/nucleo/contratos";
import {
  abrirMedicao,
  excluirMedicaoAberta,
  fecharMedicao,
  incluirNaMedicao,
  listarMedicoes,
  previaMedicao,
  retirarDaMedicao,
} from "@/nucleo/medicoes";
import {
  adicionarCusto,
  alterarCusto,
  aprovarCusto,
  aprovarServico,
  cancelarServico,
  criarServico,
  definirValorFinal,
  editarServico,
  listarServicos,
  obterServico,
  registrarAutorizacao,
  registrarOrcamento,
  removerCusto,
} from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = hojeManaus(); // dia de Manaus (o UTC já vira o dia seguinte às 20h)

describe.skipIf(!temBanco)("serviços e medição (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let carol: Ator;
  let contratoId: string;
  let pastaUploads: string;

  /** Leva um serviço até AUTORIZADO com o valor final informado. */
  async function servicoAutorizado(valorFinal: number, titulo = "Serviço") {
    const s = await criarServico(bruno, contratoId, { titulo, local: "BR-174 km 10" });
    await registrarOrcamento(carol, s.id, valorFinal - 100);
    await aprovarServico(neto, s.id, valorFinal);
    await registrarAutorizacao(bruno, s.id, { data: HOJE, referencia: "OF-1" });
    return s;
  }

  beforeAll(async () => {
    await limparTudo();
    pastaUploads = await mkdtemp(path.join(os.tmpdir(), "ab-int-"));
    process.env.UPLOAD_DIR = pastaUploads;
    const u = await Promise.all([
      criarUsuarioTeste("ADMIN", "neto"),
      criarUsuarioTeste("OPERACIONAL", "bruno"),
      criarUsuarioTeste("ORCAMENTO", "carol"),
    ]);
    [neto, bruno, carol] = u.map((x) => ({ id: x.id, papel: x.papel }));
  });

  afterAll(async () => {
    await rm(pastaUploads, { recursive: true, force: true });
    await prisma.$disconnect();
  });

  describe("contratos", () => {
    it("Neto cria o DNIT: R$ 900.000 em 20 meses", async () => {
      const c = await criarContrato(neto, {
        nome: "DNIT",
        orgao: "DNIT",
        limiteCentavos: 90000000,
        prazoMeses: 20,
        dataInicio: "2026-12-01",
      });
      contratoId = c.id;
      const dto = await obterContrato(neto, contratoId);
      expect(dto.financeiro).toEqual({ limite: 90000000, faturado: 0, emMedicao: 0, saldo: 90000000 });
    });

    it("só o Neto cria contrato; Bruno vê o contrato sem os valores", async () => {
      await expect(
        criarContrato(bruno, { nome: "X", limiteCentavos: 100, prazoMeses: 1 }),
      ).rejects.toThrow(ErroPermissao);
      const lista = await listarContratos(bruno);
      expect(lista.map((c) => c.nome)).toEqual(["DNIT"]);
      expect(lista[0].financeiro).toBeNull();
      await expect(listarContratos({ id: "x", papel: "RH" })).rejects.toThrow(ErroPermissao);
    });

    it("nome repetido é recusado", async () => {
      await expect(
        criarContrato(neto, { nome: "DNIT", limiteCentavos: 100, prazoMeses: 1 }),
      ).rejects.toThrow(/Já existe/);
    });
  });

  describe("caminho de um serviço", () => {
    let servicoId: string;

    it("1. Bruno registra o serviço (número sequencial) e Carol não pode registrar", async () => {
      const s1 = await criarServico(bruno, contratoId, { titulo: "Troca de telhado", local: "Posto PRF" });
      const s2 = await criarServico(bruno, contratoId, { titulo: "Pintura", local: "Sede" });
      expect([s1.numero, s2.numero]).toEqual([1, 2]);
      expect(s1.status).toBe("REGISTRADO");
      servicoId = s1.id;
      await expect(criarServico(carol, contratoId, { titulo: "X", local: "Y" })).rejects.toThrow(ErroPermissao);
    });

    it("Bruno lança cotações; ficam aguardando aprovação", async () => {
      await adicionarCusto(bruno, servicoId, { tipo: "MATERIAL", descricao: "Telhas", fornecedor: "Loja A", valorCentavos: 300000 });
      await adicionarCusto(bruno, servicoId, { tipo: "MAO_DE_OBRA", descricao: "Equipe 3 dias", valorCentavos: 150000 });
      const s = await obterServico(bruno, servicoId);
      expect(s.custosPendentes).toBe(2);
      expect(s.totais.custosAprovados).toBe(0);
      expect(s.totais.custosPendentes).toBe(450000);
    });

    it("não pula etapas: sem orçamento não aprova; sem aprovação não autoriza", async () => {
      await expect(aprovarServico(neto, servicoId, 800000)).rejects.toThrow(/orçamento/);
      await expect(registrarAutorizacao(bruno, servicoId, { data: HOJE })).rejects.toThrow(/aprovação/);
    });

    it("2. Carol informa o orçamento; Bruno não pode orçar", async () => {
      await expect(registrarOrcamento(bruno, servicoId, 700000)).rejects.toThrow(ErroPermissao);
      const s = await registrarOrcamento(carol, servicoId, 700000);
      expect(s.status).toBe("ORCADO");
      await editarServico(bruno, servicoId, { titulo: "Troca de telhado (bloco B)", local: "Posto PRF" });
    });

    it("3. só o Neto aprova; ao aprovar, os custos pendentes são aprovados juntos", async () => {
      await expect(aprovarServico(bruno, servicoId, 900000)).rejects.toThrow(ErroPermissao);
      await expect(aprovarServico(neto, servicoId, 0)).rejects.toThrow(/maior que zero/);
      const s = await aprovarServico(neto, servicoId, 900000);
      expect(s.status).toBe("APROVADO");

      const ficha = await obterServico(neto, servicoId);
      expect(ficha.custosPendentes).toBe(0);
      expect(ficha.totais.custosAprovados).toBe(450000);
      expect(ficha.valorFinal).toBe(900000);
      expect(ficha.totais.lucro).toBe(450000);
      await expect(editarServico(bruno, servicoId, { titulo: "X", local: "Y" })).rejects.toThrow(/antes da aprovação/);
    });

    it("preço final e lucro nunca chegam para Bruno ou Carol", async () => {
      for (const ator of [bruno, carol]) {
        const ficha = await obterServico(ator, servicoId);
        expect(ficha.valorFinal).toBeNull();
        expect(ficha.totais.lucro).toBeNull();
        expect(ficha.verFinanceiro).toBe(false);
        expect(ficha.valorOrcado).toBe(700000);
        const lista = await listarServicos(ator, contratoId);
        expect(lista.every((s) => s.valorFinal === null)).toBe(true);
      }
      const doNeto = await listarServicos(neto, contratoId);
      expect(doNeto.find((s) => s.id === servicoId)?.valorFinal).toBe(900000);
    });

    it("custo que muda durante a obra passa pela aprovação do Neto", async () => {
      const telhas = (await obterServico(neto, servicoId)).custos.find((c) => c.descricao === "Telhas")!;
      await alterarCusto(bruno, telhas.id, { tipo: "MATERIAL", descricao: "Telhas", fornecedor: "Loja A", valorCentavos: 350000 });
      // Bruno muda de novo antes da aprovação: atualiza a mesma pendência.
      await alterarCusto(bruno, telhas.id, { tipo: "MATERIAL", descricao: "Telhas", fornecedor: "Loja B", valorCentavos: 340000 });

      let ficha = await obterServico(neto, servicoId);
      expect(ficha.custosPendentes).toBe(1);
      expect(ficha.totais.custosAprovados).toBe(450000); // ainda vale o valor antigo
      const novo = ficha.custos.find((c) => !c.aprovado)!;
      expect(novo.substituiId).toBe(telhas.id);

      await expect(aprovarCusto(bruno, novo.id)).rejects.toThrow(ErroPermissao);
      await aprovarCusto(neto, novo.id);
      ficha = await obterServico(neto, servicoId);
      expect(ficha.totais.custosAprovados).toBe(490000);
      expect(ficha.totais.lucro).toBe(410000);
      expect(ficha.custosAnteriores.map((c) => c.id)).toContain(telhas.id);
    });

    it("custo aprovado só o Neto retira; pendente quem lançou apaga", async () => {
      const extra = await adicionarCusto(bruno, servicoId, { tipo: "OUTRO", descricao: "Frete", valorCentavos: 5000 });
      await removerCusto(bruno, extra.id);
      const mao = (await obterServico(neto, servicoId)).custos.find((c) => c.descricao === "Equipe 3 dias")!;
      await expect(removerCusto(bruno, mao.id)).rejects.toThrow(/administrador/);

      const doNeto = await adicionarCusto(neto, servicoId, { tipo: "OUTRO", descricao: "Gasolina", valorCentavos: 10000 });
      expect(doNeto.aprovado).toBe(true);
      await removerCusto(neto, doNeto.id);
    });

    it("4. Bruno registra a autorização da fiscal (data no futuro é recusada)", async () => {
      await expect(registrarAutorizacao(bruno, servicoId, { data: "2999-01-01" })).rejects.toThrow(/futuro/);
      const s = await registrarAutorizacao(bruno, servicoId, { data: HOJE, referencia: "Ofício 12/2026" });
      expect(s.status).toBe("AUTORIZADO");
      await definirValorFinal(neto, servicoId, 950000);
    });

    it("anexos: envia, baixa e só quem enviou ou o Neto apaga", async () => {
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
      const foto = await anexar(bruno, servicoId, "FOTO", {
        nome: "C:\\fotos\\telhado.png",
        mime: "image/png",
        conteudo: png,
      });
      expect(foto.nomeOriginal).toBe("telhado.png");
      const arquivo = await obterArquivoDoAnexo(carol, foto.id);
      expect(arquivo.conteudo).toEqual(png);

      await expect(removerAnexo(carol, foto.id)).rejects.toThrow(/Só quem enviou/);
      await expect(
        anexar(bruno, servicoId, "FOTO", { nome: "x.exe", mime: "application/x-msdownload", conteudo: Buffer.from("x") }),
      ).rejects.toThrow(/não aceito/);
      await removerAnexo(bruno, foto.id);
    });

    it("o histórico registra quem fez cada passo", async () => {
      const ficha = await obterServico(neto, servicoId);
      const acoes = ficha.historico.map((h) => `${h.usuario}: ${h.acao}`);
      expect(acoes).toContain("bruno: Serviço registrado");
      expect(acoes).toContain("carol: Orçamento informado");
      expect(acoes).toContain("neto: Serviço aprovado e valor final definido");
      expect(acoes).toContain("bruno: Autorização da fiscal registrada");
    });
  });

  describe("medição e saldo", () => {
    let medicaoId: string;

    it("abre a medição do mês; não deixa abrir duas ao mesmo tempo", async () => {
      await expect(abrirMedicao(bruno, contratoId, "2026-12")).rejects.toThrow(ErroPermissao);
      const m = await abrirMedicao(neto, contratoId, "2026-12");
      medicaoId = m.id;
      await expect(abrirMedicao(neto, contratoId, "2027-01")).rejects.toThrow(/Já existe uma medição aberta/);
    });

    it("só entra serviço autorizado; incluir não muda o saldo", async () => {
      const lista = await listarServicos(neto, contratoId);
      const pintura = lista.find((s) => s.titulo === "Pintura")!;
      await expect(incluirNaMedicao(neto, medicaoId, pintura.id)).rejects.toThrow(/autorizados/);

      const telhado = lista.find((s) => s.status === "AUTORIZADO")!;
      await incluirNaMedicao(neto, medicaoId, telhado.id);
      await expect(incluirNaMedicao(neto, medicaoId, telhado.id)).rejects.toThrow(/já está nesta medição/);

      const c = await obterContrato(neto, contratoId);
      expect(c.financeiro).toMatchObject({ saldo: 90000000, emMedicao: 950000, faturado: 0 });
    });

    it("prévia mostra o total e o saldo depois, antes de confirmar", async () => {
      const outro = await servicoAutorizado(7050000, "Reforma de banheiro");
      await incluirNaMedicao(neto, medicaoId, outro.id);
      const previa = await previaMedicao(neto, medicaoId);
      expect(previa.total).toBe(8000000);
      expect(previa.saldoAtual).toBe(90000000);
      expect(previa.saldoDepois).toBe(82000000);
      expect(previa.ultrapassaLimite).toBe(false);
    });

    it("retirar e cancelar tiram o serviço da medição aberta", async () => {
      const temp = await servicoAutorizado(1000, "Temporário");
      await incluirNaMedicao(neto, medicaoId, temp.id);
      await retirarDaMedicao(neto, medicaoId, temp.id);
      await incluirNaMedicao(neto, medicaoId, temp.id);
      await cancelarServico(neto, temp.id, "Lançado por engano");
      const previa = await previaMedicao(neto, medicaoId);
      expect(previa.servicos.map((s) => s.titulo)).not.toContain("Temporário");
    });

    it("5. fechar a medição: saldo cai de R$ 900.000 para R$ 820.000", async () => {
      await expect(fecharMedicao(bruno, medicaoId)).rejects.toThrow(ErroPermissao);
      const total = await fecharMedicao(neto, medicaoId);
      expect(total).toBe(8000000);

      const c = await obterContrato(neto, contratoId);
      expect(c.financeiro).toEqual({ limite: 90000000, faturado: 8000000, emMedicao: 0, saldo: 82000000 });

      const servicos = await listarServicos(neto, contratoId, { status: ["MEDIDO"] });
      expect(servicos).toHaveLength(2);
    });

    it("medição fechada não muda e não fecha de novo; serviço cobrado não muda de valor", async () => {
      await expect(fecharMedicao(neto, medicaoId)).rejects.toThrow(/já foi fechada/);
      const medido = (await listarServicos(neto, contratoId, { status: ["MEDIDO"] }))[0];
      await expect(retirarDaMedicao(neto, medicaoId, medido.id)).rejects.toThrow(/já foi fechada/);
      await expect(definirValorFinal(neto, medido.id, 1)).rejects.toThrow(/antes da medição fechar/);
      await expect(cancelarServico(neto, medido.id, "x")).rejects.toThrow(/não pode mais/);
    });

    it("não cobra o mesmo serviço duas vezes", async () => {
      const m2 = await abrirMedicao(neto, contratoId, "2027-01");
      const medido = (await listarServicos(neto, contratoId, { status: ["MEDIDO"] }))[0];
      await expect(incluirNaMedicao(neto, m2.id, medido.id)).rejects.toThrow(/duas vezes/);
      await excluirMedicaoAberta(neto, m2.id);
    });

    it("não cobra acima do limite do contrato", async () => {
      const pequeno = await criarContrato(neto, { nome: "Contrato pequeno", limiteCentavos: 100000, prazoMeses: 1 });
      const s = await criarServico(bruno, pequeno.id, { titulo: "Caro", local: "X" });
      await registrarOrcamento(carol, s.id, 100);
      await aprovarServico(neto, s.id, 100001);
      await registrarAutorizacao(bruno, s.id, { data: HOJE });
      const m = await abrirMedicao(neto, pequeno.id, "2026-12");
      await incluirNaMedicao(neto, m.id, s.id);

      expect((await previaMedicao(neto, m.id)).ultrapassaLimite).toBe(true);
      await expect(fecharMedicao(neto, m.id)).rejects.toThrow(/acima do limite/);
      expect((await obterContrato(neto, pequeno.id)).financeiro?.saldo).toBe(100000);

      // Neto ajusta o valor para caber no saldo e fecha.
      await definirValorFinal(neto, s.id, 100000);
      expect(await fecharMedicao(neto, m.id)).toBe(100000);
      expect((await obterContrato(neto, pequeno.id)).financeiro?.saldo).toBe(0);
    });

    it("limite não pode ficar abaixo do já cobrado; lista de medições com totais", async () => {
      await expect(
        editarContrato(neto, contratoId, { nome: "DNIT", limiteCentavos: 7000000, prazoMeses: 20, ativo: true }),
      ).rejects.toThrow(/abaixo do que já foi cobrado/);
      const medicoes = await listarMedicoes(neto, contratoId);
      expect(medicoes).toEqual([
        expect.objectContaining({ referencia: "2026-12", status: "FECHADA", total: 8000000, qtdServicos: 2 }),
      ]);
    });

    it("dois fechamentos ao mesmo tempo: só um passa", async () => {
      const s = await servicoAutorizado(1000, "Concorrência");
      const m = await abrirMedicao(neto, contratoId, "2027-02");
      await incluirNaMedicao(neto, m.id, s.id);
      const resultados = await Promise.allSettled([fecharMedicao(neto, m.id), fecharMedicao(neto, m.id)]);
      expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await obterContrato(neto, contratoId)).financeiro?.faturado).toBe(8001000);
    });

    it("lista separa o faturado e o que está em montagem por contrato, sem expor valores", async () => {
      const vazio = await criarContrato(neto, { nome: "Sem movimento", limiteCentavos: 12345, prazoMeses: 6 });
      const s = await servicoAutorizado(32105, "Em montagem");
      const m = await abrirMedicao(neto, contratoId, "2027-03");
      await incluirNaMedicao(neto, m.id, s.id);
      const lista = await listarContratos(neto);
      expect(lista.find((c) => c.id === contratoId)?.financeiro).toEqual({
        limite: 90000000, faturado: 8001000, emMedicao: 32105, saldo: 81999000,
      });
      expect(lista.find((c) => c.id === vazio.id)?.financeiro).toEqual({
        limite: 12345, faturado: 0, emMedicao: 0, saldo: 12345,
      });
      for (const c of lista) expect(c).toEqual(await obterContrato(neto, c.id));
      expect((await listarContratos(carol)).every((c) => c.financeiro === null)).toBe(true);
    });
  });
});
