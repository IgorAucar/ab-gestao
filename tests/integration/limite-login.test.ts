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

  it("erros de outro lugar não bloqueiam o dono da conta", async () => {
    const conta = await criarUsuarioTeste("ADMIN");
    for (let i = 0; i < 8; i++) expect(await autenticar(conta.email, "incorreta", "198.51.100.1")).toBeNull();
    expect(await autenticar(conta.email, "senha-de-teste", "198.51.100.1")).toBeNull(); // quem errou espera
    expect(await autenticar(conta.email, "senha-de-teste", "198.51.100.2")).toMatchObject({ id: conta.id });
    // Entrar de um lugar não libera quem está tentando adivinhar de outro.
    expect(await autenticar(conta.email, "senha-de-teste", "198.51.100.1")).toBeNull();
  });

  it("tentativas espalhadas por muitos lugares também têm limite", async () => {
    const conta = await criarUsuarioTeste("ADMIN");
    for (let i = 0; i < 50; i++) await autenticar(conta.email, "incorreta", `203.0.113.${i}`);
    expect(await autenticar(conta.email, "senha-de-teste", "203.0.113.200")).toBeNull();
  });

  it("endereços da mesma rede IPv6 contam como um lugar só", async () => {
    const conta = await criarUsuarioTeste("ADMIN");
    for (let i = 1; i <= 5; i++) await autenticar(conta.email, "incorreta", `2001:db8:1:2::${i}`);
    expect(await autenticar(conta.email, "senha-de-teste", "2001:db8:1:2:aaaa::9")).toBeNull();
    expect(await autenticar(conta.email, "senha-de-teste", "2001:db8:1:3::1")).toMatchObject({ id: conta.id });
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
