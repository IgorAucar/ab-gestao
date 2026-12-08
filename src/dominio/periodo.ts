// Períodos do painel financeiro, sempre no calendário de Manaus. Puro.
import { somarMeses } from "./calendario";

export type ChavePeriodo = "mes" | "trimestre" | "ano" | "tudo";

export const NOMES_PERIODO: Record<ChavePeriodo, string> = {
  mes: "Este mês",
  trimestre: "Últimos 3 meses",
  ano: "Este ano",
  tudo: "Todo o contrato",
};

export type Periodo = {
  chave: ChavePeriodo;
  nome: string;
  /** Datas "AAAA-MM-DD"; inicio incluso, fim exclusivo. null = sem limite. */
  inicio: string | null;
  fim: string | null;
  /** Meses "AAAA-MM" mostrados no gráfico mês a mês. */
  meses: string[];
};

export function lerChavePeriodo(valor: string | undefined): ChavePeriodo {
  return valor === "mes" || valor === "trimestre" || valor === "ano" || valor === "tudo" ? valor : "tudo";
}

function intervaloMeses(de: string, ate: string): string[] {
  const meses: string[] = [];
  for (let m = de; m <= ate; m = somarMeses(m, 1)) meses.push(m);
  return meses;
}

/**
 * @param mesAtual "AAAA-MM" de hoje em Manaus
 * @param primeiroMes primeiro mês com movimento no contrato (para "tudo")
 */
export function montarPeriodo(chave: ChavePeriodo, mesAtual: string, primeiroMes?: string | null): Periodo {
  const fimMes = somarMeses(mesAtual, 1);
  if (chave === "mes") {
    return { chave, nome: NOMES_PERIODO[chave], inicio: `${mesAtual}-01`, fim: `${fimMes}-01`, meses: [mesAtual] };
  }
  if (chave === "trimestre") {
    const de = somarMeses(mesAtual, -2);
    return { chave, nome: NOMES_PERIODO[chave], inicio: `${de}-01`, fim: `${fimMes}-01`, meses: intervaloMeses(de, mesAtual) };
  }
  if (chave === "ano") {
    const de = `${mesAtual.slice(0, 4)}-01`;
    return { chave, nome: NOMES_PERIODO[chave], inicio: `${de}-01`, fim: `${fimMes}-01`, meses: intervaloMeses(de, mesAtual) };
  }
  // "tudo": gráfico do primeiro movimento até hoje (no máximo 24 meses).
  let de = primeiroMes && primeiroMes < mesAtual ? primeiroMes : mesAtual;
  if (intervaloMeses(de, mesAtual).length > 24) de = somarMeses(mesAtual, -23);
  return { chave, nome: NOMES_PERIODO[chave], inicio: null, fim: null, meses: intervaloMeses(de, mesAtual) };
}

/** Data "AAAA-MM-DD" está dentro do período? */
export function noPeriodo(data: string | null, p: Pick<Periodo, "inicio" | "fim">): boolean {
  if (!data) return false;
  if (p.inicio && data < p.inicio) return false;
  if (p.fim && data >= p.fim) return false;
  return true;
}

/** Instante → "AAAA-MM-DD" em Manaus (UTC−4, sem horário de verão). */
export function dataManaus(instante: Date): string {
  return new Date(instante.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Campo só-data do banco (UTC meia-noite) → "AAAA-MM-DD". */
export function dataDoBanco(data: Date | null | undefined): string | null {
  return data ? data.toISOString().slice(0, 10) : null;
}
