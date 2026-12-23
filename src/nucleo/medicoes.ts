// Medição (cobrança do mês). O saldo do contrato só cai no FECHAMENTO.
// Proteções: não cobra acima do limite e não cobra o mesmo serviço duas vezes.
import { Prisma } from "@prisma/client";
import { etapaCobranca, type EtapaCobranca } from "@/dominio/financeiro";
import { somarMedicao, validarFechamento, validarReferencia } from "@/dominio/medicao";
import { dataDoBanco } from "@/dominio/periodo";
import { exigir, type Ator } from "@/dominio/permissoes";
import { exigirStatus } from "@/dominio/servico";
import { centavosOuNulo, centavosParaDecimalTexto } from "@/lib/dinheiro";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { financeiroDoContrato } from "./contratos";
import { registrarHistorico } from "./servicos";

type Tx = Prisma.TransactionClient;

async function travarMedicao(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "medicoes" WHERE id = ${id} FOR UPDATE`;
  const medicao = await tx.medicao.findUnique({ where: { id } });
  if (!medicao) throw new ErroNaoEncontrado("Medição");
  return medicao;
}

function exigirAberta(medicao: { status: string }) {
  if (medicao.status !== "ABERTA") throw new ErroRegra("Esta medição já foi fechada e não pode mais mudar.");
}

export async function abrirMedicao(ator: Ator, contratoId: string, referencia: string) {
  exigir(ator, "medicoes.gerenciar");
  const ref = validarReferencia(referencia);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "contratos" WHERE id = ${contratoId} FOR UPDATE`;
    const contrato = await tx.contrato.findUnique({ where: { id: contratoId } });
    if (!contrato) throw new ErroNaoEncontrado("Contrato");
    if (!contrato.ativo) throw new ErroRegra("Este contrato está encerrado.");

    const aberta = await tx.medicao.findFirst({ where: { contratoId, status: "ABERTA" } });
    if (aberta) throw new ErroRegra(`Já existe uma medição aberta (${aberta.referencia}). Feche-a antes de abrir outra.`);
    if (await tx.medicao.findUnique({ where: { contratoId_referencia: { contratoId, referencia: ref } } })) {
      throw new ErroRegra(`Já existe uma medição de ${ref} neste contrato.`);
    }
    return tx.medicao.create({ data: { contratoId, referencia: ref } });
  });
}

/** Medição aberta por engano: apaga e devolve os serviços para "autorizado". */
export async function excluirMedicaoAberta(ator: Ator, medicaoId: string) {
  exigir(ator, "medicoes.gerenciar");
  await prisma.$transaction(async (tx) => {
    const medicao = await travarMedicao(tx, medicaoId);
    exigirAberta(medicao);
    const servicos = await tx.servico.findMany({ where: { medicaoId }, select: { id: true } });
    await tx.servico.updateMany({ where: { medicaoId }, data: { medicaoId: null } });
    for (const s of servicos) {
      await registrarHistorico(tx, s.id, ator.id, "Retirado da medição (medição excluída)", medicao.referencia);
    }
    await tx.medicao.delete({ where: { id: medicaoId } });
  });
}

export async function incluirNaMedicao(ator: Ator, medicaoId: string, servicoId: string) {
  exigir(ator, "medicoes.gerenciar");
  await prisma.$transaction(async (tx) => {
    const medicao = await travarMedicao(tx, medicaoId);
    exigirAberta(medicao);
    await tx.$queryRaw`SELECT id FROM "servicos" WHERE id = ${servicoId} FOR UPDATE`;
    const servico = await tx.servico.findUnique({ where: { id: servicoId }, include: { medicao: true } });
    if (!servico || servico.contratoId !== medicao.contratoId) throw new ErroNaoEncontrado("Serviço");
    if (servico.medicao) {
      throw new ErroRegra(
        servico.medicaoId === medicaoId
          ? "Este serviço já está nesta medição."
          : `Este serviço já está na medição de ${servico.medicao.referencia}; não pode ser cobrado duas vezes.`,
      );
    }
    exigirStatus(servico.status, "incluirEmMedicao");
    if (servico.valorFinal == null) throw new ErroRegra("Defina o valor final do serviço antes de incluí-lo.");

    await tx.servico.update({ where: { id: servicoId }, data: { medicaoId } });
    await registrarHistorico(tx, servicoId, ator.id, "Incluído na medição", medicao.referencia);
  });
}

