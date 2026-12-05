import { describe, expect, it } from "vitest";
import { conferirSenha, gerarHashSenha, validarForcaSenha } from "./senha";

describe("senha", () => {
  it("gera hash diferente a cada vez e confere corretamente", async () => {
    const a = await gerarHashSenha("minha-senha");
    const b = await gerarHashSenha("minha-senha");
    expect(a).not.toBe(b);
    expect(a).not.toContain("minha-senha");
    expect(await conferirSenha("minha-senha", a)).toBe(true);
    expect(await conferirSenha("outra-senha", a)).toBe(false);
  });

  it("recusa hash em formato desconhecido", async () => {
    expect(await conferirSenha("x", "texto-qualquer")).toBe(false);
  });

  it("exige tamanho mínimo", () => {
    expect(validarForcaSenha("1234567")).toMatch(/pelo menos 8/);
    expect(validarForcaSenha("12345678")).toBeNull();
  });
});
