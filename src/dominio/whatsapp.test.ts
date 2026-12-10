import { describe, expect, it } from "vitest";
import {
  formatarTelefone,
  limparParametro,
  normalizarTelefone,
  parametrosDoAviso,
  previaDaMensagem,
  tipoDeAviso,
} from "./whatsapp";

describe("quando avisar", () => {
  it("7 dias antes (janela de 2 a 7 dias) e 1 dia antes (amanhã ou hoje)", () => {
    expect(tipoDeAviso(8)).toBeNull();
    expect(tipoDeAviso(7)).toBe("SETE_DIAS");
    expect(tipoDeAviso(2)).toBe("SETE_DIAS");
    expect(tipoDeAviso(1)).toBe("UM_DIA");
    expect(tipoDeAviso(0)).toBe("UM_DIA");
    expect(tipoDeAviso(-1)).toBeNull(); // atrasada: o aviso fica no sistema
  });
});

describe("telefone", () => {
  it("aceita os formatos comuns e devolve com 55", () => {
    expect(normalizarTelefone("(92) 99123-4567")).toBe("5592991234567");
    expect(normalizarTelefone("+55 92 99123-4567")).toBe("5592991234567");
    expect(normalizarTelefone("9233334444")).toBe("559233334444");
    expect(formatarTelefone("5592991234567")).toBe("(92) 99123-4567");
  });

  it("recusa número incompleto ou de outro país", () => {
    expect(() => normalizarTelefone("99123-4567")).toThrow(/DDD/);
    expect(() => normalizarTelefone("+1 650 555 1234")).toThrow();
  });
});

describe("mensagem", () => {
  it("variáveis sem quebra de linha nem espaços repetidos", () => {
    expect(limparParametro("Boleto\nda   loja\t X  ")).toBe("Boleto da loja X");
    expect(limparParametro("   ")).toBe("-");
    expect(limparParametro("a".repeat(300)).length).toBe(200);
  });

  it("monta as quatro variáveis e a prévia", () => {
    const p = parametrosDoAviso({
      descricao: "Telhas (serviço nº 1)",
      contrato: "DNIT",
      valorFormatado: "R$ 3.200,00",
      dias: 1,
      vencimentoBR: "11/12/2026",
    });
    expect(p).toEqual(["Telhas (serviço nº 1)", "DNIT", "R$ 3.200,00", "amanhã (11/12/2026)"]);
    expect(previaDaMensagem(p)).toBe(
      "Lembrete AB Gestão: a conta Telhas (serviço nº 1) do contrato DNIT, no valor de R$ 3.200,00, vence amanhã (11/12/2026). Se já foi paga, registre o pagamento no sistema para parar os avisos.",
    );
  });
});