export async function retirarDaMedicao(ator: Ator, medicaoId: string, servicoId: string) {
  exigir(ator, "medicoes.gerenciar");
  await prisma.$transaction(async (tx) => {
    const medicao = await travarMedicao(tx, medicaoId);
    exigirAberta(medicao);
    const servico = await tx.servico.findUnique({ where: { id: servicoId } });
    if (!servico || servico.medicaoId !== medicaoId) throw new ErroRegra("Este serviço não está nesta medição.");
    await tx.servico.update({ where: { id: servicoId }, data: { medicaoId: null } });
    await registrarHistorico(tx, servicoId, ator.id, "Retirado da medição", medicao.referencia);
  });
}

export type PreviaMedicao = {
  id: string;
  referencia: string;
  status: "ABERTA" | "FECHADA";
  fechadaEm: Date | null;
  contrato: { id: string; nome: string };
  servicos: { id: string; numero: number; titulo: string; local: string; status: string; valorFinal: number | null }[];
  /** Autorizados que ainda não estão em nenhuma medição (podem ser incluídos). */
  disponiveis: { id: string; numero: number; titulo: string; valorFinal: number | null }[];
  total: number;
  saldoAtual: number;
  saldoDepois: number;
  ultrapassaLimite: boolean;
  /** Depois do fechamento: envio do valor, nota e recebimento. */
  cobranca: {
    etapa: EtapaCobranca;
    valorEnviadoEm: string | null;
    notaNumero: string | null;
    notaData: string | null;
    valorRecebido: number | null;
    recebidoEm: string | null;
    anexos: { id: string; tipo: string; nomeOriginal: string }[];
  } | null;
};

/** O que o ADMIN vê antes de confirmar: soma e saldo depois do fechamento. */
export async function previaMedicao(ator: Ator, medicaoId: string): Promise<PreviaMedicao> {
  exigir(ator, "medicoes.gerenciar");
  const medicao = await prisma.medicao.findUnique({
    where: { id: medicaoId },
    include: {
      contrato: { select: { id: true, nome: true } },
      servicos: { orderBy: { numero: "asc" } },
      anexos: { select: { id: true, tipo: true, nomeOriginal: true }, orderBy: { criadoEm: "asc" } },
    },
  });
  if (!medicao) throw new ErroNaoEncontrado("Medição");

  const servicos = medicao.servicos.map((s) => ({
    id: s.id,
    numero: s.numero,
    titulo: s.titulo,
    local: s.local,
    status: s.status,
    valorFinal: centavosOuNulo(s.valorFinal),
  }));
  const financeiro = await financeiroDoContrato(prisma, medicao.contratoId);

  if (medicao.status === "FECHADA") {
    const total = centavosOuNulo(medicao.valorTotal) ?? 0;
    return {
      id: medicao.id,
      referencia: medicao.referencia,
      status: medicao.status,
      fechadaEm: medicao.fechadaEm,
      contrato: medicao.contrato,
      servicos,
      disponiveis: [],
      total,
      saldoAtual: financeiro.saldo,
      saldoDepois: financeiro.saldo,
      ultrapassaLimite: false,
      cobranca: {
        etapa: etapaCobranca(medicao),
        valorEnviadoEm: dataDoBanco(medicao.valorEnviadoEm),
        notaNumero: medicao.notaNumero,
        notaData: dataDoBanco(medicao.notaData),
        valorRecebido: centavosOuNulo(medicao.valorRecebido),
        recebidoEm: dataDoBanco(medicao.recebidoEm),
        anexos: medicao.anexos,
      },
    };
  }

  const disponiveis = await prisma.servico.findMany({
    where: { contratoId: medicao.contratoId, status: "AUTORIZADO", medicaoId: null },
    orderBy: { numero: "asc" },
  });
  const total = somarMedicao(servicos);
  return {
    id: medicao.id,
    referencia: medicao.referencia,
    status: medicao.status,
    fechadaEm: medicao.fechadaEm,
    contrato: medicao.contrato,
    servicos,
    disponiveis: disponiveis.map((s) => ({
      id: s.id,
      numero: s.numero,
      titulo: s.titulo,
      valorFinal: centavosOuNulo(s.valorFinal),
    })),
    total,
    saldoAtual: financeiro.saldo,
    saldoDepois: financeiro.saldo - total,
    ultrapassaLimite: total > financeiro.saldo,
    cobranca: null,
  };
}

