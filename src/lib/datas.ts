// Datas sempre no fuso de Manaus. Campos só-data (DATE) vêm em UTC meia-noite.
const FUSO = "America/Manaus";

export function formatarDataHora(data: Date): string {
  return data.toLocaleString("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" });
}

export function formatarData(data: Date, soData = false): string {
  return data.toLocaleDateString("pt-BR", { timeZone: soData ? "UTC" : FUSO });
}

/** AAAA-MM-DD de hoje em Manaus (valor padrão de campos de data). */
export function hojeManaus(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: FUSO });
}

/** AAAA-MM do mês atual em Manaus. */
export function mesAtualManaus(): string {
  return hojeManaus().slice(0, 7);
}
