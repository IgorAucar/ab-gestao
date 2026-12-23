import { setTimeout as esperar } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { criarContrato, editarContrato, obterContrato } from "@/nucleo/contratos";
import { criarDespesa, editarDespesa, excluirDespesa } from "@/nucleo/despesas";
import { alterarPagamentoFixo, criarPagamentoFixo } from "@/nucleo/equipe";
import { abrirMedicao, fecharMedicao, incluirNaMedicao } from "@/nucleo/medicoes";
import { aprovarServico, criarServico, registrarAutorizacao, registrarOrcamento } from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

// Só libera a gravação quando a outra operação realmente chegou à trava no PostgreSQL.
async function aguardarBloqueio(quantidade = 1) {
  const fim = Date.now() + 3000;
  while (Date.now() < fim) {
    const linhas = await prisma.$queryRaw<{ pid: number }[]>`
      SELECT pid FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (linhas.length >= quantidade) return;
    await esperar(10);
  }
  throw new Error("A operação concorrente não chegou à trava esperada.");
}

describe.skipIf(!temBanco)("operações financeiras simultâneas", () => {
  let admin: Ator;
  const hoje = hojeManaus();
  beforeAll(async () => {
    await limparTudo();
    admin = await criarUsuarioTeste("ADMIN");
  });
  afterAll(async () => { await prisma.$disconnect(); });

  async function preparar(nome: string) {
    const contrato = await criarContrato(admin, { nome, limiteCentavos: 20000, prazoMeses: 20 });
    const s = await criarServico(admin, contrato.id, { titulo: "Pintura", local: "Sede" });
    await registrarOrcamento(admin, s.id, 9000);
    await aprovarServico(admin, s.id, 10000);
    await registrarAutorizacao(admin, s.id, { data: hoje });
    const m = await abrirMedicao(admin, contrato.id, "2026-12");
    await incluirNaMedicao(admin, m.id, s.id);
    return { contrato, s, m };
  }

  it("recusa reduzir o limite abaixo da medição em fechamento", async () => {
    const { contrato, m } = await preparar("Limite");
    let fechamento!: Promise<number>;
    let edicao!: Promise<unknown>;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM medicoes WHERE id = ${m.id} FOR UPDATE`;
      fechamento = fecharMedicao(admin, m.id);
      await aguardarBloqueio();
      edicao = editarContrato(admin, contrato.id, {
        nome: "Limite", limiteCentavos: 5000, prazoMeses: 20, ativo: true,
      });
      await aguardarBloqueio(2);
    });
    await expect(fechamento).resolves.toBe(10000);
    await expect(edicao).rejects.toThrow(/abaixo do que já foi cobrado/);
    expect((await obterContrato(admin, contrato.id)).financeiro?.saldo).toBe(10000);
  });

  it("fecha com o preço que estava sendo gravado", async () => {
    const { m, s } = await preparar("Preço");
    let fechamento!: Promise<number>;
    await prisma.$transaction(async (tx) => {
      await tx.servico.update({ where: { id: s.id }, data: { valorFinal: "150.00" } });
      fechamento = fecharMedicao(admin, m.id);
      await aguardarBloqueio();
    });
    await expect(fechamento).resolves.toBe(15000);
    expect((await prisma.medicao.findUniqueOrThrow({ where: { id: m.id } })).valorTotal?.toNumber()).toBe(150);
  });

  it("o reajuste da equipe preserva o mês que acabou de ser pago", async () => {
    const c = await criarContrato(admin, { nome: "Equipe", limiteCentavos: 900000, prazoMeses: 20 });
    const fixo = await criarPagamentoFixo(admin, {
      contratoId: c.id, pessoa: "Carol", regra: "QUINTO_DIA_UTIL", valorCentavos: 200000,
    });
    const where = { pagamentoFixoId: fixo.id };
    const mes = await prisma.despesa.findFirstOrThrow({ where, orderBy: { competencia: "asc" } });
    let reajuste!: Promise<void>;
    await prisma.$transaction(async (tx) => {
      await tx.despesa.update({ where: { id: mes.id }, data: { pagoEm: new Date(hoje), valorPago: "2000.00" } });
      reajuste = alterarPagamentoFixo(admin, fixo.id, { pessoa: "Carol", valorCentavos: 250000, ativo: true });
      await aguardarBloqueio();
    });
    await reajuste;
    const paga = await prisma.despesa.findUniqueOrThrow({ where: { id: mes.id } });
    expect(paga.valor.toNumber()).toBe(2000);
    expect(paga.valorPago?.toNumber()).toBe(2000);
    const proxima = await prisma.despesa.findFirstOrThrow({ where: { ...where, pagoEm: null } });
    expect(proxima.valor.toNumber()).toBe(2500);
  });

  it("recusa edição quando o pagamento termina durante a gravação", async () => {
    const c = await criarContrato(admin, { nome: "Edição", limiteCentavos: 20000, prazoMeses: 20 });
    const dados = { categoria: "BOLETO", descricao: "Material", valorCentavos: 10000, vencimento: hoje };
    const d = await criarDespesa(admin, c.id, dados);
    let edicao!: Promise<unknown>;
    await prisma.$transaction(async (tx) => {
      await tx.despesa.update({ where: { id: d.id }, data: { pagoEm: new Date(hoje), valorPago: "100.00" } });
      edicao = editarDespesa(admin, d.id, { ...dados, valorCentavos: 12000 });
      await aguardarBloqueio();
    });
    await expect(edicao).rejects.toThrow(/já paga/);
    expect((await prisma.despesa.findUniqueOrThrow({ where: { id: d.id } })).valor.toNumber()).toBe(100);
  });

  it("preserva a conta quando o pagamento termina durante a exclusão", async () => {
    const c = await criarContrato(admin, { nome: "Conta", limiteCentavos: 20000, prazoMeses: 20 });
    const d = await criarDespesa(admin, c.id, {
      categoria: "BOLETO", descricao: "Material", valorCentavos: 10000, vencimento: hoje,
    });
    let exclusao!: Promise<string[]>;
    await prisma.$transaction(async (tx) => {
      await tx.despesa.update({ where: { id: d.id }, data: { pagoEm: new Date(hoje), valorPago: "100.00" } });
      exclusao = excluirDespesa(admin, d.id);
      await aguardarBloqueio();
    });
    await expect(exclusao).rejects.toThrow(/Conta paga/);
    expect((await prisma.despesa.findUniqueOrThrow({ where: { id: d.id } })).valorPago?.toNumber()).toBe(100);
  });
});