/** Fecha a medição: confere tudo de novo, grava o total e o saldo cai. */
export async function fecharMedicao(ator: Ator, medicaoId: string): Promise<number> {
  exigir(ator, "medicoes.gerenciar");
  return prisma.$transaction(async (tx) => {
    const previa = await tx.medicao.findUnique({ where: { id: medicaoId }, select: { contratoId: true } });
    if (!previa) throw new ErroNaoEncontrado("Medição");
    // Ordem fixa de travas (contrato → medição) evita fechamento duplo e corrida no saldo.
    await tx.$queryRaw`SELECT id FROM "contratos" WHERE id = ${previa.contratoId} FOR UPDATE`;
    const medicao = await travarMedicao(tx, medicaoId);
    exigirAberta(medicao);

    // Aguarda ajustes de preço e cancelamentos antes de somar os serviços.
    await tx.$queryRaw`SELECT id FROM "servicos" WHERE "medicaoId" = ${medicaoId} ORDER BY id FOR UPDATE`;
    const servicos = await tx.servico.findMany({ where: { medicaoId } });
    const { saldo } = await financeiroDoContrato(tx, medicao.contratoId);
    const total = validarFechamento({
      saldo,
      servicos: servicos.map((s) => ({ numero: s.numero, status: s.status, valorFinal: centavosOuNulo(s.valorFinal) })),
    });

    await tx.medicao.update({
      where: { id: medicaoId },
      data: { status: "FECHADA", valorTotal: centavosParaDecimalTexto(total), fechadaEm: new Date() },
    });
    await tx.servico.updateMany({ where: { medicaoId }, data: { status: "MEDIDO" } });
    for (const s of servicos) {
      await registrarHistorico(tx, s.id, ator.id, "Cobrado na medição fechada", medicao.referencia);
    }
    return total;
  });
}

export type MedicaoResumo = {
  id: string;
  referencia: string;
  status: "ABERTA" | "FECHADA";
  qtdServicos: number;
  total: number;
  fechadaEm: Date | null;
  /** null enquanto aberta. */
  etapaCobranca: EtapaCobranca | null;
};

export async function listarMedicoes(ator: Ator, contratoId: string): Promise<MedicaoResumo[]> {
  exigir(ator, "medicoes.gerenciar");
  const medicoes = await prisma.medicao.findMany({
    where: { contratoId },
    include: { servicos: { select: { valorFinal: true } } },
    orderBy: { referencia: "desc" },
  });
  return medicoes.map((m) => ({
    id: m.id,
    referencia: m.referencia,
    status: m.status,
    qtdServicos: m.servicos.length,
    total:
      m.status === "FECHADA"
        ? (centavosOuNulo(m.valorTotal) ?? 0)
        : somarMedicao(m.servicos.map((s) => ({ numero: 0, status: "", valorFinal: centavosOuNulo(s.valorFinal) }))),
    fechadaEm: m.fechadaEm,
    etapaCobranca: m.status === "FECHADA" ? etapaCobranca(m) : null,
  }));
}

