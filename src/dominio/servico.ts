// Regras do caminho de um serviço. Puro: sem banco, fácil de testar.
import { ErroRegra } from "@/lib/erros";

export type StatusServico = "REGISTRADO" | "ORCADO" | "APROVADO" | "AUTORIZADO" | "MEDIDO" | "CANCELADO";

export const NOMES_STATUS: Record<StatusServico, string> = {
  REGISTRADO: "Aguardando orçamento",
  ORCADO: "Aguardando aprovação",
  APROVADO: "Aguardando autorização da fiscal",
  AUTORIZADO: "Autorizado (pronto para medição)",
  MEDIDO: "Cobrado na medição",
  CANCELADO: "Cancelado",
};

/** Cor de leitura rápida combinada com o cliente. */
export const COR_STATUS: Record<StatusServico, "andamento" | "vencendo" | "pago" | "neutro"> = {
  REGISTRADO: "vencendo",
  ORCADO: "vencendo",
  APROVADO: "andamento",
  AUTORIZADO: "andamento",
  MEDIDO: "pago",
  CANCELADO: "neutro",
};

export type AcaoServico =
  | "editar"
  | "orcar"
  | "aprovar"
  | "definirValorFinal"
  | "autorizar"
  | "cancelar"
  | "custos"
  | "incluirEmMedicao";

const PERMITIDO: Record<AcaoServico, readonly StatusServico[]> = {
  editar: ["REGISTRADO", "ORCADO"],
  orcar: ["REGISTRADO", "ORCADO"],
  aprovar: ["ORCADO"],
  definirValorFinal: ["APROVADO", "AUTORIZADO"],
  autorizar: ["APROVADO"],
  cancelar: ["REGISTRADO", "ORCADO", "APROVADO", "AUTORIZADO"],
  custos: ["REGISTRADO", "ORCADO", "APROVADO", "AUTORIZADO", "MEDIDO"],
  incluirEmMedicao: ["AUTORIZADO"],
};

const MOTIVO: Record<AcaoServico, string> = {
  editar: "Os dados do serviço só podem ser editados antes da aprovação.",
  orcar: "O orçamento só pode ser informado antes da aprovação.",
  aprovar: "Só é possível aprovar um serviço que já tem orçamento.",
  definirValorFinal: "O valor final só pode ser ajustado depois da aprovação e antes da medição fechar.",
  autorizar: "A autorização da fiscal só pode ser registrada depois da aprovação.",
  cancelar: "Este serviço não pode mais ser cancelado.",
  custos: "Não é possível alterar custos de um serviço cancelado.",
  incluirEmMedicao: "Só serviços autorizados pela fiscal entram na medição.",
};

export function podeNoStatus(status: StatusServico, acao: AcaoServico): boolean {
  return PERMITIDO[acao].includes(status);
}

export function exigirStatus(status: StatusServico, acao: AcaoServico): void {
  if (!podeNoStatus(status, acao)) throw new ErroRegra(MOTIVO[acao]);
}

export function exigirValorPositivo(centavos: number, oQue: string): void {
  if (!Number.isInteger(centavos) || centavos <= 0) {
    throw new ErroRegra(`${oQue} precisa ser maior que zero.`);
  }
}

export type CustoResumo = { valorCentavos: number; aprovado: boolean; ativo: boolean };

/** Custos que contam: aprovados e não substituídos. */
export function resumirCustos(itens: CustoResumo[]) {
  let aprovados = 0;
  let pendentes = 0;
  let qtdPendentes = 0;
  for (const item of itens) {
    if (!item.ativo) continue;
    if (item.aprovado) aprovados += item.valorCentavos;
    else {
      pendentes += item.valorCentavos;
      qtdPendentes += 1;
    }
  }
  return { aprovados, pendentes, qtdPendentes };
}

/** Lucro = valor final − custos aprovados. Null enquanto não há valor final. */
export function calcularLucro(valorFinal: number | null, custosAprovados: number): number | null {
  return valorFinal == null ? null : valorFinal - custosAprovados;
}
