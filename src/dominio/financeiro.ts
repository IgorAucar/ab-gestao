// Regras do financeiro: situação das contas, lembretes, custo e lucro. Puro.
import { somarDias, type DataTexto } from "./calendario";

export type Categoria =
  | "MATERIAL"
  | "MAO_DE_OBRA"
  | "TERCEIRIZADO"
  | "EQUIPE"
  | "GASOLINA"
  | "ALIMENTACAO"
  | "BOLETO"
  | "OUTRO";

export const NOMES_CATEGORIA: Record<Categoria, string> = {
  MATERIAL: "Compras nas lojas / material",
  MAO_DE_OBRA: "Mão de obra",
  TERCEIRIZADO: "Terceirizados",
  EQUIPE: "Pagamentos da equipe",
  GASOLINA: "Gasolina",
  ALIMENTACAO: "Alimentação",
  BOLETO: "Boletos",
  OUTRO: "Outros",
};

export const CATEGORIAS = Object.keys(NOMES_CATEGORIA) as Categoria[];

/** Tipo de custo do serviço → categoria da conta a pagar. */
export function categoriaDoCusto(tipo: "MATERIAL" | "MAO_DE_OBRA" | "TERCEIRIZADO" | "OUTRO"): Categoria {
  return tipo;
}

export type Situacao = "PAGA" | "ATRASADA" | "VENCE_HOJE" | "VENCE_AMANHA" | "VENCE_7_DIAS" | "A_VENCER";

/** Lembretes combinados: 7 dias antes e 1 dia antes; param quando a conta é paga. */
export function situacaoDaConta(conta: { vencimento: DataTexto; pagoEm: DataTexto | null }, hoje: DataTexto): Situacao {
  if (conta.pagoEm) return "PAGA";
  if (conta.vencimento < hoje) return "ATRASADA";
  if (conta.vencimento === hoje) return "VENCE_HOJE";
  if (conta.vencimento === somarDias(hoje, 1)) return "VENCE_AMANHA";
  if (conta.vencimento <= somarDias(hoje, 7)) return "VENCE_7_DIAS";
  return "A_VENCER";
}

export const NOMES_SITUACAO: Record<Situacao, string> = {
  PAGA: "Paga",
  ATRASADA: "Atrasada",
  VENCE_HOJE: "Vence hoje",
  VENCE_AMANHA: "Vence amanhã",
  VENCE_7_DIAS: "Vence em até 7 dias",
  A_VENCER: "A vencer",
};

/** Cores combinadas: verde pago, amarelo vencendo, vermelho atrasado, azul em andamento. */
export const COR_SITUACAO: Record<Situacao, "pago" | "vencendo" | "atrasado" | "andamento"> = {
  PAGA: "pago",
  ATRASADA: "atrasado",
  VENCE_HOJE: "vencendo",
  VENCE_AMANHA: "vencendo",
  VENCE_7_DIAS: "vencendo",
  A_VENCER: "andamento",
};

export function precisaLembrete(situacao: Situacao): boolean {
  return situacao === "ATRASADA" || situacao === "VENCE_HOJE" || situacao === "VENCE_AMANHA" || situacao === "VENCE_7_DIAS";
}

/**
 * Custo do serviço: contas a pagar ligadas a ele (custo real) + custos
 * aprovados que ainda não viraram conta (estimativa). Assim nada conta duas vezes.
 */
export function custoDoServico(dados: {
  contasLigadas: { valor: number; itemCustoId: string | null }[];
  custosAprovados: { id: string; valor: number }[];
}): { total: number; real: number; estimado: number } {
  const real = dados.contasLigadas.reduce((s, c) => s + c.valor, 0);
  const viraramConta = new Set(dados.contasLigadas.map((c) => c.itemCustoId).filter(Boolean));
  const estimado = dados.custosAprovados.filter((i) => !viraramConta.has(i.id)).reduce((s, i) => s + i.valor, 0);
  return { total: real + estimado, real, estimado };
}

/** Situação da cobrança depois de fechar a medição. */
export type EtapaCobranca = "ENVIAR_VALOR" | "AGUARDANDO_NOTA" | "AGUARDANDO_RECEBIMENTO" | "RECEBIDA";

export function etapaCobranca(m: {
  valorEnviadoEm: unknown;
  notaData: unknown;
  recebidoEm: unknown;
}): EtapaCobranca {
  if (m.recebidoEm) return "RECEBIDA";
  if (m.notaData) return "AGUARDANDO_RECEBIMENTO";
  if (m.valorEnviadoEm) return "AGUARDANDO_NOTA";
  return "ENVIAR_VALOR";
}

export const NOMES_ETAPA_COBRANCA: Record<EtapaCobranca, string> = {
  ENVIAR_VALOR: "Enviar valor à empresa da nota",
  AGUARDANDO_NOTA: "Esperando a nota",
  AGUARDANDO_RECEBIMENTO: "Esperando o pagamento",
  RECEBIDA: "Recebida",
};
