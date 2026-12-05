import { describe, expect, it } from "vitest";
import { decimalParaCentavos, formatarCentavos, paraCentavos } from "./dinheiro";

describe("formatarCentavos", () => {
  it("formata em reais no padrão brasileiro", () => {
    expect(formatarCentavos(123456)).toBe("R$ 1.234,56");
    expect(formatarCentavos(90000000)).toBe("R$ 900.000,00");
    expect(formatarCentavos(5)).toBe("R$ 0,05");
  });

  it("recusa valores que não são centavos inteiros", () => {
    expect(() => formatarCentavos(10.5)).toThrow();
  });
});

describe("paraCentavos", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["R$ 900.000,00", 90000000],
    ["1234", 123400],
    ["0,5", 50],
    ["-10,00", -1000],
  ])("%s -> %i", (texto, esperado) => {
    expect(paraCentavos(texto)).toBe(esperado);
  });

  it.each(["", "abc", "1,234", "12,345", "1.23,00"])("recusa %j", (texto) => {
    expect(() => paraCentavos(texto)).toThrow();
  });
});

describe("decimalParaCentavos", () => {
  it("converte o Decimal do banco sem erro de arredondamento", () => {
    expect(decimalParaCentavos("900000.00")).toBe(90000000);
    expect(decimalParaCentavos("0.1")).toBe(10);
    expect(decimalParaCentavos("19.99")).toBe(1999);
    expect(decimalParaCentavos({ toString: () => "80000" })).toBe(8000000);
  });

  it("recusa mais de duas casas decimais significativas", () => {
    expect(() => decimalParaCentavos("1.005")).toThrow();
  });
});

describe("centavosParaDecimalTexto", () => {
  it("gera o texto que o banco entende", async () => {
    const { centavosParaDecimalTexto } = await import("./dinheiro");
    expect(centavosParaDecimalTexto(123456)).toBe("1234.56");
    expect(centavosParaDecimalTexto(5)).toBe("0.05");
    expect(centavosParaDecimalTexto(-1000)).toBe("-10.00");
    expect(centavosParaDecimalTexto(90000000)).toBe("900000.00");
    expect(() => centavosParaDecimalTexto(1.5)).toThrow();
  });
});
