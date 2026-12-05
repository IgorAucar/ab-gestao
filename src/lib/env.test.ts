import { describe, expect, it } from "vitest";
import { lerEnv } from "./env";

describe("lerEnv", () => {
  it("aceita uma URL do PostgreSQL", () => {
    const url = "postgresql://ab:ab@localhost:5432/ab_gestao";
    expect(lerEnv({ DATABASE_URL: url })).toEqual({ DATABASE_URL: url });
  });

  it("explica quando DATABASE_URL está faltando", () => {
    expect(() => lerEnv({})).toThrow(/DATABASE_URL não definida/);
  });

  it("recusa banco que não é PostgreSQL", () => {
    expect(() => lerEnv({ DATABASE_URL: "mysql://x" })).toThrow(/postgresql/);
  });
});
