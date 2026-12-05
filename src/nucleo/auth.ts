// Login, sessões e primeiro acesso. Não depende do Next: testável com o banco.
import { createHash, randomBytes } from "node:crypto";
import type { Papel } from "@/dominio/permissoes";
import { ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { conferirSenha, gerarHashSenha, validarForcaSenha } from "@/lib/senha";

export const DURACAO_SESSAO_DIAS = 30;

export type UsuarioSessao = { id: string; nome: string; email: string; papel: Papel };

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function autenticar(email: string, senha: string): Promise<UsuarioSessao | null> {
  const usuario = await prisma.usuario.findUnique({ where: { email: normalizarEmail(email) } });
  if (!usuario || !usuario.ativo) return null;
  if (!(await conferirSenha(senha, usuario.senhaHash))) return null;
  return { id: usuario.id, nome: usuario.nome, email: usuario.email, papel: usuario.papel };
}

/** Cria a sessão e devolve o token (vai só no cookie; no banco fica o hash). */
export async function criarSessao(usuarioId: string): Promise<{ token: string; expiraEm: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_DIAS * 24 * 60 * 60 * 1000);
  await prisma.sessao.create({ data: { tokenHash: hashToken(token), usuarioId, expiraEm } });
  return { token, expiraEm };
}

export async function usuarioDaSessao(token: string | undefined): Promise<UsuarioSessao | null> {
  if (!token) return null;
  const sessao = await prisma.sessao.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { usuario: true },
  });
  if (!sessao) return null;
  if (sessao.expiraEm <= new Date() || !sessao.usuario.ativo) {
    await prisma.sessao.deleteMany({ where: { id: sessao.id } });
    return null;
  }
  const { id, nome, email, papel } = sessao.usuario;
  return { id, nome, email, papel };
}

export async function encerrarSessao(token: string | undefined): Promise<void> {
  if (!token) return;
  await prisma.sessao.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function existeAlgumUsuario(): Promise<boolean> {
  return (await prisma.usuario.count()) > 0;
}

/** Só funciona com o banco vazio: cria o primeiro administrador. */
export async function criarPrimeiroAdmin(dados: { nome: string; email: string; senha: string }) {
  const erroSenha = validarForcaSenha(dados.senha);
  if (erroSenha) throw new ErroRegra(erroSenha);
  if (!dados.nome.trim() || !dados.email.includes("@")) throw new ErroRegra("Informe nome e e-mail válidos.");

  const senhaHash = await gerarHashSenha(dados.senha);
  return prisma.$transaction(async (tx) => {
    if ((await tx.usuario.count()) > 0) throw new ErroRegra("O sistema já foi configurado.");
    return tx.usuario.create({
      data: { nome: dados.nome.trim(), email: normalizarEmail(dados.email), senhaHash, papel: "ADMIN" },
    });
  });
}
