// Ficha do serviço: registro, orçamento, custos, aprovação e autorização.
// Toda função confere permissão e status. Preço final e lucro só saem para o ADMIN.
import { Prisma, type Despesa, type ItemCusto, type Servico, type TipoCusto } from "@prisma/client";
import { exigir, pode, type Ator } from "@/dominio/permissoes";
import { custoDoServico, type Situacao } from "@/dominio/financeiro";
import {
  calcularLucro,
  exigirStatus,
  exigirValorPositivo,
  resumirCustos,
  type StatusServico,
} from "@/dominio/servico";
import {
  centavosOuNulo,
  centavosParaDecimalTexto,
  decimalParaCentavos,
  formatarCentavos,
} from "@/lib/dinheiro";
import { hojeManaus } from "@/lib/datas";
import { ErroNaoEncontrado, ErroPermissao, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { custoDaConta, datasDaConta } from "./dados-conta";

type Tx = Prisma.TransactionClient;

const TIPOS_CUSTO: TipoCusto[] = ["MATERIAL", "MAO_DE_OBRA", "TERCEIRIZADO", "OUTRO"];

export const NOMES_TIPO_CUSTO: Record<TipoCusto, string> = {
  MATERIAL: "Material (loja)",
  MAO_DE_OBRA: "Mão de obra",
  TERCEIRIZADO: "Terceirizado",
  OUTRO: "Outro",
};

// ---------- apoio ----------

// Estes textos identificam também os eventos já gravados nos históricos antigos.
export const ACOES_MEDICAO = {
  incluir: "Incluído na medição",
  retirar: "Retirado da medição",
  excluir: "Retirado da medição (medição excluída)",
  fechar: "Cobrado na medição fechada",
} as const;

export async function registrarHistorico(
  tx: Tx,
  servicoId: string,
  usuarioId: string,
  acao: string,
  detalhe?: string,
) {
  await tx.historicoServico.create({ data: { servicoId, usuarioId, acao, detalhe: detalhe ?? null } });
}

/** Trava a linha do serviço até o fim da transação e devolve o registro. */
export async function travarServico(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "servicos" WHERE id = ${id} FOR UPDATE`;
  const servico = await tx.servico.findUnique({ where: { id } });
  if (!servico) throw new ErroNaoEncontrado("Serviço");
  return servico;
}

function exigirTexto(valor: string | undefined, oQue: string): string {
  const v = valor?.trim() ?? "";
  if (!v) throw new ErroRegra(`Informe ${oQue}.`);
  return v;
}

function lerData(texto: string, oQue: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) throw new ErroRegra(`${oQue} inválida.`);
  const data = new Date(`${texto}T00:00:00Z`);
  if (Number.isNaN(data.getTime())) throw new ErroRegra(`${oQue} inválida.`);
  return data;
}

/**
 * Um custo aprovado foi substituído por outro: a conta a pagar que já existia
 * passa a ser do custo novo (senão o custo do serviço contaria duas vezes).
 * Se a conta ainda não foi paga, o valor dela acompanha o custo novo.
 */
async function moverContaDoCusto(tx: Tx, antigoId: string, novo: { id: string; valor: Prisma.Decimal | string }) {
  const conta = await tx.despesa.findUnique({ where: { itemCustoId: antigoId } });
  if (!conta) return;
  await tx.despesa.update({ where: { id: conta.id }, data: { itemCustoId: novo.id } });
  await tx.despesa.updateMany({ where: { id: conta.id, pagoEm: null }, data: { valor: novo.valor } });
}

async function desativarCusto(tx: Tx, id: string) {
  await tx.itemCusto.update({ where: { id }, data: { ativo: false } });
  await tx.itemCusto.updateMany({
    where: { substituiId: id, ativo: true, aprovado: false },
    data: { ativo: false },
  });
}

/** Aprova os custos pendentes; um custo novo que substitui outro desativa o antigo. */
async function aprovarPendentes(tx: Tx, servicoId: string, ids?: string[]) {
  const pendentes = await tx.itemCusto.findMany({
    where: { servicoId, ativo: true, aprovado: false, ...(ids ? { id: { in: ids } } : {}) },
  });
  const agora = new Date();
  for (const item of pendentes) {
    if (item.substituiId) {
      const original = await tx.itemCusto.findFirst({
        where: { id: item.substituiId, servicoId, ativo: true, aprovado: true },
      });
      if (!original) throw new ErroRegra("O custo original já foi alterado ou retirado. Atualize a página.");
    }
    await tx.itemCusto.update({ where: { id: item.id }, data: { aprovado: true, aprovadoEm: agora } });
    if (item.substituiId) {
      await desativarCusto(tx, item.substituiId);
      await moverContaDoCusto(tx, item.substituiId, item);
    }
  }
  return pendentes;
}

// ---------- registro ----------

export type DadosServico = { titulo: string; local: string; descricao?: string };

export async function criarServico(ator: Ator, contratoId: string, dados: DadosServico) {
  exigir(ator, "servicos.registrar");
  const titulo = exigirTexto(dados.titulo, "o que é o serviço");
  const local = exigirTexto(dados.local, "o local");

  return prisma.$transaction(async (tx) => {
    // Trava o contrato para o número sequencial não repetir.
    await tx.$queryRaw`SELECT id FROM "contratos" WHERE id = ${contratoId} FOR UPDATE`;
    const contrato = await tx.contrato.findUnique({ where: { id: contratoId } });
    if (!contrato) throw new ErroNaoEncontrado("Contrato");
    if (!contrato.ativo) throw new ErroRegra("Este contrato está encerrado.");

    const ultimo = await tx.servico.aggregate({ where: { contratoId }, _max: { numero: true } });
    const servico = await tx.servico.create({
      data: {
        contratoId,
        numero: (ultimo._max.numero ?? 0) + 1,
        titulo,
        local,
        descricao: dados.descricao?.trim() || null,
        criadoPorId: ator.id,
      },
    });
    await registrarHistorico(tx, servico.id, ator.id, "Serviço registrado");
    return servico;
  });
}

export async function editarServico(ator: Ator, id: string, dados: DadosServico) {
  exigir(ator, "servicos.registrar");
  const titulo = exigirTexto(dados.titulo, "o que é o serviço");
  const local = exigirTexto(dados.local, "o local");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "editar");
    await registrarHistorico(tx, id, ator.id, "Dados do serviço editados");
    return tx.servico.update({
      where: { id },
      data: { titulo, local, descricao: dados.descricao?.trim() || null },
    });
  });
}

// ---------- orçamento (Carol) ----------

export async function registrarOrcamento(ator: Ator, id: string, valorCentavos: number) {
  exigir(ator, "servicos.orcamento");
  exigirValorPositivo(valorCentavos, "O orçamento");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "orcar");
    await registrarHistorico(tx, id, ator.id, "Orçamento informado", formatarCentavos(valorCentavos));
    return tx.servico.update({
      where: { id },
      data: { valorOrcado: centavosParaDecimalTexto(valorCentavos), status: "ORCADO" },
    });
  });
}

// ---------- aprovação e valor final (Neto) ----------

export async function aprovarServico(ator: Ator, id: string, valorFinalCentavos: number) {
  exigir(ator, "servicos.aprovar");
  exigirValorPositivo(valorFinalCentavos, "O valor final");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "aprovar");
    const aprovados = await aprovarPendentes(tx, id);
    await registrarHistorico(
      tx,
      id,
      ator.id,
      "Serviço aprovado e valor final definido",
      aprovados.length ? `${aprovados.length} custo(s) aprovado(s) junto` : undefined,
    );
    return tx.servico.update({
      where: { id },
      data: { valorFinal: centavosParaDecimalTexto(valorFinalCentavos), status: "APROVADO" },
    });
  });
}

export async function definirValorFinal(ator: Ator, id: string, valorFinalCentavos: number) {
  exigir(ator, "servicos.aprovar");
  exigirValorPositivo(valorFinalCentavos, "O valor final");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "definirValorFinal");
    await registrarHistorico(tx, id, ator.id, "Valor final ajustado");
    return tx.servico.update({
      where: { id },
      data: { valorFinal: centavosParaDecimalTexto(valorFinalCentavos) },
    });
  });
}

// ---------- autorização da fiscal (Bruno) ----------

export async function registrarAutorizacao(
  ator: Ator,
  id: string,
  dados: { data: string; referencia?: string },
) {
  exigir(ator, "servicos.autorizacaoFiscal");
  const data = lerData(dados.data, "Data da autorização");
  if (dados.data > hojeManaus()) {
    throw new ErroRegra("A data da autorização não pode ser no futuro.");
  }
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "autorizar");
    const referencia = dados.referencia?.trim() || null;
    await registrarHistorico(tx, id, ator.id, "Autorização da fiscal registrada", referencia ?? undefined);
    return tx.servico.update({
      where: { id },
      data: { status: "AUTORIZADO", autorizacaoData: data, autorizacaoReferencia: referencia },
      select: { id: true, status: true },
    });
  });
}

// ---------- cancelamento ----------

export async function cancelarServico(ator: Ator, id: string, motivo: string) {
  exigir(ator, "servicos.cancelar");
  const texto = exigirTexto(motivo, "o motivo do cancelamento");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, id);
    exigirStatus(servico.status, "cancelar");
    await registrarHistorico(tx, id, ator.id, "Serviço cancelado", texto);
    // Fora do status MEDIDO, a medição (se houver) ainda está aberta: sai dela.
    return tx.servico.update({ where: { id }, data: { status: "CANCELADO", medicaoId: null } });
  });
}

// ---------- custos ----------

export type DadosCusto = {
  tipo: string;
  descricao: string;
  fornecedor?: string;
  valorCentavos: number;
};

function validarCusto(dados: DadosCusto) {
  if (!TIPOS_CUSTO.includes(dados.tipo as TipoCusto)) throw new ErroRegra("Tipo de custo inválido.");
  exigirValorPositivo(dados.valorCentavos, "O valor do custo");
  return {
    tipo: dados.tipo as TipoCusto,
    descricao: exigirTexto(dados.descricao, "a descrição do custo"),
    fornecedor: dados.fornecedor?.trim() || null,
    valor: centavosParaDecimalTexto(dados.valorCentavos),
  };
}

/** Custos lançados pelo ADMIN já entram aprovados; os demais aguardam aprovação. */
export async function adicionarCusto(ator: Ator, servicoId: string, dados: DadosCusto) {
  exigir(ator, "servicos.custos");
  const data = validarCusto(dados);
  const ehAdmin = pode(ator.papel, "servicos.aprovar");
  return prisma.$transaction(async (tx) => {
    const servico = await travarServico(tx, servicoId);
    exigirStatus(servico.status, "custos");
    await registrarHistorico(
      tx,
      servicoId,
      ator.id,
      ehAdmin ? "Custo lançado" : "Custo lançado (falta aprovação)",
      `${data.descricao}: ${formatarCentavos(dados.valorCentavos)}`,
    );
    return tx.itemCusto.create({
      data: { ...data, servicoId, aprovado: ehAdmin, aprovadoEm: ehAdmin ? new Date() : null },
    });
  });
}

/**
 * Custo ainda pendente: muda direto. Custo já aprovado: vira um custo novo,
 * pendente, que substitui o antigo quando o ADMIN aprovar.
 */
export async function alterarCusto(ator: Ator, itemId: string, dados: DadosCusto) {
  exigir(ator, "servicos.custos");
  const data = validarCusto(dados);
  const ehAdmin = pode(ator.papel, "servicos.aprovar");

  return prisma.$transaction(async (tx) => {
    const achado = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!achado) throw new ErroNaoEncontrado("Custo");
    const servico = await travarServico(tx, achado.servicoId);
    // Relê depois da trava: duas alterações ao mesmo tempo não viram dois custos.
    const item = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!item || !item.ativo) throw new ErroRegra("Este custo foi alterado ou retirado agora há pouco. Recarregue a página.");
    exigirStatus(servico.status, "custos");
    const detalhe = `${data.descricao}: ${formatarCentavos(decimalParaCentavos(item.valor))} → ${formatarCentavos(dados.valorCentavos)}`;

    if (!item.aprovado) {
      await registrarHistorico(tx, item.servicoId, ator.id, "Custo pendente alterado", detalhe);
      return tx.itemCusto.update({ where: { id: itemId }, data });
    }

    if (ehAdmin) {
      await desativarCusto(tx, itemId);
      await registrarHistorico(tx, item.servicoId, ator.id, "Custo alterado", detalhe);
      const novo = await tx.itemCusto.create({
        data: { ...data, servicoId: item.servicoId, substituiId: itemId, aprovado: true, aprovadoEm: new Date() },
      });
      await moverContaDoCusto(tx, itemId, novo);
      return novo;
    }

    // Já existe uma alteração pendente para este custo? Atualiza a mesma.
    const pendente = await tx.itemCusto.findFirst({ where: { substituiId: itemId, ativo: true, aprovado: false } });
    await registrarHistorico(tx, item.servicoId, ator.id, "Mudança de custo enviada para aprovação", detalhe);
    if (pendente) return tx.itemCusto.update({ where: { id: pendente.id }, data });
    return tx.itemCusto.create({ data: { ...data, servicoId: item.servicoId, substituiId: itemId } });
  });
}

export async function aprovarCusto(ator: Ator, itemId: string) {
  exigir(ator, "servicos.aprovar");
  return prisma.$transaction(async (tx) => {
    const item = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!item || !item.ativo) throw new ErroNaoEncontrado("Custo");
    if (item.aprovado) throw new ErroRegra("Este custo já está aprovado.");
    const servico = await travarServico(tx, item.servicoId);
    exigirStatus(servico.status, "custos");
    const [aprovado] = await aprovarPendentes(tx, item.servicoId, [itemId]);
    if (!aprovado) throw new ErroRegra("O custo já mudou. Atualize a página.");
    await registrarHistorico(
      tx,
      item.servicoId,
      ator.id,
      item.substituiId ? "Mudança de custo aprovada" : "Custo aprovado",
      `${aprovado.descricao}: ${formatarCentavos(decimalParaCentavos(aprovado.valor))}`,
    );
  });
}

/** Pendente: quem lança pode apagar. Aprovado: só o ADMIN retira (fica no histórico). */
export async function removerCusto(ator: Ator, itemId: string) {
  exigir(ator, "servicos.custos");
  return prisma.$transaction(async (tx) => {
    const antes = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!antes) throw new ErroNaoEncontrado("Custo");
    const servico = await travarServico(tx, antes.servicoId);
    const item = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!item || !item.ativo) throw new ErroNaoEncontrado("Custo");
    exigirStatus(servico.status, "custos");
    const detalhe = `${item.descricao}: ${formatarCentavos(decimalParaCentavos(item.valor))}`;
    if (item.aprovado) {
      if (!pode(ator.papel, "servicos.aprovar")) {
        throw new ErroPermissao("Só o administrador pode retirar um custo já aprovado.");
      }
      await desativarCusto(tx, itemId);
    } else {
      await tx.itemCusto.delete({ where: { id: itemId } });
    }
    await registrarHistorico(tx, item.servicoId, ator.id, "Custo retirado", detalhe);
  });
}

// ---------- leitura ----------

export type CustoDTO = {
  id: string;
  tipo: TipoCusto;
  descricao: string;
  fornecedor: string | null;
  valor: number;
  aprovado: boolean;
  substituiId: string | null;
  criadoEm: Date;
  /** Já virou conta a pagar (só preenchido para o ADMIN). */
  temConta: boolean;
};

export type ContaLigadaDTO = {
  id: string;
  descricao: string;
  valor: number;
  vencimento: string;
  pagoEm: string | null;
  situacao: Situacao;
  itemCustoId: string | null;
};

export type ServicoResumoDTO = {
  id: string;
  numero: number;
  titulo: string;
  local: string;
  status: StatusServico;
  valorOrcado: number | null;
  /** null para quem não é ADMIN. */
  valorFinal: number | null;
  custosPendentes: number;
  medicao: { id: string; referencia: string; status: "ABERTA" | "FECHADA" } | null;
  criadoEm: Date;
};

export type ServicoDTO = ServicoResumoDTO & {
  contrato: { id: string; nome: string };
  descricao: string | null;
  autorizacaoData: Date | null;
  autorizacaoReferencia: string | null;
  criadoPor: string;
  custos: CustoDTO[];
  /** Custos que já foram substituídos ou retirados (para consulta). */
  custosAnteriores: CustoDTO[];
  totais: {
    custosAprovados: number;
    custosPendentes: number;
    /** Contas a pagar ligadas ao serviço (só ADMIN; 0 para os demais). */
    custoReal: number;
    /** Custos aprovados que ainda não viraram conta. */
    custoEstimado: number;
    lucro: number | null;
  };
  /** Contas a pagar ligadas (só para o ADMIN). */
  contas: ContaLigadaDTO[];
  anexos: { id: string; tipo: string; nomeOriginal: string; mime: string; tamanho: number; enviadoPor: string; enviadoPorId: string; criadoEm: Date }[];
  historico: { id: string; acao: string; detalhe: string | null; usuario: string; criadoEm: Date }[];
  verFinanceiro: boolean;
};

function custoDTO(i: ItemCusto, comConta = new Set<string>()): CustoDTO {
  return {
    id: i.id,
    tipo: i.tipo,
    descricao: i.descricao,
    fornecedor: i.fornecedor,
    valor: decimalParaCentavos(i.valor),
    aprovado: i.aprovado,
    substituiId: i.substituiId,
    criadoEm: i.criadoEm,
    temConta: comConta.has(i.id),
  };
}

function acessoAoServico(ator: Ator) {
  exigir(ator, "servicos.ver");
  return {
    verFinanceiro: pode(ator.papel, "financeiro.verPrecoFinal"),
    verMedicao: pode(ator.papel, "medicoes.gerenciar"),
  };
}

const dadosMedicao = { select: { id: true, referencia: true, status: true } } as const;

function resumoServico(
  s: Servico & { medicao?: ServicoResumoDTO["medicao"] },
  acesso: ReturnType<typeof acessoAoServico>,
): Omit<ServicoResumoDTO, "custosPendentes"> {
  return {
    id: s.id,
    numero: s.numero,
    titulo: s.titulo,
    local: s.local,
    status: s.status,
    valorOrcado: centavosOuNulo(s.valorOrcado),
    valorFinal: acesso.verFinanceiro ? centavosOuNulo(s.valorFinal) : null,
    medicao: acesso.verMedicao ? s.medicao ?? null : null,
    criadoEm: s.criadoEm,
  };
}

function custosDaFicha(itens: ItemCusto[], despesas: Despesa[], verFinanceiro: boolean, valorFinal: number | null) {
  const hoje = hojeManaus();
  const contas: ContaLigadaDTO[] = despesas.map((d) => ({
    id: d.id,
    descricao: d.descricao,
    ...custoDaConta(d),
    ...datasDaConta(d, hoje),
  }));
  const comConta = new Set(contas.flatMap((c) => c.itemCustoId ? [c.itemCustoId] : []));
  const custos = itens.filter((i) => i.ativo).map((i) => custoDTO(i, comConta));
  const resumo = resumirCustos(custos.map((c) => ({ valorCentavos: c.valor, aprovado: c.aprovado, ativo: true })));
  const custo = custoDoServico({ contasLigadas: contas, custosAprovados: custos.filter((c) => c.aprovado) });
  return {
    custos,
    custosAnteriores: itens.filter((i) => !i.ativo).map((i) => custoDTO(i)),
    contas,
    custosPendentes: resumo.qtdPendentes,
    totais: {
      custosAprovados: resumo.aprovados,
      custosPendentes: resumo.pendentes,
      custoReal: verFinanceiro ? custo.real : 0,
      custoEstimado: verFinanceiro ? custo.estimado : resumo.aprovados,
      lucro: verFinanceiro ? calcularLucro(valorFinal, custo.total) : null,
    },
  };
}

export async function listarServicos(
  ator: Ator,
  contratoId: string,
  filtro: { status?: StatusServico[] } = {},
): Promise<ServicoResumoDTO[]> {
  const acesso = acessoAoServico(ator);
  const servicos = await prisma.servico.findMany({
    where: { contratoId, ...(filtro.status ? { status: { in: filtro.status } } : {}) },
    include: {
      medicao: acesso.verMedicao ? dadosMedicao : false,
      _count: { select: { itens: { where: { ativo: true, aprovado: false } } } },
    },
    orderBy: { numero: "desc" },
  });
  return servicos.map((s) => ({ ...resumoServico(s, acesso), custosPendentes: s._count.itens }));
}

export async function obterServico(ator: Ator, id: string): Promise<ServicoDTO> {
  const acesso = acessoAoServico(ator);
  const { verMedicao, verFinanceiro } = acesso;
  const s = await prisma.servico.findUnique({
    where: { id },
    include: {
      contrato: { select: { id: true, nome: true } },
      medicao: verMedicao ? dadosMedicao : false,
      criadoPor: { select: { nome: true } },
      itens: { orderBy: { criadoEm: "asc" } },
      anexos: { orderBy: { criadoEm: "desc" }, include: { enviadoPor: { select: { nome: true } } } },
      historico: {
        where: verMedicao ? {} : { acao: { notIn: Object.values(ACOES_MEDICAO) } },
        orderBy: { criadoEm: "desc" },
        include: { usuario: { select: { nome: true } } },
      },
      despesas: verFinanceiro ? { orderBy: { vencimento: "asc" } } : false,
    },
  });
  if (!s) throw new ErroNaoEncontrado("Serviço");

  const resumo = resumoServico(s, acesso);
  return {
    ...resumo,
    ...custosDaFicha(s.itens, s.despesas ?? [], verFinanceiro, resumo.valorFinal),
    descricao: s.descricao,
    contrato: s.contrato,
    autorizacaoData: s.autorizacaoData,
    autorizacaoReferencia: s.autorizacaoReferencia,
    criadoPor: s.criadoPor.nome,
    anexos: s.anexos.map((a) => ({
      id: a.id,
      tipo: a.tipo,
      nomeOriginal: a.nomeOriginal,
      mime: a.mime,
      tamanho: a.tamanho,
      enviadoPor: a.enviadoPor.nome,
      enviadoPorId: a.enviadoPorId,
      criadoEm: a.criadoEm,
    })),
    historico: s.historico.map((h) => ({
      id: h.id,
      acao: h.acao,
      detalhe: h.detalhe,
      usuario: h.usuario.nome,
      criadoEm: h.criadoEm,
    })),
    verFinanceiro,
  };
}
