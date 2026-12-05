import { describe, expect, it } from "vitest";
import { formatarData, hojeManaus, mesAtualManaus } from "./datas";

describe("datas", () => {
  it("campo só-data não volta um dia por causa do fuso", () => {
    expect(formatarData(new Date("2026-12-01T00:00:00Z"), true)).toBe("01/12/2026");
  });

  it("hoje e mês atual no formato dos campos", () => {
    expect(hojeManaus()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mesAtualManaus()).toMatch(/^\d{4}-\d{2}$/);
  });
});
