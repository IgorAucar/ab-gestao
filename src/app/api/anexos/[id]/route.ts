import { ErroRegra } from "@/lib/erros";
import { obterUsuarioAtual } from "@/lib/sessao-next";
import { obterArquivoDoAnexo } from "@/nucleo/anexos";

export const dynamic = "force-dynamic";

// Download/visualização de anexo: só para quem está logado e pode ver serviços.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const usuario = await obterUsuarioAtual();
  if (!usuario) return new Response("Faça login.", { status: 401 });

  const { id } = await params;
  try {
    const arquivo = await obterArquivoDoAnexo(usuario, id);
    const exibir = arquivo.mime.startsWith("image/") || arquivo.mime === "application/pdf";
    return new Response(new Uint8Array(arquivo.conteudo), {
      headers: {
        "Content-Type": arquivo.mime,
        "Content-Disposition": `${exibir ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(arquivo.nome)}`,
        "Cache-Control": "private, max-age=0, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (erro) {
    if (erro instanceof ErroRegra) return new Response(erro.message, { status: 404 });
    throw erro;
  }
}
