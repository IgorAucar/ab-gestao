// Recria o banco de TESTE (TEST_DATABASE_URL) do zero, com todas as migrações.
// Uso: npm run db:teste
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

function lerDotEnv() {
  if (!existsSync(".env")) return {};
  const vars = {};
  for (const linha of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?([^"]*)"?\s*$/);
    if (m) vars[m[1]] = m[2];
  }
  return vars;
}

const url = process.env.TEST_DATABASE_URL ?? lerDotEnv().TEST_DATABASE_URL;
if (!url) {
  console.error("Defina TEST_DATABASE_URL no .env (veja .env.example).");
  process.exit(1);
}
if (url === (process.env.DATABASE_URL ?? lerDotEnv().DATABASE_URL)) {
  console.error("TEST_DATABASE_URL não pode ser o mesmo banco de DATABASE_URL: os testes apagam tudo.");
  process.exit(1);
}

const r = spawnSync("npx", ["prisma", "migrate", "reset", "--force", "--skip-seed"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  env: { ...process.env, DATABASE_URL: url },
});
process.exit(r.status ?? 1);
