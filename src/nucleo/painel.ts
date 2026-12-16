// "O que precisa de atenção" na tela inicial, conforme o perfil.
import type { Prisma } from "@prisma/client";
import { pode, type Ator } from "@/dominio/permissoes";
import type { StatusServico } from "@/dominio/servico";
import { prisma } from "@/lib/prisma";

export type GrupoPendencia = {
  titulo: string;
  cor: "vencendo" | "andamento" | "atrasado";
  itens: { id: string; numero: number; titulo: string; local: string; contrato: string }[];
};

const LIMITE = 15;

/**
 * Serviços cujos custos pendentes pedem aprovação à parte. Fica de fora o que
 * já está em "Falta sua aprovação" (os custos são aprovados junto com o
 * serviço) e o cancelado.
 */
export const STATUS_CUSTO_SOLTO: StatusServico[] = ["REGISTRADO", "APROVADO", "AUTORIZADO", "MEDIDO"];

async function buscar(where: Prisma.ServicoWhereInput) {
  const servicos = await prisma.servico.findMany({
    where: { ...where, contrato: { ativo: true } },
    include: { contrato: { select: { nome: true } } },
    orderBy: { criadoEm: "asc" },
    take: LIMITE,
  });
  return servicos.map((s) => ({ id: s.id, numero: s.numero, titulo: s.titulo, local: s.local, contrato: s.contrato.nome }));
}

export async function pendencias(ator: Ator): Promise<GrupoPendencia[]> {
  if (!pode(ator.papel, "servicos.ver")) return [];
  const grupos: GrupoPendencia[] = [];

  if (pode(ator.papel, "servicos.orcamento")) {
    grupos.push({ titulo: "Falta orçamento", cor: "vencendo", itens: await buscar({ status: "REGISTRADO" }) });
  }
  if (pode(ator.papel, "servicos.aprovar")) {
    grupos.push({ titulo: "Falta sua aprovação", cor: "vencendo", itens: await buscar({ status: "ORCADO" }) });
    grupos.push({
      titulo: "Custos para aprovar",
      cor: "atrasado",
      itens: await buscar({ status: { in: STATUS_CUSTO_SOLTO }, itens: { some: { ativo: true, aprovado: false } } }),
    });
  }
  if (pode(ator.papel, "servicos.autorizacaoFiscal")) {
    grupos.push({ titulo: "Falta autorização da fiscal", cor: "andamento", itens: await buscar({ status: "APROVADO" }) });
  }
  if (pode(ator.papel, "medicoes.gerenciar")) {
    grupos.push({
      titulo: "Prontos para incluir na medição",
      cor: "andamento",
      itens: await buscar({ status: "AUTORIZADO", medicaoId: null }),
    });
  }
  return grupos.filter((g) => g.itens.length > 0);
}
