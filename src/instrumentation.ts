// Roda uma vez quando o servidor sobe.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.AGENDADOR_INTERNO === "true") {
    const { iniciarAgendador } = await import("./lib/agendador");
    iniciarAgendador();
  }
}
