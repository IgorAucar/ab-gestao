import { describe, expect, it } from "vitest";
import { ErroPermissao } from "@/lib/erros";
import { exigir, pode } from "./permissoes";

describe("permissões", () => {
  it("só o ADMIN vê preço final, aprova e fecha medição", () => {
    for (const acao of ["financeiro.verPrecoFinal", "servicos.aprovar", "medicoes.gerenciar"] as const) {
      expect(pode("ADMIN", acao)).toBe(true);
      expect(pode("OPERACIONAL", acao)).toBe(false);
      expect(pode("ORCAMENTO", acao)).toBe(false);
      expect(pode("RH", acao)).toBe(false);
    }
  });

  it("Bruno registra serviço, custos e autorização da fiscal; não faz orçamento", () => {
    expect(pode("OPERACIONAL", "servicos.registrar")).toBe(true);
    expect(pode("OPERACIONAL", "servicos.custos")).toBe(true);
    expect(pode("OPERACIONAL", "servicos.autorizacaoFiscal")).toBe(true);
    expect(pode("OPERACIONAL", "servicos.orcamento")).toBe(false);
  });

  it("Carol faz orçamento; não registra serviço nem autorização", () => {
    expect(pode("ORCAMENTO", "servicos.orcamento")).toBe(true);
    expect(pode("ORCAMENTO", "servicos.registrar")).toBe(false);
    expect(pode("ORCAMENTO", "servicos.autorizacaoFiscal")).toBe(false);
  });

  it("RH não vê serviços nesta etapa", () => {
    expect(pode("RH", "servicos.ver")).toBe(false);
    expect(pode("RH", "contratos.ver")).toBe(false);
  });

  it("financeiro só do ADMIN; RH vê os pagamentos da equipe sem poder mudar", () => {
    expect(pode("ADMIN", "financeiro.gerenciar")).toBe(true);
    for (const papel of ["OPERACIONAL", "ORCAMENTO", "RH"] as const) expect(pode(papel, "financeiro.gerenciar")).toBe(false);
    expect(pode("RH", "equipe.ver")).toBe(true);
    expect(pode("RH", "equipe.gerenciar")).toBe(false);
    expect(pode("OPERACIONAL", "equipe.ver")).toBe(false);
  });

  it("exigir lança ErroPermissao", () => {
    expect(() => exigir({ id: "1", papel: "OPERACIONAL" }, "servicos.aprovar")).toThrow(ErroPermissao);
    expect(() => exigir({ id: "1", papel: "ADMIN" }, "servicos.aprovar")).not.toThrow();
  });
});
