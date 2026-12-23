// Lembretes de vencimento no sistema: 7 dias antes, 1 dia antes, no dia e
// atrasadas. Param sozinhos quando a conta é paga.
// - ADMIN: todas as contas.
// - RH: pagamentos da equipe.
// - Quem recebe um pagamento fixo: o próprio pagamento.
import type { Prisma } from "@prisma/client";
import { somarDias } from "@/dominio/calendario";
import type { Situacao } from "@/dominio/financeiro";
import { pode, type Ator } from "@/dominio/permissoes";
import { hojeManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { decimalParaCentavos } from "@/lib/dinheiro";
import { datasDaConta } from "./dados-conta";
import { garantirPagamentosFixos } from "./equipe";

export type Lembrete = {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string;
  situacao: Situacao;
  contrato: { id: string; nome: string };
};
export type GrupoLembretes = { situacao: Situacao; titulo: string; itens: Lembrete[] };

const ORDEM: Situacao[] = ["ATRASADA", "VENCE_HOJE", "VENCE_AMANHA", "VENCE_7_DIAS"];

// Serve para contas e para pagamentos, um ou vários: por isso sem gênero nem plural.
const TITULOS: Record<Situacao, string> = {
  ATRASADA: "Em atraso",
  VENCE_HOJE: "Para hoje",
  VENCE_AMANHA: "Para amanhã",
  VENCE_7_DIAS: "Nos próximos 7 dias",
  A_VENCER: "Mais para a frente",
  PAGA: "Já pagos",
};

function escopo(ator: Ator): Prisma.DespesaWhereInput {
  if (pode(ator.papel, "financeiro.gerenciar")) return {};
  if (pode(ator.papel, "equipe.ver")) return { pagamentoFixoId: { not: null } };
  return { pagamentoFixo: { usuarioId: ator.id } };
}

function filtro(ator: Ator, hoje: string): Prisma.DespesaWhereInput {
  const limite = new Date(`${somarDias(hoje, 7)}T00:00:00Z`);
  return { ...escopo(ator), pagoEm: null, vencimento: { lte: limite }, contrato: { ativo: true } };
}

export async function lembretes(ator: Ator): Promise<GrupoLembretes[]> {
  await garantirPagamentosFixos();
  const hoje = hojeManaus();
  const despesas = await prisma.despesa.findMany({
    where: filtro(ator, hoje),
    select: { id: true, descricao: true, valor: true, vencimento: true, contrato: { select: { id: true, nome: true } } },
    orderBy: [{ vencimento: "asc" }, { criadoEm: "asc" }, { id: "asc" }],
  });
  const itens = despesas.map((d) => {
    const { vencimento, situacao } = datasDaConta({ vencimento: d.vencimento, pagoEm: null }, hoje);
    return { ...d, vencimento, situacao, valor: decimalParaCentavos(d.valor) };
  });
  return ORDEM.map((situacao) => ({
    situacao,
    titulo: TITULOS[situacao],
    itens: itens.filter((i) => i.situacao === situacao),
  })).filter((g) => g.itens.length > 0);
}

export async function contarLembretes(ator: Ator): Promise<{ total: number; atrasadas: number }> {
  await garantirPagamentosFixos();
  const hoje = hojeManaus();
  const where = filtro(ator, hoje);
  const [total, atrasadas] = await prisma.$transaction([
    prisma.despesa.count({ where }),
    prisma.despesa.count({ where: { ...where, vencimento: { lt: new Date(hoje) } } }),
  ]);
  return { total, atrasadas };
}
