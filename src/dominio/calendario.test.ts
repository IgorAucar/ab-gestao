import { describe, expect, it } from "vitest";
import {
  dia20,
  ehDiaUtil,
  ehFeriado,
  pascoa,
  proximoDiaUtil,
  quintoDiaUtil,
  somarMeses,
  vencimentoDaRegra,
} from "./calendario";

describe("feriados de Manaus", () => {
  it("calcula a Páscoa e os feriados móveis", () => {
    expect(pascoa(2026)).toBe("2026-04-05");
    expect(pascoa(2027)).toBe("2027-03-28");
    expect(ehFeriado("2027-02-08")).toMatch(/Carnaval/);
    expect(ehFeriado("2027-02-09")).toMatch(/Carnaval/);
    expect(ehFeriado("2027-03-26")).toBe("Sexta-feira Santa");
    expect(ehFeriado("2027-05-27")).toBe("Corpus Christi");
  });

  it("inclui os feriados do Amazonas e de Manaus", () => {
    expect(ehFeriado("2027-09-05")).toMatch(/Amazonas/);
    expect(ehFeriado("2027-10-24")).toBe("Aniversário de Manaus");
    expect(ehFeriado("2026-12-08")).toBe("Nossa Senhora da Conceição");
    expect(ehFeriado("2026-11-20")).toMatch(/Consciência Negra/);
    expect(ehFeriado("2026-12-09")).toBeNull();
  });

  it("dia útil é de segunda a sexta, fora de feriado", () => {
    expect(ehDiaUtil("2026-12-09")).toBe(true); // quarta
    expect(ehDiaUtil("2026-12-08")).toBe(false); // feriado
    expect(ehDiaUtil("2026-12-12")).toBe(false); // sábado
    expect(proximoDiaUtil("2026-12-24")).toBe("2026-12-24");
    expect(proximoDiaUtil("2026-12-25")).toBe("2026-12-28");
  });
});

describe("5º dia útil (CLT: sábado conta)", () => {
  it("janeiro/2027: 1º é feriado, sábado conta → quinta 7", () => {
    expect(quintoDiaUtil(2027, 1)).toBe("2027-01-07");
  });

  it("fevereiro/2027 → sexta 5", () => {
    expect(quintoDiaUtil(2027, 2)).toBe("2027-02-05");
  });

  it("se o 5º cair no sábado, paga na sexta anterior (dezembro/2026 → 4)", () => {
    expect(quintoDiaUtil(2026, 12)).toBe("2026-12-04");
  });

  it("pula feriado no meio da contagem (maio/2027: 1º é feriado)", () => {
    // 1 sáb(feriado) 3 seg(1) 4(2) 5(3) 6(4) 7 sex(5)
    expect(quintoDiaUtil(2027, 5)).toBe("2027-05-07");
  });
});

describe("dia 20", () => {
  it("em dia útil fica no 20", () => {
    expect(dia20(2027, 1)).toBe("2027-01-20");
  });

  it("no fim de semana passa para segunda", () => {
    expect(dia20(2027, 2)).toBe("2027-02-22"); // sábado
    expect(dia20(2026, 12)).toBe("2026-12-21"); // domingo
  });

  it("feriado no sábado (20/11/2027) também vai para segunda", () => {
    expect(dia20(2027, 11)).toBe("2027-11-22");
  });
});

describe("competências", () => {
  it("soma meses virando o ano", () => {
    expect(somarMeses("2026-12", 1)).toBe("2027-01");
    expect(somarMeses("2027-01", -1)).toBe("2026-12");
    expect(somarMeses("2026-05", 14)).toBe("2027-07");
  });

  it("vencimento pela regra", () => {
    expect(vencimentoDaRegra("QUINTO_DIA_UTIL", "2027-01")).toBe("2027-01-07");
    expect(vencimentoDaRegra("DIA_20", "2027-02")).toBe("2027-02-22");
  });
});
