import path from "node:path";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Os testes de integração usam um banco SEPARADO (TEST_DATABASE_URL), porque
// apagam tudo antes de rodar. Nunca aponte para o banco com dados reais.
const env = { ...loadEnv("test", process.cwd(), ""), ...process.env };

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    // Testes de integração usam o mesmo banco: rodar arquivos em sequência.
    fileParallelism: false,
    env: {
      DATABASE_URL: env.TEST_DATABASE_URL ?? "",
      TEST_DATABASE_URL: env.TEST_DATABASE_URL ?? "",
    },
  },
});
