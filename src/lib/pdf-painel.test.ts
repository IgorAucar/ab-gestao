import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { montarPeriodo } from "@/dominio/periodo";
import type { PainelFinanceiro } from "@/nucleo/painel-financeiro";
import { gerarPdfPainel, textoSeguro } from "./pdf-painel";

function painel(meses: number): PainelFinanceiro {
  const periodo = montarPeriodo("tudo", "2027-12", "2026-01");
  return {
    contrato: { id: "c", nome: "DNIT", orgao: "DNIT – Superintendência", prazoMeses: 20 },
    periodo: { ...periodo, meses: periodo.meses.slice(-meses) },
    geradoEm: new Date("2026-12-10T15:00:00Z"),
    numerosContrato: { limite: 90000000, faturado: 8000000, saldo: 82000000, emMedicao: 0, consumoLimite: 8.9, mesesDecorridos: 1, prazoUsado: 5 },
    entradas: {
      cobrado: 8000000,
      recebido: 7600000,
      diferencaRecebimento: 400000,
      aReceber: 0,
      aguardandoEnvio: { qtd: 0, valor: 0 },
      aguardandoNota: { qtd: 1, valor: 100 },
      aguardandoRecebimento: { qtd: 0, valor: 0 },
    },
    gastos: {
      pago: 500000,
      aPagar: 150000,
      atrasado: 10000,
      porCategoria: [{ categoria: "MATERIAL", nome: "Compras nas lojas / material", pago: 320000, aPagar: 0 }],
    },
    lucro: { caixa: 7100000, previsto: 7500000, custoServicosCobrados: 500000, despesasGerais: 180000 },
    meses: Array.from({ length: meses }, (_, i) => ({ mes: `m${i}`, nome: `mês ${i}`, cobrado: i, recebido: i, pago: i, lucroCaixa: 0 })),
    servicos: {
      melhores: [{ id: "s", numero: 1, titulo: "Troca de telhado → bloco B", valorFinal: 8000000, custo: 320000, lucro: 7680000, temEstimativa: true }],
      prejuizo: [{ id: "p", numero: 2, titulo: "Pintura", valorFinal: 100, custo: 200, lucro: -100, temEstimativa: false }],
    },
    alertas: { atrasadas: { qtd: 1, valor: 10000 }, vencendo7: { qtd: 0, valor: 0 }, servicosAguardandoAprovacao: 2, custosPendentes: 0 },
  };
}

describe("PDF do painel", () => {
  it("gera um PDF válido com título", async () => {
    const bytes = await gerarPdfPainel(painel(3));
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
    expect(doc.getTitle()).toContain("DNIT");
  });

  it("quebra página quando a tabela é grande", async () => {
    const doc = await PDFDocument.load(await gerarPdfPainel(painel(24)));
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("troca caracteres que a fonte do PDF não tem", () => {
    expect(textoSeguro("a → b")).toBe("a -> b");
    expect(textoSeguro("recebido − pago")).toBe("recebido - pago");
    expect(textoSeguro("ção – R$ 1,00 😀")).toBe("ção – R$ 1,00 ??");
  });
});
