import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { criarContrato } from "@/nucleo/contratos";
import { abrirMedicao, excluirMedicaoAberta, fecharMedicao, incluirNaMedicao, retirarDaMedicao } from "@/nucleo/medicoes";
import { aprovarServico, criarServico, listarServicos, obterServico, registrarAutorizacao, registrarOrcamento } from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("privacidade dos serviços", () => {
  let admin: Ator, bruno: Ator, carol: Ator;
  let contratoId: string, aberto: string, fechado: string;
  const autorizacao = { data: hojeManaus(), referencia: "Ofício 42" };

  async function aprovado() {
    const s = await criarServico(bruno, contratoId, { titulo: "Pintura", local: "Sede" });
    await registrarOrcamento(carol, s.id, 10000);
    await aprovarServico(admin, s.id, 15000);
    return s.id;
  }

  beforeAll(async () => {
    await limparTudo();
    admin = await criarUsuarioTeste("ADMIN");
    bruno = await criarUsuarioTeste("OPERACIONAL");
    carol = await criarUsuarioTeste("ORCAMENTO");
    contratoId = (await criarContrato(admin, { nome: "Teste", limiteCentavos: 90000, prazoMeses: 20 })).id;
    fechado = await aprovado();
    await registrarAutorizacao(bruno, fechado, autorizacao);
    const antiga = await abrirMedicao(admin, contratoId, "2026-01");
    await incluirNaMedicao(admin, antiga.id, fechado);
    await retirarDaMedicao(admin, antiga.id, fechado);
    await incluirNaMedicao(admin, antiga.id, fechado);
    await excluirMedicaoAberta(admin, antiga.id);
    const m = await abrirMedicao(admin, contratoId, "2026-02");
    await incluirNaMedicao(admin, m.id, fechado);
    await fecharMedicao(admin, m.id);
    aberto = await aprovado();
    await registrarAutorizacao(bruno, aberto, autorizacao);
    const atual = await abrirMedicao(admin, contratoId, "2026-03");
    await incluirNaMedicao(admin, atual.id, aberto);
  });
  afterAll(async () => { await prisma.$disconnect(); });

  it("reserva as medições abertas e fechadas ao ADMIN na lista e na ficha", async () => {
    for (const ator of [bruno, carol]) {
      const lista = await listarServicos(ator, contratoId);
      for (const id of [aberto, fechado]) {
        expect.soft(lista.find((s) => s.id === id)?.medicao).toBeNull();
        expect.soft((await obterServico(ator, id)).medicao).toBeNull();
      }
    }
    expect((await obterServico(admin, fechado)).medicao?.referencia).toBe("2026-02");
    expect((await listarServicos(admin, contratoId)).find((s) => s.id === aberto)?.medicao?.referencia).toBe("2026-03");
  });

  it("oculta inclusão, retirada, exclusão e fechamento no histórico sem perder o ofício", async () => {
    for (const ator of [bruno, carol]) {
      const { historico } = await obterServico(ator, fechado);
      expect.soft(historico.some((h) => /medição/i.test(h.acao) || /^2026-0[12]$/.test(h.detalhe ?? ""))).toBe(false);
      expect(historico.some((h) => h.detalhe === autorizacao.referencia)).toBe(true);
    }
    const { historico } = await obterServico(admin, fechado);
    expect(historico.filter((h) => /medição/i.test(h.acao))).toHaveLength(6);
  });

  it("devolve só o identificador e a situação ao registrar a autorização", async () => {
    const id = await aprovado();
    const retorno = await registrarAutorizacao(bruno, id, autorizacao);
    expect(retorno).toStrictEqual({ id, status: "AUTORIZADO" });
    expect((await obterServico(admin, id)).valorFinal).toBe(15000);
  });
});
