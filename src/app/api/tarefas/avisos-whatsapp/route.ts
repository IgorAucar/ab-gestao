import { timingSafeEqual } from "node:crypto";
import { executarAvisosWhatsapp } from "@/nucleo/avisos-whatsapp";

export const dynamic = "force-dynamic";

// Rotina dos avisos no WhatsApp, para um agendador externo chamar algumas vezes
// por dia (ex.: cron da hospedagem). Protegida pela chave TAREFAS_CHAVE:
//   Authorization: Bearer <TAREFAS_CHAVE>
function autorizado(req: Request): boolean {
  const chave = process.env.TAREFAS_CHAVE?.trim();
  if (!chave) return false;
  const enviada = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(enviada);
  const b = Buffer.from(chave);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function rodar(req: Request) {
  if (!autorizado(req)) return Response.json({ erro: "não autorizado" }, { status: 401 });
  const resumo = await executarAvisosWhatsapp();
  return Response.json(resumo);
}

export const GET = rodar;
export const POST = rodar;
