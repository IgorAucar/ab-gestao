// Ficha do serviço: registro, orçamento, custos, aprovação e autorização.
// Toda função confere permissão e status. Preço final e lucro só saem para o ADMIN.
import { Prisma, type TipoCusto } from "@prisma/client";
import { exigir, pode, type Ator } from "@/dominio/permissoes";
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
import { ErroNaoEncontrado, ErroPermissao, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";

type Tx = Prisma.TransactionClient;

const TIPOS_CUSTO: TipoCusto[] = ["MATERIAL", "MAO_DE_OBRA", "TERCEIRIZADO", "OUTRO"];

export const NOMES_TIPO_CUSTO: Record<TipoCusto, string> = {
  MATERIAL: "Material (loja)",
  MAO_DE_OBRA: "Mão de obra",
  TERCEIRIZADO: "Terceirizado",
  OUTRO: "Outro",
};

// ---------- apoio ----------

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
async function travarServico(tx: Tx, id: string) {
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

/** Aprova os custos pendentes; um custo novo que substitui outro desativa o antigo. */
async function aprovarPendentes(tx: Tx, servicoId: string, ids?: string[]) {
  const pendentes = await tx.itemCusto.findMany({
    where: { servicoId, ativo: true, aprovado: false, ...(ids ? { id: { in: ids } } : {}) },
  });
  const agora = new Date();
  for (const item of pendentes) {
    await tx.itemCusto.update({ where: { id: item.id }, data: { aprovado: true, aprovadoEm: agora } });
    if (item.substituiId) {
      await tx.itemCusto.updateMany({ where: { id: item.substituiId }, data: { ativo: false } });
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
  if (data.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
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
      ehAdmin ? "Custo lançado" : "Custo lançado (aguardando aprovação)",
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
    const item = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!item || !item.ativo) throw new ErroNaoEncontrado("Custo");
    const servico = await travarServico(tx, item.servicoId);
    exigirStatus(servico.status, "custos");
    const detalhe = `${data.descricao}: ${formatarCentavos(decimalParaCentavos(item.valor))} → ${formatarCentavos(dados.valorCentavos)}`;

    if (!item.aprovado) {
      await registrarHistorico(tx, item.servicoId, ator.id, "Custo pendente alterado", detalhe);
      return tx.itemCusto.update({ where: { id: itemId }, data });
    }

    if (ehAdmin) {
      await tx.itemCusto.update({ where: { id: itemId }, data: { ativo: false } });
      await registrarHistorico(tx, item.servicoId, ator.id, "Custo alterado", detalhe);
      return tx.itemCusto.create({
        data: { ...data, servicoId: item.servicoId, substituiId: itemId, aprovado: true, aprovadoEm: new Date() },
      });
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
    await aprovarPendentes(tx, item.servicoId, [itemId]);
    await registrarHistorico(
      tx,
      item.servicoId,
      ator.id,
      item.substituiId ? "Mudança de custo aprovada" : "Custo aprovado",
      `${item.descricao}: ${formatarCentavos(decimalParaCentavos(item.valor))}`,
    );
  });
}

/** Pendente: quem lança pode apagar. Aprovado: só o ADMIN retira (fica no histórico). */
export async function removerCusto(ator: Ator, itemId: string) {
  exigir(ator, "servicos.custos");
  return prisma.$transaction(async (tx) => {
    const item = await tx.itemCusto.findUnique({ where: { id: itemId } });
    if (!item || !item.ativo) throw new ErroNaoEncontrado("Custo");
    const servico = await travarServico(tx, item.servicoId);
    exigirStatus(servico.status, "custos");
    const detalhe = `${item.descricao}: ${formatarCentavos(decimalParaCentavos(item.valor))}`;
    if (item.aprovado) {
      if (!pode(ator.papel, "servicos.aprovar")) {
        throw new ErroPermissao("Só o administrador pode retirar um custo já aprovado.");
      }
      await tx.itemCusto.update({ where: { id: itemId }, data: { ativo: false } });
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
  totais: { custosAprovados: number; custosPendentes: number; lucro: number | null };
  anexos: { id: string; tipo: string; nomeOriginal: string; mime: string; tamanho: number; enviadoPor: string; enviadoPorId: string; criadoEm: Date }[];
  historico: { id: string; acao: string; detalhe: string | null; usuario: string; criadoEm: Date }[];
  verFinanceiro: boolean;
};

function custoDTO(i: {
  id: string;
  tipo: TipoCusto;
  descricao: string;
  fornecedor: string | null;
  valor: Prisma.Decimal;
  aprovado: boolean;
  substituiId: string | null;
  criadoEm: Date;
}): CustoDTO {
  return {
    id: i.id,
    tipo: i.tipo,
    descricao: i.descricao,
    fornecedor: i.fornecedor,
    valor: decimalParaCentavos(i.valor),
    aprovado: i.aprovado,
    substituiId: i.substituiId,
    criadoEm: i.criadoEm,
  };
}

export async function listarServicos(
  ator: Ator,
  contratoId: string,
  filtro: { status?: StatusServico[] } = {},
): Promise<ServicoResumoDTO[]> {
  exigir(ator, "servicos.ver");
  const verFinanceiro = pode(ator.papel, "financeiro.verPrecoFinal");
  const servicos = await prisma.servico.findMany({
    where: { contratoId, ...(filtro.status ? { status: { in: filtro.status } } : {}) },
    include: {
      medicao: { select: { id: true, referencia: true, status: true } },
      _count: { select: { itens: { where: { ativo: true, aprovado: false } } } },
    },
    orderBy: { numero: "desc" },
  });
  return servicos.map((s) => ({
    id: s.id,
    numero: s.numero,
    titulo: s.titulo,
    local: s.local,
    status: s.status,
    valorOrcado: centavosOuNulo(s.valorOrcado),
    valorFinal: verFinanceiro ? centavosOuNulo(s.valorFinal) : null,
    custosPendentes: s._count.itens,
    medicao: s.medicao,
    criadoEm: s.criadoEm,
  }));
}

export async function obterServico(ator: Ator, id: string): Promise<ServicoDTO> {
  exigir(ator, "servicos.ver");
  const verFinanceiro = pode(ator.papel, "financeiro.verPrecoFinal");
  const s = await prisma.servico.findUnique({
    where: { id },
    include: {
      contrato: { select: { id: true, nome: true } },
      medicao: { select: { id: true, referencia: true, status: true } },
      criadoPor: { select: { nome: true } },
      itens: { orderBy: { criadoEm: "asc" } },
      anexos: { orderBy: { criadoEm: "desc" }, include: { enviadoPor: { select: { nome: true } } } },
      historico: { orderBy: { criadoEm: "desc" }, include: { usuario: { select: { nome: true } } } },
    },
  });
  if (!s) throw new ErroNaoEncontrado("Serviço");

  const custos = s.itens.filter((i) => i.ativo).map(custoDTO);
  const resumo = resumirCustos(custos.map((c) => ({ valorCentavos: c.valor, aprovado: c.aprovado, ativo: true })));
  const valorFinal = centavosOuNulo(s.valorFinal);

  return {
    id: s.id,
    numero: s.numero,
    titulo: s.titulo,
    local: s.local,
    status: s.status,
    descricao: s.descricao,
    valorOrcado: centavosOuNulo(s.valorOrcado),
    valorFinal: verFinanceiro ? valorFinal : null,
    custosPendentes: resumo.qtdPendentes,
    medicao: s.medicao,
    criadoEm: s.criadoEm,
    contrato: s.contrato,
    autorizacaoData: s.autorizacaoData,
    autorizacaoReferencia: s.autorizacaoReferencia,
    criadoPor: s.criadoPor.nome,
    custos,
    custosAnteriores: s.itens.filter((i) => !i.ativo).map(custoDTO),
    totais: {
      custosAprovados: resumo.aprovados,
      custosPendentes: resumo.pendentes,
      lucro: verFinanceiro ? calcularLucro(valorFinal, resumo.aprovados) : null,
    },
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
