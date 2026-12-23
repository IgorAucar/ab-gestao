// Login, sessões e primeiro acesso. Não depende do Next: testável com o banco.
import { createHash, randomBytes } from "node:crypto";
import { isIPv6 } from "node:net";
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

// Reserva antes de conferir a senha para que pedidos simultâneos respeitem o limite.
// Ao atingir o limite, conta 15 minutos completos sem prolongar a cada recusa.
async function reservarTentativa(chave: string, limite: number) {
  const alteradas = await prisma.$executeRaw`
    INSERT INTO limites_login (chave, falhas, "expiraEm")
    VALUES (${chave}, 1, (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '15 minutes')
    ON CONFLICT (chave) DO UPDATE SET
      falhas = limites_login.falhas + 1,
      "expiraEm" = CASE WHEN limites_login.falhas + 1 = ${limite}
        THEN EXCLUDED."expiraEm" ELSE limites_login."expiraEm" END
    WHERE limites_login.falhas < ${limite}`;
  if (!alteradas) console.warn("Login recusado pelo limite de tentativas por", chave.startsWith("ip:") ? "origem" : "conta");
  return alteradas > 0;
}

// Uma conexão IPv6 recebe uma rede inteira (/64): trocar o final não é outro lugar.
function lugarDe(origem: string): string {
  const ip = origem.split("%")[0];
  if (!isIPv6(ip) || ip.includes(".")) return origem;
  const [inicio, fim] = ip.split("::");
  const partes = inicio ? inicio.split(":") : [];
  if (fim !== undefined) {
    const depois = fim ? fim.split(":") : [];
    while (partes.length + depois.length < 8) partes.push("0");
    partes.push(...depois);
  }
  return partes.slice(0, 4).map((p) => parseInt(p, 16).toString(16)).join(":");
}

async function devolverTentativa(chave: string) {
  await prisma.limiteLogin.updateMany({ where: { chave, falhas: { gt: 0 } }, data: { falhas: { decrement: 1 } } });
}

/**
 * Três limites em 15 minutos: 5 erros na conta a partir do mesmo lugar, 30 do
 * mesmo lugar em qualquer conta e 50 na conta somando todos os lugares. O último
 * é alto de propósito: errar a senha de alguém não pode trancar o dono para fora.
 */
export async function autenticar(email: string, senha: string, origem?: string): Promise<UsuarioSessao | null> {
  await prisma.$executeRaw`DELETE FROM limites_login WHERE "expiraEm" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`;
  const ip = origem ? "ip:" + hashToken(lugarDe(origem)) : null;
  if (ip && !(await reservarTentativa(ip, 30))) return null;
  const usuario = await prisma.usuario.findUnique({ where: { email: normalizarEmail(email) } });
  if (!usuario || !usuario.ativo) return null;
  const conta = "conta:" + usuario.id;
  const chave = `${conta}:${ip ?? "sem-origem"}`;
  if (!(await reservarTentativa(chave, 5))) return null;
  if (!(await reservarTentativa(conta, 50))) return null;
  if (!(await conferirSenha(senha, usuario.senhaHash))) return null;
  await prisma.limiteLogin.deleteMany({ where: { chave } });
  await devolverTentativa(conta);
  if (ip) await devolverTentativa(ip);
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
