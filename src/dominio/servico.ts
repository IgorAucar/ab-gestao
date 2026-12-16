// Regras do caminho de um serviço. Puro: sem banco, fácil de testar.
import { ErroRegra } from "@/lib/erros";
import { nomeReferencia } from "./medicao";
import type { Papel } from "./permissoes";

export type StatusServico = "REGISTRADO" | "ORCADO" | "APROVADO" | "AUTORIZADO" | "MEDIDO" | "CANCELADO";

export const NOMES_STATUS: Record<StatusServico, string> = {
  REGISTRADO: "Falta orçamento",
  ORCADO: "Falta aprovação",
  APROVADO: "Falta autorização",
  AUTORIZADO: "Autorizado",
  MEDIDO: "Cobrado",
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

/**
 * O que falta acontecer com o serviço, na voz de quem está lendo. `suaVez` só é
 * verdadeiro para quem costuma fazer aquele passo: Carol orça, Neto aprova e
 * mede, Bruno registra a autorização.
 */
export function proximoPasso(
  s: {
    status: StatusServico;
    custosPendentes: number;
    medicao: { referencia: string; status: "ABERTA" | "FECHADA" } | null;
  },
  papel: Papel,
): { texto: string; suaVez: boolean } {
  const ehAdmin = papel === "ADMIN";
  const custos = `${s.custosPendentes} ${s.custosPendentes === 1 ? "custo" : "custos"}`;
  const outro = (texto: string) => ({ texto, suaVez: false });
  const seu = (texto: string) => ({ texto, suaVez: true });
  if (s.status === "CANCELADO") return outro("");
  if (s.status === "ORCADO") {
    if (!ehAdmin) return outro("Com o administrador");
    return seu(s.custosPendentes > 0 ? `Aprove o serviço e ${custos}` : "Aprove e defina o valor final");
  }
  // Custo que entrou ou mudou fora da aprovação do serviço: só o ADMIN resolve.
  if (ehAdmin && s.custosPendentes > 0) return seu(`Aprove ${custos}`);
  switch (s.status) {
    case "REGISTRADO":
      return papel === "ORCAMENTO" ? seu("Faça o orçamento") : outro("Com a equipe de orçamento");
    case "APROVADO":
      return papel === "OPERACIONAL" ? seu("Registre quando a fiscal autorizar") : outro("Com a fiscal do contrato");
    case "AUTORIZADO":
      if (s.medicao) return outro(`Na medição de ${nomeReferencia(s.medicao.referencia)}`);
      return ehAdmin ? seu("Inclua na medição do mês") : outro("Pronto para ser cobrado");
    case "MEDIDO":
      return outro(s.medicao ? `Na medição de ${nomeReferencia(s.medicao.referencia)}` : "");
  }
}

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
