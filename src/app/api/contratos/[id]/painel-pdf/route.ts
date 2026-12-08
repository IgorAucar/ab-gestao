import { ErroRegra } from "@/lib/erros";
import { gerarPdfPainel } from "@/lib/pdf-painel";
import { obterUsuarioAtual } from "@/lib/sessao-next";
import { obterPainelFinanceiro } from "@/nucleo/painel-financeiro";

export const dynamic = "force-dynamic";

// "Exportar PDF" do painel financeiro (só o ADMIN).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return new Response("Faça login.", { status: 401 });

  const { id } = await params;
  const periodo = new URL(req.url).searchParams.get("periodo") ?? undefined;
  try {
    const painel = await obterPainelFinanceiro(usuario, id, periodo);
    const pdf = await gerarPdfPainel(painel);
    const nome = `painel-${painel.contrato.nome}-${painel.periodo.chave}-${new Date().toISOString().slice(0, 10)}.pdf`
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "-");
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nome}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (erro) {
    if (erro instanceof ErroRegra) return new Response(erro.message, { status: 404 });
    throw erro;
  }
}
