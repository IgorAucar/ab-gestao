import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { autenticar } from "@/nucleo/auth";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("limite de tentativas de login", () => {
  beforeAll(limparTudo);
  afterAll(async () => { await prisma.$disconnect(); });

  it("após cinco falhas, bloqueia a mesma conta mesmo mudando maiúsculas e espaços", async () => {
    const conta = await criarUsuarioTeste("ADMIN");
    const outra = await criarUsuarioTeste("RH");
    for (let i = 0; i < 5; i++) {
      expect(await autenticar(conta.email, "incorreta")).toBeNull();
    }
    expect(await autenticar(outra.email, "senha-de-teste")).toMatchObject({ id: outra.id });
    expect(await autenticar(` ${conta.email.toUpperCase()} `, "senha-de-teste")).toBeNull();
  });
});
