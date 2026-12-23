// Pagamentos fixos da equipe (Bruno, Carol, Josy...). Cada pagamento fixo gera
// sozinho uma conta a pagar por mês, na data da regra (5º dia útil ou dia 20),
// considerando os feriados do Amazonas e de Manaus.
import { Prisma, type RegraVencimento } from "@prisma/client";
import { NOMES_REGRA, somarMeses, vencimentoDaRegra } from "@/dominio/calendario";
import { situacaoDaConta, type Situacao } from "@/dominio/financeiro";
import { nomeReferencia, validarReferencia } from "@/dominio/medicao";
import { dataDoBanco } from "@/dominio/periodo";
import { exigir, type Ator } from "@/dominio/permissoes";
import { centavosOuNulo, centavosParaDecimalTexto, decimalParaCentavos } from "@/lib/dinheiro";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";

const REGRAS: RegraVencimento[] = ["QUINTO_DIA_UTIL", "DIA_20"];

/** Até quantos meses à frente as contas ficam criadas (este mês + o próximo). */
const MESES_A_FRENTE = 1;

function descricao(pessoa: string, regra: RegraVencimento, competencia: string) {
  return `${pessoa} – ${NOMES_REGRA[regra]} (${nomeReferencia(competencia)})`;
}

function dataBanco(texto: string): Date {
  return new Date(`${texto}T00:00:00Z`);
}

/**
 * Cria as contas que faltam dos pagamentos fixos ativos, do mês de início até
 * o mês que vem. Pode rodar quantas vezes quiser: nunca duplica.
 */
export async function garantirPagamentosFixos(mesAtual = mesAtualManaus()): Promise<number> {
  const fixos = await prisma.pagamentoFixo.findMany({ where: { ativo: true, contrato: { ativo: true } } });
  const ate = somarMeses(mesAtual, MESES_A_FRENTE);
  const novas: Prisma.DespesaCreateManyInput[] = [];
  for (const f of fixos) {
    for (let comp = f.inicioCompetencia; comp <= ate; comp = somarMeses(comp, 1)) {
      novas.push({
        contratoId: f.contratoId,
        categoria: "EQUIPE",
        descricao: descricao(f.pessoa, f.regra, comp),
        favorecido: f.pessoa,
        valor: f.valor,
        vencimento: dataBanco(vencimentoDaRegra(f.regra, comp)),
        pagamentoFixoId: f.id,
        competencia: comp,
      });
    }
  }
  if (novas.length === 0) return 0;
  const r = await prisma.despesa.createMany({ data: novas, skipDuplicates: true });
  return r.count;
}

export type DadosFixo = {
  contratoId: string;
  pessoa: string;
  usuarioId?: string;
  regra: string;
  valorCentavos: number;
  /** AAAA-MM; padrão: mês atual */
  inicioCompetencia?: string;
};

async function validarUsuario(usuarioId?: string) {
  if (!usuarioId) return null;
  const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true } });
  if (!u) throw new ErroRegra("Usuário não encontrado.");
  return u.id;
}

function validarValor(valorCentavos: number) {
  if (!Number.isInteger(valorCentavos) || valorCentavos <= 0) {
    throw new ErroRegra("O valor do pagamento precisa ser maior que zero.");
  }
  return centavosParaDecimalTexto(valorCentavos);
}

export async function criarPagamentoFixo(ator: Ator, dados: DadosFixo) {
  exigir(ator, "equipe.gerenciar");
  const pessoa = dados.pessoa.trim();
  if (!pessoa) throw new ErroRegra("Informe quem recebe.");
  if (!REGRAS.includes(dados.regra as RegraVencimento)) throw new ErroRegra("Escolha a data do pagamento.");
  const contrato = await prisma.contrato.findUnique({ where: { id: dados.contratoId }, select: { ativo: true } });
  if (!contrato) throw new ErroNaoEncontrado("Contrato");
  if (!contrato.ativo) throw new ErroRegra("Este contrato está encerrado.");

  const fixo = await prisma.pagamentoFixo.create({
    data: {
      contratoId: dados.contratoId,
      pessoa,
      usuarioId: await validarUsuario(dados.usuarioId),
      regra: dados.regra as RegraVencimento,
      valor: validarValor(dados.valorCentavos),
      inicioCompetencia: validarReferencia(dados.inicioCompetencia || mesAtualManaus()),
    },
  });
  await garantirPagamentosFixos();
  return fixo;
}

