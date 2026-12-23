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

/** "hoje às 08:48", "ontem às 17:10" ou "20/12/2026 às 09:00". */
export function quandoFoi(data: Date, agora = new Date()): string {
  const dia = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: FUSO });
  const hora = data.toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });
  // Manaus não tem horário de verão: um dia são sempre 24 horas.
  const ontem = new Date(agora.getTime() - 24 * 60 * 60 * 1000);
  const nome = dia(data) === dia(agora) ? "hoje" : dia(data) === dia(ontem) ? "ontem" : formatarData(data);
  return `${nome} às ${hora}`;
}
