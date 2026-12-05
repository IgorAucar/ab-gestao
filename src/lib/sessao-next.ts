// Ponte entre o núcleo de autenticação e o Next (cookies, redirecionamentos).
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { exigir, type Acao } from "@/dominio/permissoes";
import { DURACAO_SESSAO_DIAS, usuarioDaSessao, type UsuarioSessao } from "@/nucleo/auth";

export const COOKIE_SESSAO = "ab_sessao";

export async function gravarCookieSessao(token: string, expiraEm: Date) {
  (await cookies()).set(COOKIE_SESSAO, token, {
    httpOnly: true,
    sameSite: "lax",
    // Em produção (HTTPS) o cookie é "secure". COOKIE_SECURE=false libera testar
    // pelo IP da rede local (ex.: celular acessando o computador).
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    expires: expiraEm,
    maxAge: DURACAO_SESSAO_DIAS * 24 * 60 * 60,
  });
}

export async function lerTokenSessao(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE_SESSAO)?.value;
}

export async function apagarCookieSessao() {
  (await cookies()).delete(COOKIE_SESSAO);
}

/** Usuário logado (uma consulta por requisição, graças ao cache). */
export const obterUsuarioAtual = cache(async (): Promise<UsuarioSessao | null> => {
  return usuarioDaSessao(await lerTokenSessao());
});

export async function exigirUsuario(): Promise<UsuarioSessao> {
  const usuario = await obterUsuarioAtual();
  if (!usuario) redirect("/login");
  return usuario;
}

/** Para páginas: sem permissão volta para o início. */
export async function exigirPagina(acao: Acao): Promise<UsuarioSessao> {
  const usuario = await exigirUsuario();
  try {
    exigir(usuario, acao);
  } catch {
    redirect("/");
  }
  return usuario;
}
