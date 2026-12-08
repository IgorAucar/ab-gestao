// Nota, recebimento e painel financeiro com números conferidos à mão.
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { somarDias, somarMeses } from "@/dominio/calendario";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { gerarPdfPainel } from "@/lib/pdf-painel";
import { prisma } from "@/lib/prisma";
import { registrarEnvioDoValor, registrarNota, registrarRecebimento } from "@/nucleo/cobranca";
import { criarContrato } from "@/nucleo/contratos";
import { criarDespesa, gerarContaDoCusto, pagarDespesa } from "@/nucleo/despesas";
import { abrirMedicao, fecharMedicao, incluirNaMedicao, previaMedicao } from "@/nucleo/medicoes";
import { obterPainelFinanceiro } from "@/nucleo/painel-financeiro";
import {
  adicionarCusto,
  aprovarServico,
  criarServico,
  obterServico,
  registrarAutorizacao,
  registrarOrcamento,
} from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = hojeManaus();
const MES = mesAtualManaus();

describe.skipIf(!temBanco)("painel financeiro (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let contratoId: string;
  let medicaoId: string;
  let servicoId: string;

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([criarUsuarioTeste("ADMIN", "neto"), criarUsuarioTeste("OPERACIONAL", "bruno"), criarUsuarioTeste("ORCAMENTO", "carol")]);
    const [n, b, c] = u.map((x) => ({ id: x.id, papel: x.papel }));
    neto = n;
    bruno = b;
    contratoId = (
      await criarContrato(neto, {
        nome: "DNIT",
        limiteCentavos: 90000000,
        prazoMeses: 20,
        dataInicio: `${somarMeses(MES, -2)}-01`,
      })
    ).id;

    // Serviço: custos 3.000 + 1.500, valor final 9.000.
    const s = await criarServico(bruno, contratoId, { titulo: "Telhado", local: "Posto" });
    servicoId = s.id;
    await adicionarCusto(bruno, s.id, { tipo: "MATERIAL", descricao: "Telhas", fornecedor: "Loja A", valorCentavos: 300000 });
    await adicionarCusto(bruno, s.id, { tipo: "MAO_DE_OBRA", descricao: "Equipe", valorCentavos: 150000 });
    await registrarOrcamento(c, s.id, 500000);
    await aprovarServico(neto, s.id, 900000);
    await registrarAutorizacao(bruno, s.id, { data: HOJE });

    // Telhas viraram conta e foram pagas por 3.200; gasolina 200 paga; um boleto de 100 atrasado.
    const telhas = (await obterServico(neto, s.id)).custos.find((x) => x.descricao === "Telhas")!;
    const conta = await gerarContaDoCusto(neto, telhas.id, HOJE);
    await pagarDespesa(neto, conta.id, { pagoEm: HOJE, valorPagoCentavos: 320000 });
    const gasolina = await criarDespesa(neto, contratoId, { categoria: "GASOLINA", descricao: "Gasolina", valorCentavos: 20000, vencimento: HOJE });
    await pagarDespesa(neto, gasolina.id, { pagoEm: HOJE });
    await criarDespesa(neto, contratoId, { categoria: "OUTRO", descricao: "Boleto atrasado", valorCentavos: 10000, vencimento: somarDias(HOJE, -1) });

    const m = await abrirMedicao(neto, contratoId, MES);
    medicaoId = m.id;
    await incluirNaMedicao(neto, medicaoId, s.id);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("só o Neto vê o painel", async () => {
    await expect(obterPainelFinanceiro(bruno, contratoId)).rejects.toThrow(ErroPermissao);
  });

  it("nota e recebimento só depois de fechar, na ordem certa", async () => {
    await expect(registrarEnvioDoValor(neto, medicaoId, HOJE)).rejects.toThrow(/Feche a medição/);
    await fecharMedicao(neto, medicaoId);

    let p = await obterPainelFinanceiro(neto, contratoId, "mes");
    expect(p.entradas.aguardandoEnvio).toEqual({ qtd: 1, valor: 900000 });

    await registrarEnvioDoValor(neto, medicaoId, HOJE);
    p = await obterPainelFinanceiro(neto, contratoId, "mes");
    expect(p.entradas.aguardandoNota).toEqual({ qtd: 1, valor: 900000 });

    await expect(registrarRecebimento(neto, medicaoId, { valorCentavos: 900000, data: HOJE })).rejects.toThrow(/nota antes/);
    await expect(registrarNota(neto, medicaoId, { numero: "", data: HOJE })).rejects.toThrow(/número da nota/);
    await expect(registrarNota(neto, medicaoId, { numero: "1", data: somarDias(HOJE, 3) })).rejects.toThrow(/futuro/);
    await registrarNota(neto, medicaoId, { numero: "2026/123", data: HOJE });
    p = await obterPainelFinanceiro(neto, contratoId, "mes");
    expect(p.entradas.aguardandoRecebimento).toEqual({ qtd: 1, valor: 900000 });
    expect(p.entradas.aReceber).toBe(900000);

    await expect(registrarRecebimento(neto, medicaoId, { valorCentavos: 900001, data: HOJE })).rejects.toThrow(/não pode passar/);
    await registrarRecebimento(neto, medicaoId, { valorCentavos: 855000, data: HOJE }); // retenção de 450
    const previa = await previaMedicao(neto, medicaoId);
    expect(previa.cobranca).toMatchObject({ etapa: "RECEBIDA", notaNumero: "2026/123", valorRecebido: 855000, recebidoEm: HOJE });
  });

  it("números do mês: lucro no caixa, previsto, gastos por tipo e alertas", async () => {
    const p = await obterPainelFinanceiro(neto, contratoId, "mes");
    expect(p.entradas).toMatchObject({ cobrado: 900000, recebido: 855000, diferencaRecebimento: 45000, aReceber: 0 });
    expect(p.gastos).toMatchObject({ pago: 340000, aPagar: 10000, atrasado: 10000 });
    expect(p.lucro).toEqual({
      caixa: 515000, // 8.550 − 3.400
      previsto: 430000, // 9.000 − (3.200 real + 1.500 estimado)
      custoServicosCobrados: 470000,
      despesasGerais: 20000, // gasolina
    });
    const cat = Object.fromEntries(p.gastos.porCategoria.map((c) => [c.categoria, [c.pago, c.aPagar]]));
    expect(cat).toEqual({ MATERIAL: [320000, 0], GASOLINA: [20000, 0], OUTRO: [0, 10000] });
    expect(p.meses).toEqual([expect.objectContaining({ mes: MES, cobrado: 900000, recebido: 855000, pago: 340000, lucroCaixa: 515000 })]);
    expect(p.servicos.melhores).toEqual([expect.objectContaining({ id: servicoId, lucro: 430000, temEstimativa: true })]);
    expect(p.servicos.prejuizo).toEqual([]);
    expect(p.alertas.atrasadas).toEqual({ qtd: 1, valor: 10000 });
    expect(p.numerosContrato).toMatchObject({ limite: 90000000, faturado: 900000, saldo: 89100000, consumoLimite: 1, mesesDecorridos: 2, prazoUsado: 10 });
  });

  it("todo o contrato: gráfico desde o início do contrato", async () => {
    const p = await obterPainelFinanceiro(neto, contratoId, "tudo");
    expect(p.periodo.meses).toEqual([somarMeses(MES, -2), somarMeses(MES, -1), MES]);
    expect(p.lucro.caixa).toBe(515000);
  });

  it("gera o PDF do painel de verdade", async () => {
    const pdf = await gerarPdfPainel(await obterPainelFinanceiro(neto, contratoId, "tudo"));
    const doc = await PDFDocument.load(pdf);
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(1);
  });
});
