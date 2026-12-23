// Contas a pagar do contrato (só o ADMIN). Lista única: boletos, lojas,
// terceirizados, equipe, gasolina, alimentação...
import { Prisma, type CategoriaDespesa } from "@prisma/client";
import { somarDias } from "@/dominio/calendario";
import {
  CATEGORIAS,
  categoriaDoCusto,
  type Situacao,
} from "@/dominio/financeiro";
import { dataDoBanco } from "@/dominio/periodo";
import { exigir, type Ator } from "@/dominio/permissoes";
import { centavosOuNulo, centavosParaDecimalTexto, decimalParaCentavos } from "@/lib/dinheiro";
import { hojeManaus } from "@/lib/datas";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { datasDaConta } from "./dados-conta";
import { travarServico } from "./servicos";

export type DadosDespesa = {
  categoria: string;
  descricao: string;
  favorecido?: string;
  valorCentavos: number;
  /** AAAA-MM-DD */
  vencimento: string;
  observacao?: string;
  servicoId?: string;
  itemCustoId?: string;
};

export type DespesaDTO = {
  id: string;
  contratoId: string;
  categoria: CategoriaDespesa;
  descricao: string;
  favorecido: string | null;
  valor: number;
  vencimento: string;
  pagoEm: string | null;
  valorPago: number | null;
  situacao: Situacao;
  observacao: string | null;
  servico: { id: string; numero: number; titulo: string } | null;
  itemCustoId: string | null;
  pagamentoFixoId: string | null;
  competencia: string | null;
  ajustadoManualmente: boolean;
  anexos: { id: string; tipo: string; nomeOriginal: string }[];
};

const incluir = {
  servico: { select: { id: true, numero: true, titulo: true } },
  anexos: { select: { id: true, tipo: true, nomeOriginal: true }, orderBy: { criadoEm: "asc" } },
} satisfies Prisma.DespesaInclude;

type DespesaComRelacoes = Prisma.DespesaGetPayload<{ include: typeof incluir }>;

export function paraDTO(d: DespesaComRelacoes, hoje = hojeManaus()): DespesaDTO {
  return {
    id: d.id,
    contratoId: d.contratoId,
    categoria: d.categoria,
    descricao: d.descricao,
    favorecido: d.favorecido,
    valor: decimalParaCentavos(d.valor),
    ...datasDaConta(d, hoje),
    valorPago: centavosOuNulo(d.valorPago),
    observacao: d.observacao,
    servico: d.servico,
    itemCustoId: d.itemCustoId,
    pagamentoFixoId: d.pagamentoFixoId,
    competencia: d.competencia,
    ajustadoManualmente: d.ajustadoManualmente,
    anexos: d.anexos,
  };
}

