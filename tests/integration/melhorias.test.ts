// Segunda revisão: datas no futuro, pagamento em dobro, nota depois do
// recebimento, alteração de custo repetida e histórico da medição excluída.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { somarDias } from "@/dominio/calendario";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { registrarEnvioDoValor, registrarNota, registrarRecebimento } from "@/nucleo/cobranca";
import { criarContrato } from "@/nucleo/contratos";
import { criarDespesa, pagarDespesa } from "@/nucleo/despesas";
import { abrirMedicao, excluirMedicaoAberta, fecharMedicao, incluirNaMedicao } from "@/nucleo/medicoes";
import {
  adicionarCusto,
  alterarCusto,
  aprovarServico,
  criarServico,
  obterServico,
  registrarAutorizacao,
  registrarOrcamento,
} from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = hojeManaus();

describe.skipIf(!temBanco)("segunda revisão (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let carol: Ator;
  let contratoId: string;

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([
      criarUsuarioTeste("ADMIN", "neto"),
      criarUsuarioTeste("OPERACIONAL", "bruno"),
      criarUsuarioTeste("ORCAMENTO", "carol"),
    ]);
    [neto, bruno, carol] = u.map((x) => ({ id: x.id, papel: x.papel }));
    contratoId = (await criarContrato(neto, { nome: "DNIT", limiteCentavos: 90000000, prazoMeses: 20 })).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function aprovado(titulo: string) {
    const s = await criarServico(bruno, contratoId, { titulo, local: "Sede" });
    await registrarOrcamento(carol, s.id, 100000);
    await aprovarServico(neto, s.id, 150000);
    return s.id;
  }

  it("autorização da fiscal não aceita a data de amanhã", async () => {
    const id = await aprovado("Calha");
    await expect(registrarAutorizacao(bruno, id, { data: somarDias(HOJE, 1) })).rejects.toThrow(/futuro/);
    await registrarAutorizacao(bruno, id, { data: HOJE });
    expect((await obterServico(bruno, id)).status).toBe("AUTORIZADO");
  });

  it("conta não é paga duas vezes (dois cliques ou duas abas)", async () => {
    const conta = await criarDespesa(neto, contratoId, {
      categoria: "OUTRO",
      descricao: "Gasolina",
      valorCentavos: 10000,
      vencimento: HOJE,
    });
    const resultados = await Promise.allSettled([
      pagarDespesa(neto, conta.id, { pagoEm: HOJE, valorPagoCentavos: 10000 }),
      pagarDespesa(neto, conta.id, { pagoEm: HOJE, valorPagoCentavos: 12000 }),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("alteração de custo aprovado feita duas vezes ao mesmo tempo vira um custo só", async () => {
    const id = await aprovado("Piso");
    const custo = await adicionarCusto(neto, id, { tipo: "MATERIAL", descricao: "Cerâmica", valorCentavos: 30000 });
    await Promise.allSettled([
      alterarCusto(neto, custo.id, { tipo: "MATERIAL", descricao: "Cerâmica", valorCentavos: 31000 }),
      alterarCusto(neto, custo.id, { tipo: "MATERIAL", descricao: "Cerâmica", valorCentavos: 32000 }),
    ]);
    expect((await obterServico(neto, id)).custos).toHaveLength(1);
  });

  it("a nota não pode ficar com data depois do recebimento", async () => {
    const id = await aprovado("Telhado");
    await registrarAutorizacao(bruno, id, { data: HOJE });
    const m = await abrirMedicao(neto, contratoId, "2025-01");
    await incluirNaMedicao(neto, m.id, id);
    await fecharMedicao(neto, m.id);
    const ontem = somarDias(HOJE, -1);
    await registrarEnvioDoValor(neto, m.id, somarDias(HOJE, -2));
    await registrarNota(neto, m.id, { numero: "1", data: ontem });
    await registrarRecebimento(neto, m.id, { valorCentavos: 150000, data: ontem });
    await expect(registrarNota(neto, m.id, { numero: "1", data: HOJE })).rejects.toThrow(/depois do recebimento/);
  });

  it("medição excluída deixa no histórico do serviço que ele saiu", async () => {
    const id = await aprovado("Muro");
    await registrarAutorizacao(bruno, id, { data: HOJE });
    const m = await abrirMedicao(neto, contratoId, mesAtualManaus());
    await incluirNaMedicao(neto, m.id, id);
    await excluirMedicaoAberta(neto, m.id);
    const s = await obterServico(neto, id);
    expect(s.medicao).toBeNull();
    expect(s.historico.some((h) => h.acao.includes("medição excluída"))).toBe(true);
  });
});
