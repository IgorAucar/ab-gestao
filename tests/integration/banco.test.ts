// Testes contra um PostgreSQL de verdade (com as migrações aplicadas).
// Rodam quando DATABASE_URL está definida — no CI e na máquina de quem
// desenvolve com o banco do docker-compose ligado. Sem banco, são pulados.
import { PrismaClient, Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decimalParaCentavos } from "@/lib/dinheiro";

const temBanco = Boolean(process.env.DATABASE_URL);
const PREFIXO = "__teste_etapa0__";

describe.skipIf(!temBanco)("banco de dados (integração)", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = new PrismaClient();
    await limpar();
  });

  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  async function limpar() {
    await prisma.contrato.deleteMany({ where: { nome: { startsWith: PREFIXO } } });
    await prisma.usuario.deleteMany({ where: { email: { startsWith: PREFIXO } } });
  }

  it("grava e lê o contrato do DNIT com o limite exato", async () => {
    const criado = await prisma.contrato.create({
      data: {
        nome: `${PREFIXO}DNIT`,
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
    const dados = {
      nome: `${PREFIXO}SEMED`,
      valorLimite: new Prisma.Decimal("1000.00"),
      prazoMeses: 12,
    };
    await prisma.contrato.create({ data: dados });
    await expect(prisma.contrato.create({ data: dados })).rejects.toMatchObject({
      code: "P2002",
    });
  });

  it("cria usuário com papel padrão OPERACIONAL e e-mail único", async () => {
    const email = `${PREFIXO}bruno@ab.local`;
    const bruno = await prisma.usuario.create({ data: { nome: "Bruno", email } });
    expect(bruno.papel).toBe("OPERACIONAL");

    await expect(
      prisma.usuario.create({ data: { nome: "Outro", email } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });
});
