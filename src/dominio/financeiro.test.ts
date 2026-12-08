import { describe, expect, it } from "vitest";
import { custoDoServico, etapaCobranca, precisaLembrete, situacaoDaConta } from "./financeiro";
import { dataManaus, montarPeriodo, noPeriodo } from "./periodo";

const HOJE = "2026-12-10";

describe("situação da conta e lembretes", () => {
  it("lembra 7 dias antes, 1 dia antes, no dia e quando atrasa", () => {
    const s = (vencimento: string) => situacaoDaConta({ vencimento, pagoEm: null }, HOJE);
    expect(s("2026-12-18")).toBe("A_VENCER");
    expect(s("2026-12-17")).toBe("VENCE_7_DIAS");
    expect(s("2026-12-11")).toBe("VENCE_AMANHA");
    expect(s("2026-12-10")).toBe("VENCE_HOJE");
    expect(s("2026-12-09")).toBe("ATRASADA");
    expect(precisaLembrete(s("2026-12-17"))).toBe(true);
    expect(precisaLembrete(s("2026-12-18"))).toBe(false);
  });

  it("conta paga para de avisar", () => {
    const paga = situacaoDaConta({ vencimento: "2026-12-01", pagoEm: "2026-12-01" }, HOJE);
    expect(paga).toBe("PAGA");
    expect(precisaLembrete(paga)).toBe(false);
  });
});

describe("custo do serviço", () => {
  it("conta ligada substitui a estimativa do custo que ela paga", () => {
    const r = custoDoServico({
      contasLigadas: [
        { valor: 320000, itemCustoId: "telhas" }, // pagou 3.200 (estimado 3.000)
        { valor: 5000, itemCustoId: null }, // frete sem estimativa
      ],
      custosAprovados: [
        { id: "telhas", valor: 300000 },
        { id: "mao", valor: 150000 }, // ainda não virou conta
      ],
    });
    expect(r).toEqual({ real: 325000, estimado: 150000, total: 475000 });
  });
});

describe("cobrança depois do fechamento", () => {
  it("segue envio → nota → recebimento", () => {
    expect(etapaCobranca({ valorEnviadoEm: null, notaData: null, recebidoEm: null })).toBe("ENVIAR_VALOR");
    expect(etapaCobranca({ valorEnviadoEm: 1, notaData: null, recebidoEm: null })).toBe("AGUARDANDO_NOTA");
    expect(etapaCobranca({ valorEnviadoEm: 1, notaData: 1, recebidoEm: null })).toBe("AGUARDANDO_RECEBIMENTO");
    expect(etapaCobranca({ valorEnviadoEm: 1, notaData: 1, recebidoEm: 1 })).toBe("RECEBIDA");
  });
});

describe("períodos do painel", () => {
  it("mês, trimestre e ano", () => {
    expect(montarPeriodo("mes", "2026-12")).toMatchObject({ inicio: "2026-12-01", fim: "2027-01-01", meses: ["2026-12"] });
    expect(montarPeriodo("trimestre", "2027-01")).toMatchObject({
      inicio: "2026-11-01",
      fim: "2027-02-01",
      meses: ["2026-11", "2026-12", "2027-01"],
    });
    expect(montarPeriodo("ano", "2027-03").meses).toEqual(["2027-01", "2027-02", "2027-03"]);
  });

  it("todo o contrato vai do primeiro movimento até hoje", () => {
    const p = montarPeriodo("tudo", "2027-02", "2026-11");
    expect(p.inicio).toBeNull();
    expect(p.meses).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("filtra datas pelo período", () => {
    const p = montarPeriodo("mes", "2026-12");
    expect(noPeriodo("2026-12-31", p)).toBe(true);
    expect(noPeriodo("2027-01-01", p)).toBe(false);
    expect(noPeriodo("2026-11-30", p)).toBe(false);
    expect(noPeriodo(null, p)).toBe(false);
  });

  it("fechamento às 23h de Manaus conta no dia de Manaus", () => {
    expect(dataManaus(new Date("2027-01-01T02:30:00Z"))).toBe("2026-12-31");
  });
});