/**
 * Mudar o valor vale para as contas ainda não pagas deste mês em diante,
 * menos as que foram ajustadas à mão para um mês específico.
 * Desativar remove as contas futuras ainda não pagas (e não ajustadas).
 * Reativar volta a gerar as contas a partir do mês atual.
 */
export async function alterarPagamentoFixo(
  ator: Ator,
  id: string,
  dados: { pessoa: string; usuarioId?: string; valorCentavos: number; ativo: boolean },
) {
  exigir(ator, "equipe.gerenciar");
  const atual = await prisma.pagamentoFixo.findUnique({ where: { id } });
  if (!atual) throw new ErroNaoEncontrado("Pagamento fixo");
  const pessoa = dados.pessoa.trim();
  if (!pessoa) throw new ErroRegra("Informe quem recebe.");
  const valor = validarValor(dados.valorCentavos);
  const usuarioId = await validarUsuario(dados.usuarioId);
  const mesAtual = mesAtualManaus();
  const naoPagasDaqui = {
    pagamentoFixoId: id,
    pagoEm: null,
    ajustadoManualmente: false,
    competencia: { gte: mesAtual },
  } satisfies Prisma.DespesaWhereInput;

  // Reativou um pagamento que estava parado: volta a valer deste mês em diante,
  // sem criar contas "atrasadas" dos meses em que ficou desativado.
  const reativou = !atual.ativo && dados.ativo;
  const inicioCompetencia =
    reativou && atual.inicioCompetencia < mesAtual ? mesAtual : atual.inicioCompetencia;

  await prisma.$transaction(async (tx) => {
    await tx.pagamentoFixo.update({
      where: { id },
      data: { pessoa, usuarioId, valor, ativo: dados.ativo, inicioCompetencia },
    });
    if (!dados.ativo) {
      await tx.despesa.deleteMany({ where: { ...naoPagasDaqui, vencimento: { gte: dataBanco(hojeManaus()) } } });
      return;
    }
    const contas = await tx.despesa.findMany({ where: naoPagasDaqui });
    for (const c of contas) {
      // A conta pode ter sido paga ou ajustada enquanto o reajuste aguardava.
      await tx.despesa.updateMany({
        where: { id: c.id, ...naoPagasDaqui },
        data: { valor, favorecido: pessoa, descricao: descricao(pessoa, atual.regra, c.competencia!) },
      });
    }
  });
  if (dados.ativo) await garantirPagamentosFixos();
}

export type PagamentoEquipeDTO = {
  id: string;
  competencia: string;
  vencimento: string;
  valor: number;
  pagoEm: string | null;
  situacao: Situacao;
  ajustadoManualmente: boolean;
};

export type FixoDTO = {
  id: string;
  contrato: { id: string; nome: string };
  pessoa: string;
  usuario: { id: string; nome: string } | null;
  regra: RegraVencimento;
  valor: number;
  ativo: boolean;
  inicioCompetencia: string;
  pagamentos: PagamentoEquipeDTO[];
};

/** Lista para ADMIN e RH: pagamentos fixos e as contas do mês passado ao próximo. */
export async function listarEquipe(ator: Ator): Promise<FixoDTO[]> {
  exigir(ator, "equipe.ver");
  await garantirPagamentosFixos();
  const mesAtual = mesAtualManaus();
  const hoje = hojeManaus();
  const fixos = await prisma.pagamentoFixo.findMany({
    include: {
      contrato: { select: { id: true, nome: true } },
      usuario: { select: { id: true, nome: true } },
      despesas: {
        where: { competencia: { gte: somarMeses(mesAtual, -1), lte: somarMeses(mesAtual, MESES_A_FRENTE) } },
        orderBy: { vencimento: "asc" },
      },
    },
    orderBy: [{ ativo: "desc" }, { pessoa: "asc" }, { regra: "asc" }],
  });
  return fixos.map((f) => ({
    id: f.id,
    contrato: f.contrato,
    pessoa: f.pessoa,
    usuario: f.usuario,
    regra: f.regra,
    valor: decimalParaCentavos(f.valor),
    ativo: f.ativo,
    inicioCompetencia: f.inicioCompetencia,
    pagamentos: f.despesas.map((d) => {
      const vencimento = dataDoBanco(d.vencimento)!;
      const pagoEm = dataDoBanco(d.pagoEm);
      return {
        id: d.id,
        competencia: d.competencia ?? "",
        vencimento,
        valor: centavosOuNulo(d.valor) ?? 0,
        pagoEm,
        situacao: situacaoDaConta({ vencimento, pagoEm }, hoje),
        ajustadoManualmente: d.ajustadoManualmente,
      };
    }),
  }));
}
