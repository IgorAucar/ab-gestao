// Validação das variáveis de ambiente obrigatórias.
// Falha cedo e com mensagem clara em vez de um erro obscuro do banco.

export type Env = {
  DATABASE_URL: string;
};

export function lerEnv(fonte: Record<string, string | undefined> = process.env): Env {
  const url = fonte.DATABASE_URL?.trim();

  if (!url) {
    throw new Error("DATABASE_URL não definida. Copie .env.example para .env.");
  }
  if (!/^postgres(ql)?:\/\//.test(url)) {
    throw new Error("DATABASE_URL precisa começar com postgresql://");
  }

  return { DATABASE_URL: url };
}
