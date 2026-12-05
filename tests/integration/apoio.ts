// Apoio aos testes de integração (banco de teste em TEST_DATABASE_URL).
import { prisma } from "@/lib/prisma";
import { gerarHashSenha } from "@/lib/senha";
import type { Papel } from "@/dominio/permissoes";

export const temBanco = Boolean(process.env.TEST_DATABASE_URL);

/** Apaga todos os dados do banco de TESTE, respeitando as chaves estrangeiras. */
export async function limparTudo() {
  if (!temBanco) throw new Error("limparTudo só roda com TEST_DATABASE_URL");
  const tabelas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tabelas.length === 0) return;
  const lista = tabelas.map((t) => `"public"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
}

let hashPadrao: string | undefined;

export async function criarUsuarioTeste(papel: Papel, nome = papel.toLowerCase()) {
  hashPadrao ??= await gerarHashSenha("senha-de-teste");
  return prisma.usuario.create({
    data: { nome, email: `${nome}-${Math.random().toString(36).slice(2, 8)}@teste.local`, papel, senhaHash: hashPadrao },
  });
}
