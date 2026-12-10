// Agendador interno: para hospedagem com servidor Node sempre ligado.
// Liga com AGENDADOR_INTERNO=true. Roda a rotina de hora em hora, das 8h às 20h
// de Manaus; como a rotina nunca repete aviso, rodar várias vezes é seguro.
import { executarAvisosWhatsapp } from "@/nucleo/avisos-whatsapp";

const UMA_HORA = 60 * 60 * 1000;

function horaManaus(): number {
  return Number(new Date().toLocaleString("en-US", { timeZone: "America/Manaus", hour: "numeric", hour12: false })) % 24;
}

let ligado = false;

export function iniciarAgendador() {
  if (ligado) return;
  ligado = true;
  const rodada = async () => {
    const hora = horaManaus();
    if (hora < 8 || hora > 20) return;
    try {
      const r = await executarAvisosWhatsapp();
      if (r.enviados || r.simulados || r.erros) console.log("[avisos WhatsApp]", r);
    } catch (erro) {
      console.error("[avisos WhatsApp] falhou", erro);
    }
  };
  setTimeout(rodada, 30_000); // primeira rodada logo depois de ligar
  setInterval(rodada, UMA_HORA).unref();
  console.log("[avisos WhatsApp] agendador interno ligado");
}