export function lerDataTexto(texto: string, oQue: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new ErroRegra(`Informe ${oQue} (data válida).`);
  const data = new Date(`${texto}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== texto) {
    throw new ErroRegra(`Informe ${oQue} (data válida).`);
  }
  return data;
}

function validar(dados: DadosDespesa) {
  if (!CATEGORIAS.includes(dados.categoria as CategoriaDespesa)) throw new ErroRegra("Categoria inválida.");
  const descricao = dados.descricao.trim();
  if (!descricao) throw new ErroRegra("Informe a descrição da conta.");
  if (!Number.isInteger(dados.valorCentavos) || dados.valorCentavos <= 0) {
    throw new ErroRegra("O valor da conta precisa ser maior que zero.");
  }
  return {
    categoria: dados.categoria as CategoriaDespesa,
    descricao,
    favorecido: dados.favorecido?.trim() || null,
    valor: centavosParaDecimalTexto(dados.valorCentavos),
    vencimento: lerDataTexto(dados.vencimento, "o vencimento"),
    observacao: dados.observacao?.trim() || null,
  };
}

type Tx = Prisma.TransactionClient;

/**
 * Confere se o serviço (e o custo) são deste contrato e se o custo está livre.
 * Trava o serviço, como as mudanças de custo: sem isso, a conta podia nascer com
 * o valor antigo enquanto o custo novo também entrava na soma.
 */
async function validarLigacao(tx: Tx, contratoId: string, servicoId?: string, itemCustoId?: string, ignorarDespesaId?: string) {
  if (!servicoId) {
    if (itemCustoId) throw new ErroRegra("Escolha o serviço do custo.");
    return { servicoId: null, itemCustoId: null };
  }
  const servico = await travarServico(tx, servicoId);
  if (servico.contratoId !== contratoId) throw new ErroRegra("Serviço não encontrado neste contrato.");
  if (!itemCustoId) return { servicoId, itemCustoId: null };

  const item = await tx.itemCusto.findUnique({ where: { id: itemCustoId }, include: { despesa: true } });
  if (!item || item.servicoId !== servicoId || !item.ativo) throw new ErroRegra("Custo não encontrado neste serviço.");
  if (!item.aprovado) throw new ErroRegra("Esse custo ainda não foi aprovado.");
  if (item.despesa && item.despesa.id !== ignorarDespesaId) throw new ErroRegra("Esse custo já tem uma conta a pagar.");
  return { servicoId, itemCustoId };
}

async function gravarDespesa(tx: Tx, ator: Ator, contratoId: string, dados: DadosDespesa) {
  const data = validar(dados);
  const contrato = await tx.contrato.findUnique({ where: { id: contratoId }, select: { id: true } });
  if (!contrato) throw new ErroNaoEncontrado("Contrato");
  const ligacao = await validarLigacao(tx, contratoId, dados.servicoId, dados.itemCustoId);
  return tx.despesa.create({ data: { ...data, ...ligacao, contratoId, criadoPorId: ator.id } });
}

export async function criarDespesa(ator: Ator, contratoId: string, dados: DadosDespesa) {
  exigir(ator, "financeiro.gerenciar");
  return prisma.$transaction((tx) => gravarDespesa(tx, ator, contratoId, dados));
}

/** Atalho da ficha do serviço: transforma um custo aprovado em conta a pagar. */
export async function gerarContaDoCusto(ator: Ator, itemCustoId: string, vencimento?: string) {
  exigir(ator, "financeiro.gerenciar");
  return prisma.$transaction(async (tx) => {
    const achado = await tx.itemCusto.findUnique({ where: { id: itemCustoId }, select: { servicoId: true } });
    if (!achado) throw new ErroNaoEncontrado("Custo");
    const servico = await travarServico(tx, achado.servicoId);
    // Lê o custo depois da trava, para a conta nascer com o valor atual.
    const item = await tx.itemCusto.findUnique({ where: { id: itemCustoId } });
    if (!item || !item.ativo) throw new ErroRegra("Este custo foi alterado ou retirado agora há pouco. Recarregue a página.");
    return gravarDespesa(tx, ator, servico.contratoId, {
      categoria: categoriaDoCusto(item.tipo),
      descricao: `${item.descricao} (serviço nº ${servico.numero})`,
      favorecido: item.fornecedor ?? undefined,
      valorCentavos: decimalParaCentavos(item.valor),
      vencimento: vencimento || somarDias(hojeManaus(), 7),
      servicoId: servico.id,
      itemCustoId: item.id,
    });
  });
}

async function carregar(id: string) {
  const d = await prisma.despesa.findUnique({ where: { id } });
  if (!d) throw new ErroNaoEncontrado("Conta");
  return d;
}

export async function editarDespesa(ator: Ator, id: string, dados: DadosDespesa) {
  exigir(ator, "financeiro.gerenciar");
  const atual = await carregar(id);
  if (atual.pagoEm) throw new ErroRegra("Conta já paga não pode ser alterada. Desfaça o pagamento antes.");
  const data = validar(dados);

  // Conta do pagamento fixo mudada à mão: este mês deixa de seguir o valor fixo.
  const mudouValorOuData =
    decimalParaCentavos(atual.valor) !== dados.valorCentavos ||
    dataDoBanco(atual.vencimento) !== dados.vencimento;
  const ajustadoManualmente = atual.ajustadoManualmente || (atual.pagamentoFixoId !== null && mudouValorOuData);
  if (atual.pagamentoFixoId && data.categoria !== "EQUIPE") {
    throw new ErroRegra("Conta de pagamento da equipe precisa continuar na categoria Equipe.");
  }

  const [editada] = await prisma.$transaction(async (tx) => {
    const ligacao = await validarLigacao(tx, atual.contratoId, dados.servicoId, dados.itemCustoId, id);
    return tx.despesa.updateManyAndReturn({
      where: { id, pagoEm: null },
      data: { ...data, ...ligacao, ajustadoManualmente },
    });
  });
  if (!editada) {
    await carregar(id);
    throw new ErroRegra("Conta já paga não pode ser alterada. Desfaça o pagamento antes.");
  }
  return editada;
}

export async function pagarDespesa(ator: Ator, id: string, dados: { pagoEm: string; valorPagoCentavos?: number }) {
  exigir(ator, "financeiro.gerenciar");
  const atual = await carregar(id);
  if (atual.pagoEm) throw new ErroRegra("Esta conta já está paga.");
  const pagoEm = lerDataTexto(dados.pagoEm, "a data do pagamento");
  if (dados.pagoEm > hojeManaus()) throw new ErroRegra("A data do pagamento não pode ser no futuro.");
  const valorPago = dados.valorPagoCentavos ?? decimalParaCentavos(atual.valor);
  if (!Number.isInteger(valorPago) || valorPago <= 0) throw new ErroRegra("O valor pago precisa ser maior que zero.");
  const { count } = await prisma.despesa.updateMany({
    where: { id, pagoEm: null },
    data: { pagoEm, valorPago: centavosParaDecimalTexto(valorPago) },
  });
  if (count === 0) throw new ErroRegra("Esta conta já está paga.");
  return carregar(id);
}

export async function desfazerPagamento(ator: Ator, id: string) {
  exigir(ator, "financeiro.gerenciar");
  const atual = await carregar(id);
  if (!atual.pagoEm) throw new ErroRegra("Esta conta não está paga.");
  return prisma.despesa.update({ where: { id }, data: { pagoEm: null, valorPago: null } });
}

/** Devolve as chaves dos anexos para apagar os arquivos depois. */
export async function excluirDespesa(ator: Ator, id: string): Promise<string[]> {
  exigir(ator, "financeiro.gerenciar");
  const atual = await carregar(id);
  if (atual.pagoEm) throw new ErroRegra("Conta paga não pode ser excluída. Desfaça o pagamento antes.");
  if (atual.pagamentoFixoId) {
    throw new ErroRegra("Esta conta vem de um pagamento fixo da equipe: ajuste o valor do mês ou desative o pagamento fixo.");
  }
  const anexos = await prisma.anexo.findMany({ where: { despesaId: id }, select: { chave: true } });
  const { count } = await prisma.despesa.deleteMany({ where: { id, pagoEm: null, pagamentoFixoId: null } });
  if (!count) {
    await carregar(id); // Se outra pessoa já excluiu, informa que a conta não existe.
    throw new ErroRegra("Conta paga não pode ser excluída. Desfaça o pagamento antes.");
  }
  return anexos.map((a) => a.chave);
}

export type FiltroDespesas = {
  situacao?: "abertas" | "pagas" | "todas";
  categoria?: string;
};

export async function listarDespesas(ator: Ator, contratoId: string, filtro: FiltroDespesas = {}): Promise<DespesaDTO[]> {
  exigir(ator, "financeiro.gerenciar");
  const where: Prisma.DespesaWhereInput = { contratoId };
  if (filtro.situacao === "abertas" || !filtro.situacao) where.pagoEm = null;
  if (filtro.situacao === "pagas") where.pagoEm = { not: null };
  if (filtro.categoria && CATEGORIAS.includes(filtro.categoria as CategoriaDespesa)) {
    where.categoria = filtro.categoria as CategoriaDespesa;
  }
  const despesas = await prisma.despesa.findMany({
    where,
    include: incluir,
    orderBy: filtro.situacao === "pagas" ? [{ pagoEm: "desc" }] : [{ vencimento: "asc" }, { criadoEm: "asc" }],
    take: 500,
  });
  const hoje = hojeManaus();
  return despesas.map((d) => paraDTO(d, hoje));
}

export async function obterDespesa(ator: Ator, id: string): Promise<DespesaDTO> {
  exigir(ator, "financeiro.gerenciar");
  const d = await prisma.despesa.findUnique({ where: { id }, include: incluir });
  if (!d) throw new ErroNaoEncontrado("Conta");
  return paraDTO(d);
}
