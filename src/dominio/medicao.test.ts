import { describe, expect, it } from "vitest";
import { calcularSaldo, nomeReferencia, somarMedicao, validarFechamento, validarReferencia } from "./medicao";

const DNIT = 90000000; // R$ 900.000,00

describe("saldo do contrato", () => {
  it("exemplo da proposta: 900 mil − medição de 80 mil = 820 mil", () => {
    expect(calcularSaldo(DNIT, [])).toBe(DNIT);
    expect(calcularSaldo(DNIT, [8000000])).toBe(82000000);
  });
});

describe("fechamento da medição", () => {
  const autorizado = (numero: number, valorFinal: number | null) => ({ numero, status: "AUTORIZADO", valorFinal });

  it("soma os serviços e devolve o total", () => {
    expect(validarFechamento({ saldo: DNIT, servicos: [autorizado(1, 5000000), autorizado(2, 3000000)] })).toBe(8000000);
  });

  it("não deixa cobrar acima do limite", () => {
    expect(() => validarFechamento({ saldo: 1000, servicos: [autorizado(1, 1001)] })).toThrow(/acima do limite/);
    expect(validarFechamento({ saldo: 1000, servicos: [autorizado(1, 1000)] })).toBe(1000);
  });

  it("recusa medição vazia, serviço não autorizado ou sem valor final", () => {
    expect(() => validarFechamento({ saldo: DNIT, servicos: [] })).toThrow(/nenhum serviço/);
    expect(() =>
      validarFechamento({ saldo: DNIT, servicos: [{ numero: 3, status: "MEDIDO", valorFinal: 10 }] }),
    ).toThrow(/nº 3 não está autorizado/);
    expect(() => validarFechamento({ saldo: DNIT, servicos: [autorizado(4, null)] })).toThrow(/sem valor final/);
  });

  it("somarMedicao ignora valores vazios", () => {
    expect(somarMedicao([autorizado(1, 100), autorizado(2, null)])).toBe(100);
  });
});

describe("mês de referência", () => {
  it("aceita AAAA-MM e recusa o resto", () => {
    expect(validarReferencia(" 2026-12 ")).toBe("2026-12");
    expect(() => validarReferencia("2026-13")).toThrow();
    expect(() => validarReferencia("12/2026")).toThrow();
  });

  it("mostra o mês por extenso", () => {
    expect(nomeReferencia("2026-12")).toBe("dezembro/2026");
  });
});
