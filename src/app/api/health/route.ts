import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Verificação de saúde: confirma que a aplicação está no ar e alcança o banco.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", banco: "ok" });
  } catch {
    return NextResponse.json({ status: "erro", banco: "indisponível" }, { status: 503 });
  }
}
