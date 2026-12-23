import { describe, expect, it } from "vitest";
import { formatarData, hojeManaus, mesAtualManaus, quandoFoi } from "./datas";

describe("datas", () => {
  it("campo só-data não volta um dia por causa do fuso", () => {
    expect(formatarData(new Date("2026-12-01T00:00:00Z"), true)).toBe("01/12/2026");
  });

  it("hoje e mês atual no formato dos campos", () => {
    expect(hojeManaus()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(mesAtualManaus()).toMatch(/^\d{4}-\d{2}$/);
  });
});

describe("quandoFoi", () => {
  // 23/12 às 21h em Manaus já é dia 24 em Londres: vale o dia de Manaus.
  const agora = new Date("2026-12-24T01:00:00Z");
  it.each([
    ["2026-12-23T12:48:00Z", "hoje às 08:48"],
    ["2026-12-23T03:59:00Z", "ontem às 23:59"],
    ["2026-12-20T13:00:00Z", "20/12/2026 às 09:00"],
  ])("%s", (data, texto) => expect(quandoFoi(new Date(data), agora)).toBe(texto));
});
