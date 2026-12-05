import { describe, expect, it } from "vitest";
import { ErroRegra } from "@/lib/erros";
import { calcularLucro, exigirStatus, exigirValorPositivo, podeNoStatus, resumirCustos } from "./servico";

describe("caminho do serviço", () => {
  it("segue registro → orçamento → aprovação → autorização → medição", () => {
    expect(podeNoStatus("REGISTRADO", "orcar")).toBe(true);
    expect(podeNoStatus("ORCADO", "aprovar")).toBe(true);
    expect(podeNoStatus("APROVADO", "autorizar")).toBe(true);
    expect(podeNoStatus("AUTORIZADO", "incluirEmMedicao")).toBe(true);
  });

  it("não pula etapas", () => {
    expect(podeNoStatus("REGISTRADO", "aprovar")).toBe(false);
    expect(podeNoStatus("ORCADO", "autorizar")).toBe(false);
    expect(podeNoStatus("APROVADO", "incluirEmMedicao")).toBe(false);
    expect(podeNoStatus("REGISTRADO", "incluirEmMedicao")).toBe(false);
  });

  it("serviço cobrado não muda valor nem é cancelado", () => {
    expect(podeNoStatus("MEDIDO", "definirValorFinal")).toBe(false);
    expect(podeNoStatus("MEDIDO", "cancelar")).toBe(false);
    expect(podeNoStatus("MEDIDO", "incluirEmMedicao")).toBe(false);
  });

  it("custos podem mudar durante a obra, mas não em serviço cancelado", () => {
    expect(podeNoStatus("AUTORIZADO", "custos")).toBe(true);
    expect(podeNoStatus("MEDIDO", "custos")).toBe(true);
    expect(podeNoStatus("CANCELADO", "custos")).toBe(false);
  });

  it("exigirStatus explica o motivo", () => {
    expect(() => exigirStatus("REGISTRADO", "aprovar")).toThrow(/já tem orçamento/);
    expect(() => exigirStatus("ORCADO", "aprovar")).not.toThrow();
  });

  it("valores precisam ser positivos e em centavos inteiros", () => {
    expect(() => exigirValorPositivo(0, "O valor")).toThrow(ErroRegra);
    expect(() => exigirValorPositivo(-5, "O valor")).toThrow(ErroRegra);
    expect(() => exigirValorPositivo(10.5, "O valor")).toThrow(ErroRegra);
    expect(() => exigirValorPositivo(1, "O valor")).not.toThrow();
  });
});

describe("custos e lucro", () => {
  it("só custos aprovados e ativos entram no lucro", () => {
    const r = resumirCustos([
      { valorCentavos: 10000, aprovado: true, ativo: true },
      { valorCentavos: 5000, aprovado: false, ativo: true },
      { valorCentavos: 99999, aprovado: true, ativo: false }, // substituído
    ]);
    expect(r).toEqual({ aprovados: 10000, pendentes: 5000, qtdPendentes: 1 });
    expect(calcularLucro(30000, r.aprovados)).toBe(20000);
  });

  it("sem valor final não há lucro; prejuízo aparece negativo", () => {
    expect(calcularLucro(null, 100)).toBeNull();
    expect(calcularLucro(100, 300)).toBe(-200);
  });
});
