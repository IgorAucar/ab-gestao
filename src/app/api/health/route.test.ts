import { beforeEach, describe, expect, it, vi } from "vitest";

const { queryRaw } = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    queryRaw.mockReset();
  });

  it("responde ok quando o banco responde", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    const resposta = await GET();
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ status: "ok", banco: "ok" });
  });

  it("responde 503 quando o banco está fora", async () => {
    queryRaw.mockRejectedValue(new Error("conexão recusada"));
    const resposta = await GET();
    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toMatchObject({ status: "erro" });
  });
});
