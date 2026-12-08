// Dias úteis em Manaus (AM). Puro e testado.
//
// Feriados considerados (conferidos em dez/2026):
// - Nacionais: 1/1, 21/4, 1/5, 7/9, 12/10, 2/11, 15/11, 20/11, 25/12 e Sexta-feira Santa.
// - Amazonas: 5/9 (Elevação do Amazonas à categoria de Província).
// - Manaus: 24/10 (aniversário da cidade), 8/12 (N. Sra. da Conceição) e Corpus Christi.
// - Carnaval (segunda e terça): ponto facultativo, mas os bancos não abrem, então
//   não serve como dia de pagamento.
//
// Todas as datas aqui são "AAAA-MM-DD" (sem fuso).

export type DataTexto = string;

function texto(ano: number, mes: number, dia: number): DataTexto {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function paraUTC(data: DataTexto): Date {
  return new Date(`${data}T00:00:00Z`);
}

export function somarDias(data: DataTexto, dias: number): DataTexto {
  const d = paraUTC(data);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sábado */
export function diaDaSemana(data: DataTexto): number {
  return paraUTC(data).getUTCDay();
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): DataTexto {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return texto(ano, mes, dia);
}

const FIXOS: [number, number, string][] = [
  [1, 1, "Confraternização Universal"],
  [4, 21, "Tiradentes"],
  [5, 1, "Dia do Trabalho"],
  [9, 5, "Elevação do Amazonas à categoria de Província"],
  [9, 7, "Independência do Brasil"],
  [10, 12, "Nossa Senhora Aparecida"],
  [10, 24, "Aniversário de Manaus"],
  [11, 2, "Finados"],
  [11, 15, "Proclamação da República"],
  [11, 20, "Dia Nacional de Zumbi e da Consciência Negra"],
  [12, 8, "Nossa Senhora da Conceição"],
  [12, 25, "Natal"],
];

const cache = new Map<number, Map<DataTexto, string>>();

/** Feriados (e dias sem banco) do ano em Manaus: data -> nome. */
export function feriadosDoAno(ano: number): Map<DataTexto, string> {
  const pronto = cache.get(ano);
  if (pronto) return pronto;
  const mapa = new Map<DataTexto, string>();
  for (const [mes, dia, nome] of FIXOS) mapa.set(texto(ano, mes, dia), nome);
  const p = pascoa(ano);
  mapa.set(somarDias(p, -48), "Carnaval (segunda)");
  mapa.set(somarDias(p, -47), "Carnaval (terça)");
  mapa.set(somarDias(p, -2), "Sexta-feira Santa");
  mapa.set(somarDias(p, 60), "Corpus Christi");
  cache.set(ano, mapa);
  return mapa;
}

export function ehFeriado(data: DataTexto): string | null {
  return feriadosDoAno(Number(data.slice(0, 4))).get(data) ?? null;
}

/** Dia útil bancário: segunda a sexta, fora de feriado. */
export function ehDiaUtil(data: DataTexto): boolean {
  const semana = diaDaSemana(data);
  return semana !== 0 && semana !== 6 && !ehFeriado(data);
}

export function proximoDiaUtil(data: DataTexto): DataTexto {
  let d = data;
  while (!ehDiaUtil(d)) d = somarDias(d, 1);
  return d;
}

export function diaUtilAnterior(data: DataTexto): DataTexto {
  let d = data;
  while (!ehDiaUtil(d)) d = somarDias(d, -1);
  return d;
}

/**
 * 5º dia útil do mês, pela regra da CLT: sábado conta como dia útil; domingo e
 * feriado não. Se o 5º dia cair num sábado, o pagamento vai para o dia útil
 * bancário anterior (sexta), para nunca passar do prazo e cair em dia de banco.
 */
export function quintoDiaUtil(ano: number, mes: number): DataTexto {
  let d = texto(ano, mes, 1);
  let conta = 0;
  for (;;) {
    if (diaDaSemana(d) !== 0 && !ehFeriado(d)) {
      conta += 1;
      if (conta === 5) break;
    }
    d = somarDias(d, 1);
  }
  return diaUtilAnterior(d);
}

/** Dia 20; se for fim de semana ou feriado, passa para o próximo dia útil. */
export function dia20(ano: number, mes: number): DataTexto {
  return proximoDiaUtil(texto(ano, mes, 20));
}

export type RegraVencimento = "QUINTO_DIA_UTIL" | "DIA_20";

export const NOMES_REGRA: Record<RegraVencimento, string> = {
  QUINTO_DIA_UTIL: "5º dia útil",
  DIA_20: "dia 20",
};

/** Data de pagamento de uma competência "AAAA-MM" pela regra. */
export function vencimentoDaRegra(regra: RegraVencimento, competencia: string): DataTexto {
  const [ano, mes] = competencia.split("-").map(Number);
  return regra === "QUINTO_DIA_UTIL" ? quintoDiaUtil(ano, mes) : dia20(ano, mes);
}

/** "2026-12" + 1 = "2027-01" */
export function somarMeses(competencia: string, meses: number): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const total = ano * 12 + (mes - 1) + meses;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}
