// Contratos e saldo. Valores financeiros só saem daqui para o ADMIN.
import { Prisma, type Contrato } from "@prisma/client";
import { calcularSaldo } from "@/dominio/medicao";
import { exigir, pode, type Ator } from "@/dominio/permissoes";
import { centavosOuNulo, centavosParaDecimalTexto, decimalParaCentavos } from "@/lib/dinheiro";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";

type Tx = Prisma.TransactionClient;

export type FinanceiroContrato = {
  limite: number;
  /** Soma das medições fechadas. */
  faturado: number;
  /** Soma dos serviços na medição em montagem (não mexe no saldo). */
  emMedicao: number;
  saldo: number;
};

export type ContratoDTO = {
  id: string;
  nome: string;
  orgao: string | null;
  prazoMeses: number;
  dataInicio: Date | null;
  ativo: boolean;
  financeiro: FinanceiroContrato | null;
};

export type DadosContrato = {
  nome: string;
  orgao?: string;
  limiteCentavos: number;
  prazoMeses: number;
  /** AAAA-MM-DD */
  dataInicio?: string;
};

function validar(dados: DadosContrato) {
  const nome = dados.nome.trim();
  if (!nome) throw new ErroRegra("Informe o nome do contrato.");
  if (!Number.isInteger(dados.limiteCentavos) || dados.limiteCentavos <= 0) {
    throw new ErroRegra("O limite do contrato precisa ser maior que zero.");
  }
  if (!Number.isInteger(dados.prazoMeses) || dados.prazoMeses <= 0 || dados.prazoMeses > 240) {
    throw new ErroRegra("Prazo em meses inválido.");
  }
  let dataInicio: Date | null = null;
  if (dados.dataInicio) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.dataInicio)) throw new ErroRegra("Data de início inválida.");
    dataInicio = new Date(`${dados.dataInicio}T00:00:00Z`);
    if (Number.isNaN(dataInicio.getTime())) throw new ErroRegra("Data de início inválida.");
  }
  return {
    nome,
    orgao: dados.orgao?.trim() || null,
    valorLimite: centavosParaDecimalTexto(dados.limiteCentavos),
    prazoMeses: dados.prazoMeses,
    dataInicio,
  };
}

function erroNomeRepetido(erro: unknown): never {
  if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
    throw new ErroRegra("Já existe um contrato com esse nome.");
  }
  throw erro;
}

// Duas somas para o conjunto inteiro, tanto na lista quanto na ficha.
async function totaisPorContrato(tx: Tx, contratos: Pick<Contrato, "id" | "valorLimite">[]) {
  const contratoId = { in: contratos.map((c) => c.id) };
  const [fechadas, abertas] = await Promise.all([
    tx.medicao.groupBy({
      by: ["contratoId"],
      where: { contratoId, status: "FECHADA" },
      _sum: { valorTotal: true },
    }),
    tx.servico.groupBy({
      by: ["contratoId"],
      where: { contratoId, medicao: { status: "ABERTA" } },
      _sum: { valorFinal: true },
    }),
  ]);
  const faturado = new Map(fechadas.map((m) => [m.contratoId, m._sum.valorTotal]));
  const emMontagem = new Map(abertas.map((s) => [s.contratoId, s._sum.valorFinal]));

  const totais = new Map<string, FinanceiroContrato>();
  for (const c of contratos) {
    const limite = decimalParaCentavos(c.valorLimite);
    const cobrado = centavosOuNulo(faturado.get(c.id)) ?? 0;
    totais.set(c.id, {
      limite,
      faturado: cobrado,
      emMedicao: centavosOuNulo(emMontagem.get(c.id)) ?? 0,
      saldo: calcularSaldo(limite, [cobrado]),
    });
  }
  return totais;
}

/** Usado também dentro da transação de fechamento da medição. */
export async function financeiroDoContrato(tx: Tx, contratoId: string): Promise<FinanceiroContrato> {
  const contrato = await tx.contrato.findUnique({
    where: { id: contratoId },
    select: { id: true, valorLimite: true },
  });
  if (!contrato) throw new ErroNaoEncontrado("Contrato");
  const totais = await totaisPorContrato(tx, [contrato]);
  return totais.get(contratoId)!;
}

export async function criarContrato(ator: Ator, dados: DadosContrato) {
  exigir(ator, "contratos.criar");
  try {
    return await prisma.contrato.create({ data: validar(dados) });
  } catch (erro) {
    erroNomeRepetido(erro);
  }
}

export async function editarContrato(ator: Ator, id: string, dados: DadosContrato & { ativo: boolean }) {
  exigir(ator, "contratos.criar");
  const data = validar(dados);
  try {
    return await prisma.$transaction(async (tx) => {
      // Mesma trava do fechamento, antes de consultar o total já cobrado.
      await tx.$queryRaw`SELECT id FROM "contratos" WHERE id = ${id} FOR UPDATE`;
      const financeiro = await financeiroDoContrato(tx, id);
      if (dados.limiteCentavos < financeiro.faturado) {
        throw new ErroRegra("O limite não pode ficar abaixo do que já foi cobrado nas medições fechadas.");
      }
      return tx.contrato.update({ where: { id }, data: { ...data, ativo: dados.ativo } });
    });
  } catch (erro) {
    erroNomeRepetido(erro);
  }
}

async function montarContratos(contratos: Contrato[], verFinanceiro: boolean): Promise<ContratoDTO[]> {
  if (!contratos.length) return [];
  const totais = verFinanceiro ? await totaisPorContrato(prisma, contratos) : null;
  return contratos.map((c) => ({
    id: c.id,
    nome: c.nome,
    orgao: c.orgao,
    prazoMeses: c.prazoMeses,
    dataInicio: c.dataInicio,
    ativo: c.ativo,
    financeiro: totais?.get(c.id) ?? null,
  }));
}

export async function listarContratos(ator: Ator): Promise<ContratoDTO[]> {
  exigir(ator, "contratos.ver");
  const verFinanceiro = pode(ator.papel, "financeiro.verPrecoFinal");
  const contratos = await prisma.contrato.findMany({
    where: verFinanceiro ? {} : { ativo: true },
    orderBy: [{ ativo: "desc" }, { nome: "asc" }],
  });
  return montarContratos(contratos, verFinanceiro);
}

export async function obterContrato(ator: Ator, id: string): Promise<ContratoDTO> {
  exigir(ator, "contratos.ver");
  const verFinanceiro = pode(ator.papel, "financeiro.verPrecoFinal");
  const c = await prisma.contrato.findUnique({ where: { id } });
  if (!c || (!c.ativo && !verFinanceiro)) throw new ErroNaoEncontrado("Contrato");
  const [contrato] = await montarContratos([c], verFinanceiro);
  return contrato;
}
