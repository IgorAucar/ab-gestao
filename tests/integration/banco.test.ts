// Testes contra um PostgreSQL de verdade (com as migrações aplicadas).
// Rodam quando TEST_DATABASE_URL está definida; sem ela, são pulados.
import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decimalParaCentavos } from "@/lib/dinheiro";
import { prisma } from "@/lib/prisma";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("banco de dados (integração)", () => {
  beforeAll(limparTudo);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("grava e lê o contrato do DNIT com o limite exato", async () => {
    const criado = await prisma.contrato.create({
      data: {
        nome: "DNIT",
        orgao: "DNIT",
        valorLimite: new Prisma.Decimal("900000.00"),
        prazoMeses: 20,
        dataInicio: new Date("2026-12-01"),
      },
    });

    const lido = await prisma.contrato.findUniqueOrThrow({ where: { id: criado.id } });
    expect(decimalParaCentavos(lido.valorLimite)).toBe(90000000);
    expect(lido.prazoMeses).toBe(20);
    expect(lido.ativo).toBe(true);
  });

  it("não deixa cadastrar dois contratos com o mesmo nome", async () => {
    const dados = { nome: "SEMED", valorLimite: new Prisma.Decimal("1000.00"), prazoMeses: 12 };
    await prisma.contrato.create({ data: dados });
    await expect(prisma.contrato.create({ data: dados })).rejects.toMatchObject({ code: "P2002" });
  });

  it("cria usuário com papel padrão OPERACIONAL e e-mail único", async () => {
    const bruno = await prisma.usuario.create({
      data: { nome: "Bruno", email: "bruno@teste.local", senhaHash: "x" },
    });
    expect(bruno.papel).toBe("OPERACIONAL");
    await expect(
      prisma.usuario.create({ data: { nome: "Outro", email: "bruno@teste.local", senhaHash: "x" } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("apoio cria usuários com o papel pedido", async () => {
    const carol = await criarUsuarioTeste("ORCAMENTO", "carol");
    expect(carol.papel).toBe("ORCAMENTO");
  });
});
