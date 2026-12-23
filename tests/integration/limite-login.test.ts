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
    await prisma.limiteLogin.updateMany({ data: { expiraEm: new Date(0) } });
    expect(await autenticar(conta.email, "senha-de-teste")).toMatchObject({ id: conta.id });
  });

  it("limita a origem mesmo trocando de e-mail e preserva outra origem", async () => {
    const conta = await criarUsuarioTeste("ADMIN");
    for (let i = 0; i < 30; i++) {
      expect(await autenticar(`ausente${i}@teste.local`, "incorreta", "192.0.2.1")).toBeNull();
    }
    expect(await autenticar(conta.email, "senha-de-teste", "192.0.2.1")).toBeNull();
    expect(await autenticar(conta.email, "senha-de-teste", "192.0.2.2")).toMatchObject({ id: conta.id });
  });

  it("zera as falhas da conta ao entrar corretamente", async () => {
    const conta = await criarUsuarioTeste("RH");
    for (let i = 0; i < 2; i++) {
      await Promise.all(Array.from({ length: 4 }, () => autenticar(conta.email, "incorreta")));
      expect(await autenticar(conta.email, "senha-de-teste")).toMatchObject({ id: conta.id });
    }
  });
});
