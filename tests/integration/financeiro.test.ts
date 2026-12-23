// Contas a pagar, custo real por serviço, lembretes e pagamentos da equipe.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { somarDias, somarMeses, vencimentoDaRegra } from "@/dominio/calendario";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { criarContrato } from "@/nucleo/contratos";
import {
  criarDespesa,
  desfazerPagamento,
  editarDespesa,
  excluirDespesa,
  gerarContaDoCusto,
  listarDespesas,
  obterDespesa,
  pagarDespesa,
} from "@/nucleo/despesas";
import { alterarPagamentoFixo, criarPagamentoFixo, garantirPagamentosFixos, listarEquipe } from "@/nucleo/equipe";
import { lembretes } from "@/nucleo/lembretes";
import {
  adicionarCusto,
  aprovarServico,
  criarServico,
  obterServico,
  registrarOrcamento,
} from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = hojeManaus();
const MES = mesAtualManaus();

describe.skipIf(!temBanco)("financeiro (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let carol: Ator;
  let josy: Ator;
  let contratoId: string;
  let servicoId: string;

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([
      criarUsuarioTeste("ADMIN", "neto"),
      criarUsuarioTeste("OPERACIONAL", "bruno"),
      criarUsuarioTeste("ORCAMENTO", "carol"),
      criarUsuarioTeste("RH", "josy"),
    ]);
    [neto, bruno, carol, josy] = u.map((x) => ({ id: x.id, papel: x.papel }));
    contratoId = (await criarContrato(neto, { nome: "DNIT", limiteCentavos: 90000000, prazoMeses: 20 })).id;

    const s = await criarServico(bruno, contratoId, { titulo: "Telhado", local: "Posto" });
    servicoId = s.id;
    await adicionarCusto(bruno, servicoId, { tipo: "MATERIAL", descricao: "Telhas", fornecedor: "Loja A", valorCentavos: 300000 });
    await adicionarCusto(bruno, servicoId, { tipo: "MAO_DE_OBRA", descricao: "Equipe", valorCentavos: 150000 });
    await registrarOrcamento(carol, servicoId, 500000);
    await aprovarServico(neto, servicoId, 900000);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe("contas a pagar", () => {
    it("só o Neto lança contas", async () => {
      const dados = { categoria: "GASOLINA", descricao: "Gasolina", valorCentavos: 20000, vencimento: HOJE };
      await expect(criarDespesa(bruno, contratoId, dados)).rejects.toThrow(ErroPermissao);
      await expect(criarDespesa(josy, contratoId, dados)).rejects.toThrow(ErroPermissao);
      const c = await criarDespesa(neto, contratoId, dados);
      expect(c.pagoEm).toBeNull();
    });

    it("valida categoria, valor e data", async () => {
      const base = { categoria: "BOLETO", descricao: "Luz", valorCentavos: 100, vencimento: HOJE };
      await expect(criarDespesa(neto, contratoId, { ...base, categoria: "XYZ" })).rejects.toThrow(/Categoria/);
      await expect(criarDespesa(neto, contratoId, { ...base, valorCentavos: 0 })).rejects.toThrow(/maior que zero/);
      await expect(criarDespesa(neto, contratoId, { ...base, vencimento: "2026-02-31" })).rejects.toThrow(/data válida/);
    });

    it("conta gerada do custo vira custo real e ajusta o lucro do serviço", async () => {
      let ficha = await obterServico(neto, servicoId);
      expect(ficha.totais.lucro).toBe(450000); // 9.000 − 3.000 − 1.500 (estimado)
      const telhas = ficha.custos.find((c) => c.descricao === "Telhas")!;

      const conta = await gerarContaDoCusto(neto, telhas.id, somarDias(HOJE, 3));
      expect(conta.categoria).toBe("MATERIAL");
      expect(conta.favorecido).toBe("Loja A");
      await expect(gerarContaDoCusto(neto, telhas.id)).rejects.toThrow(/já tem uma conta/);

      // A loja cobrou R$ 3.200: o lucro cai R$ 200.
      await editarDespesa(neto, conta.id, {
        categoria: "MATERIAL",
        descricao: conta.descricao,
        favorecido: "Loja A",
        valorCentavos: 320000,
        vencimento: somarDias(HOJE, 3),
        servicoId,
        itemCustoId: telhas.id,
      });
      ficha = await obterServico(neto, servicoId);
      expect(ficha.totais).toMatchObject({ custoReal: 320000, custoEstimado: 150000, lucro: 430000 });
      expect(ficha.custos.find((c) => c.id === telhas.id)?.temConta).toBe(true);
      expect(ficha.contas).toHaveLength(1);

      // Pagou R$ 3.250 no fim: o custo real passa a ser o valor pago.
      await pagarDespesa(neto, conta.id, { pagoEm: HOJE, valorPagoCentavos: 325000 });
      ficha = await obterServico(neto, servicoId);
      expect(ficha.totais).toMatchObject({ custoReal: 325000, lucro: 425000 });
      await desfazerPagamento(neto, conta.id);

      // Bruno continua sem ver contas, custo real e lucro.
      const doBruno = await obterServico(bruno, servicoId);
      expect(doBruno.contas).toEqual([]);
      expect(doBruno.totais.lucro).toBeNull();
      expect(doBruno.totais.custoReal).toBe(0);
    });

    it("não liga conta a serviço de outro contrato nem a custo não aprovado", async () => {
      const outro = await criarContrato(neto, { nome: "SEMED", limiteCentavos: 1000000, prazoMeses: 12 });
      const base = { categoria: "MATERIAL", descricao: "X", valorCentavos: 100, vencimento: HOJE };
      await expect(criarDespesa(neto, outro.id, { ...base, servicoId })).rejects.toThrow(/neste contrato/);

      const pendente = await adicionarCusto(bruno, servicoId, { tipo: "OUTRO", descricao: "Frete", valorCentavos: 5000 });
      await expect(
        criarDespesa(neto, contratoId, { ...base, servicoId, itemCustoId: pendente.id }),
      ).rejects.toThrow(/não foi aprovado/);
    });

    it("pagar, desfazer e excluir", async () => {
      const c = await criarDespesa(neto, contratoId, { categoria: "ALIMENTACAO", descricao: "Almoço equipe", valorCentavos: 8000, vencimento: HOJE });
      await expect(pagarDespesa(neto, c.id, { pagoEm: somarDias(HOJE, 2) })).rejects.toThrow(/futuro/);
      await pagarDespesa(neto, c.id, { pagoEm: HOJE, valorPagoCentavos: 7500 });
      const paga = await obterDespesa(neto, c.id);
      expect(paga).toMatchObject({ situacao: "PAGA", valorPago: 7500, pagoEm: HOJE });

      await expect(pagarDespesa(neto, c.id, { pagoEm: HOJE })).rejects.toThrow(/já está paga/);
      await expect(excluirDespesa(neto, c.id)).rejects.toThrow(/Desfaça o pagamento/);
      await expect(
        editarDespesa(neto, c.id, { categoria: "ALIMENTACAO", descricao: "x", valorCentavos: 1, vencimento: HOJE }),
      ).rejects.toThrow(/já paga/);

      await desfazerPagamento(neto, c.id);
      expect((await obterDespesa(neto, c.id)).situacao).toBe("VENCE_HOJE");
      await excluirDespesa(neto, c.id);
      expect((await listarDespesas(neto, contratoId, { situacao: "todas" })).map((d) => d.id)).not.toContain(c.id);
    });

    it("lista abertas por vencimento e pagas separadas", async () => {
      const atrasada = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: "Boleto atrasado", valorCentavos: 1000, vencimento: somarDias(HOJE, -3) });
      const abertas = await listarDespesas(neto, contratoId);
      expect(abertas[0].id).toBe(atrasada.id);
      expect(abertas[0].situacao).toBe("ATRASADA");
      expect(abertas.every((d) => d.pagoEm === null)).toBe(true);
      const boletos = await listarDespesas(neto, contratoId, { situacao: "todas", categoria: "BOLETO" });
      expect(boletos.every((d) => d.categoria === "BOLETO")).toBe(true);
    });
  });

  describe("lembretes", () => {
    it("Neto vê atrasadas e o que vence em até 7 dias; o que vence depois não aparece", async () => {
      await criarDespesa(neto, contratoId, { categoria: "OUTRO", descricao: "Daqui 7 dias", valorCentavos: 100, vencimento: somarDias(HOJE, 7) });
      await criarDespesa(neto, contratoId, { categoria: "OUTRO", descricao: "Daqui 8 dias", valorCentavos: 100, vencimento: somarDias(HOJE, 8) });
      await criarDespesa(neto, contratoId, { categoria: "OUTRO", descricao: "Amanhã", valorCentavos: 100, vencimento: somarDias(HOJE, 1) });
      const grupos = await lembretes(neto);
      const por = Object.fromEntries(grupos.map((g) => [g.situacao, g.itens.map((i) => i.descricao)]));
      expect(por.ATRASADA).toContain("Boleto atrasado");
      expect(por.VENCE_AMANHA).toContain("Amanhã");
      expect(por.VENCE_7_DIAS).toContain("Daqui 7 dias");
      expect(grupos.flatMap((g) => g.itens).map((i) => i.descricao)).not.toContain("Daqui 8 dias");
    });

    it("quem não é do financeiro e não recebe pagamento fixo não vê contas", async () => {
      expect(await lembretes(bruno)).toEqual([]);
      expect(await lembretes(josy)).toEqual([]);
    });
  });

  describe("pagamentos da equipe", () => {
    const MES_PASSADO = somarMeses(MES, -1);
    const PROXIMO = somarMeses(MES, 1);
    let fixoBruno5: string;

    it("só o Neto cadastra; contas mensais são criadas nas datas certas e sem duplicar", async () => {
      await expect(
        criarPagamentoFixo(josy, { contratoId, pessoa: "Bruno", regra: "DIA_20", valorCentavos: 100 }),
      ).rejects.toThrow(ErroPermissao);

      const b5 = await criarPagamentoFixo(neto, { contratoId, pessoa: "Bruno", usuarioId: bruno.id, regra: "QUINTO_DIA_UTIL", valorCentavos: 150000, inicioCompetencia: MES_PASSADO });
      await criarPagamentoFixo(neto, { contratoId, pessoa: "Bruno", usuarioId: bruno.id, regra: "DIA_20", valorCentavos: 100000, inicioCompetencia: MES_PASSADO });
      await criarPagamentoFixo(neto, { contratoId, pessoa: "Carol", usuarioId: carol.id, regra: "QUINTO_DIA_UTIL", valorCentavos: 200000, inicioCompetencia: MES_PASSADO });
      await criarPagamentoFixo(neto, { contratoId, pessoa: "Josy", usuarioId: josy.id, regra: "QUINTO_DIA_UTIL", valorCentavos: 180000, inicioCompetencia: MES_PASSADO });
      fixoBruno5 = b5.id;

      await garantirPagamentosFixos();
      await garantirPagamentosFixos();
      const contas = await prisma.despesa.findMany({ where: { pagamentoFixoId: fixoBruno5 }, orderBy: { competencia: "asc" } });
      expect(contas.map((c) => c.competencia)).toEqual([MES_PASSADO, MES, PROXIMO]);
      expect(contas.map((c) => c.vencimento.toISOString().slice(0, 10))).toEqual(
        [MES_PASSADO, MES, PROXIMO].map((m) => vencimentoDaRegra("QUINTO_DIA_UTIL", m)),
      );
      expect(contas.every((c) => c.categoria === "EQUIPE" && c.criadoPorId === null)).toBe(true);
    });

    it("avisos: RH vê os pagamentos da equipe; cada pessoa vê só o seu", async () => {
      // As do mês passado ainda não foram pagas, então estão atrasadas.
      // Confere as contas no banco sem exigir dados administrativos no lembrete.
      const contasVisiveis = async (ator: Ator) => {
        const itens = (await lembretes(ator)).flatMap((g) => g.itens);
        const contas = await prisma.despesa.findMany({ where: { id: { in: itens.map((i) => i.id) } } });
        expect(contas).toHaveLength(itens.length);
        return contas;
      };
      const pessoas = async (ator: Ator) =>
        new Set((await contasVisiveis(ator)).filter((i) => i.competencia === MES_PASSADO).map((i) => i.favorecido));
      expect(await pessoas(josy)).toEqual(new Set(["Bruno", "Carol", "Josy"]));
      expect(await pessoas(carol)).toEqual(new Set(["Carol"]));
      expect(await pessoas(bruno)).toEqual(new Set(["Bruno"]));
      const daJosy = await contasVisiveis(josy);
      expect(daJosy.every((i) => i.pagamentoFixoId !== null)).toBe(true); // RH não vê gasolina, boletos...
    });

    it("RH vê a lista da equipe; Bruno não", async () => {
      const lista = await listarEquipe(josy);
      expect(lista).toHaveLength(4);
      expect(lista.find((f) => f.id === fixoBruno5)?.pagamentos.map((p) => p.competencia)).toEqual([MES_PASSADO, MES, PROXIMO]);
      await expect(listarEquipe(bruno)).rejects.toThrow(ErroPermissao);
    });

    it("ajuste só de um mês e mudança de valor do fixo", async () => {
      const proxima = await prisma.despesa.findFirstOrThrow({ where: { pagamentoFixoId: fixoBruno5, competencia: PROXIMO } });
      const passada = await prisma.despesa.findFirstOrThrow({ where: { pagamentoFixoId: fixoBruno5, competencia: MES_PASSADO } });

      // Neto muda só o mês que vem para R$ 1.700.
      await editarDespesa(neto, proxima.id, {
        categoria: "EQUIPE",
        descricao: proxima.descricao,
        favorecido: "Bruno",
        valorCentavos: 170000,
        vencimento: proxima.vencimento.toISOString().slice(0, 10),
      });
      expect((await prisma.despesa.findUniqueOrThrow({ where: { id: proxima.id } })).ajustadoManualmente).toBe(true);
      await expect(
        editarDespesa(neto, proxima.id, { categoria: "OUTRO", descricao: "x", valorCentavos: 1, vencimento: HOJE }),
      ).rejects.toThrow(/categoria Equipe/);
      await expect(excluirDespesa(neto, proxima.id)).rejects.toThrow(/pagamento fixo/);

      // Aumento para R$ 1.600: vale daqui para frente, menos o mês ajustado à mão.
      await alterarPagamentoFixo(neto, fixoBruno5, { pessoa: "Bruno", usuarioId: bruno.id, valorCentavos: 160000, ativo: true });
      const valor = async (id: string) => (await prisma.despesa.findUniqueOrThrow({ where: { id } })).valor.toString();
      expect(await valor(proxima.id)).toBe("1700");
      expect(await valor(passada.id)).toBe("1500");
      const atual = await prisma.despesa.findFirstOrThrow({ where: { pagamentoFixoId: fixoBruno5, competencia: MES } });
      expect(atual.valor.toString()).toBe("1600");
    });

    it("desativar remove as contas futuras não pagas e mantém as atrasadas", async () => {
      const fixoCarol = (await prisma.pagamentoFixo.findFirstOrThrow({ where: { pessoa: "Carol" } })).id;
      await alterarPagamentoFixo(neto, fixoCarol, { pessoa: "Carol", usuarioId: carol.id, valorCentavos: 200000, ativo: false });
      const restantes = await prisma.despesa.findMany({ where: { pagamentoFixoId: fixoCarol } });
      const comps = restantes.map((c) => c.competencia);
      expect(comps).toContain(MES_PASSADO);
      expect(comps).not.toContain(PROXIMO);
      await garantirPagamentosFixos();
      expect(await prisma.despesa.count({ where: { pagamentoFixoId: fixoCarol, competencia: PROXIMO } })).toBe(0);
    });
  });
});
