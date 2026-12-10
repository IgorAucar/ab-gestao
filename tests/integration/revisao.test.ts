// Correções da revisão geral: custo contado em dobro, pagamento fixo reativado,
// pendências repetidas na tela inicial e ordem das datas da cobrança.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { somarDias, somarMeses } from "@/dominio/calendario";
import type { Ator } from "@/dominio/permissoes";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { decimalParaCentavos } from "@/lib/dinheiro";
import { prisma } from "@/lib/prisma";
import { registrarEnvioDoValor, registrarNota, registrarRecebimento } from "@/nucleo/cobranca";
import { criarContrato } from "@/nucleo/contratos";
import { gerarContaDoCusto, pagarDespesa } from "@/nucleo/despesas";
import { alterarPagamentoFixo, criarPagamentoFixo } from "@/nucleo/equipe";
import { abrirMedicao, fecharMedicao, incluirNaMedicao } from "@/nucleo/medicoes";
import { pendencias } from "@/nucleo/painel";
import { obterPainelFinanceiro } from "@/nucleo/painel-financeiro";
import {
  adicionarCusto,
  alterarCusto,
  aprovarCusto,
  aprovarServico,
  criarServico,
  obterServico,
  registrarAutorizacao,
  registrarOrcamento,
} from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = hojeManaus();
const MES = mesAtualManaus();

describe.skipIf(!temBanco)("revisão geral (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let carol: Ator;
  let contratoId: string;

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([
      criarUsuarioTeste("ADMIN", "neto"),
      criarUsuarioTeste("OPERACIONAL", "bruno"),
      criarUsuarioTeste("ORCAMENTO", "carol"),
    ]);
    [neto, bruno, carol] = u.map((x) => ({ id: x.id, papel: x.papel }));
    contratoId = (await criarContrato(neto, { nome: "DNIT", limiteCentavos: 90000000, prazoMeses: 20 })).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function servicoAprovado(titulo: string, custo: number, valorFinal: number) {
    const s = await criarServico(bruno, contratoId, { titulo, local: "Sede" });
    await adicionarCusto(bruno, s.id, { tipo: "MATERIAL", descricao: "Material", valorCentavos: custo });
    await registrarOrcamento(carol, s.id, custo * 2);
    await aprovarServico(neto, s.id, valorFinal);
    return s.id;
  }

  describe("custo que muda depois de virar conta a pagar não conta duas vezes", () => {
    it("mudança pedida pelo Bruno e aprovada pelo Neto: a conta passa para o custo novo", async () => {
      const id = await servicoAprovado("Telhado", 100000, 300000);
      const [custo] = (await obterServico(neto, id)).custos;
      await gerarContaDoCusto(neto, custo.id, somarDias(HOJE, 5));

      await alterarCusto(bruno, custo.id, { tipo: "MATERIAL", descricao: "Material", valorCentavos: 120000 });
      const pendente = (await obterServico(neto, id)).custos.find((c) => !c.aprovado)!;
      await aprovarCusto(neto, pendente.id);

      const s = await obterServico(neto, id);
      expect(s.custos).toHaveLength(1);
      expect(s.custos[0].temConta).toBe(true);
      expect(s.contas).toHaveLength(1);
      expect(s.contas[0].valor).toBe(120000); // conta em aberto acompanha o custo novo
      expect(s.totais.custoEstimado).toBe(0);
      expect(s.totais.lucro).toBe(300000 - 120000);
    });

    it("alteração feita pelo Neto: mesma coisa", async () => {
      const id = await servicoAprovado("Pintura", 50000, 200000);
      const [custo] = (await obterServico(neto, id)).custos;
      await gerarContaDoCusto(neto, custo.id, somarDias(HOJE, 5));
      await alterarCusto(neto, custo.id, { tipo: "MATERIAL", descricao: "Tinta", valorCentavos: 70000 });

      const s = await obterServico(neto, id);
      expect(s.contas[0].valor).toBe(70000);
      expect(s.totais.lucro).toBe(200000 - 70000);
    });

    it("conta já paga mantém o valor pago", async () => {
      const id = await servicoAprovado("Portão", 40000, 90000);
      const [custo] = (await obterServico(neto, id)).custos;
      const conta = await gerarContaDoCusto(neto, custo.id, HOJE);
      await pagarDespesa(neto, conta.id, { pagoEm: HOJE, valorPagoCentavos: 38000 });
      await alterarCusto(neto, custo.id, { tipo: "MATERIAL", descricao: "Portão", valorCentavos: 45000 });

      const s = await obterServico(neto, id);
      expect(s.contas[0].valor).toBe(38000);
      expect(s.totais.lucro).toBe(90000 - 38000);
      const noBanco = await prisma.despesa.findUniqueOrThrow({ where: { id: conta.id } });
      expect(decimalParaCentavos(noBanco.valor)).toBe(40000);
    });
  });

  describe("tela inicial e painel não repetem a mesma pendência", () => {
    it("custo de serviço ainda não aprovado aparece só em 'Aguardando sua aprovação'", async () => {
      const s = await criarServico(bruno, contratoId, { titulo: "Calhas", local: "Galpão" });
      await adicionarCusto(bruno, s.id, { tipo: "MATERIAL", descricao: "Calhas", valorCentavos: 10000 });
      await registrarOrcamento(carol, s.id, 20000);

      const grupos = await pendencias(neto);
      const emAprovacao = grupos.find((g) => g.titulo === "Aguardando sua aprovação")!;
      const custos = grupos.find((g) => g.titulo === "Custos esperando aprovação");
      expect(emAprovacao.itens.map((i) => i.id)).toContain(s.id);
      expect(custos?.itens.map((i) => i.id) ?? []).not.toContain(s.id);

      const painel = await obterPainelFinanceiro(neto, contratoId);
      const antes = painel.alertas.custosPendentes;

      // Depois de aprovado, um custo novo precisa de aprovação própria: aí aparece.
      await aprovarServico(neto, s.id, 30000);
      await adicionarCusto(bruno, s.id, { tipo: "MAO_DE_OBRA", descricao: "Ajudante", valorCentavos: 5000 });
      const depois = await pendencias(neto);
      expect(depois.find((g) => g.titulo === "Custos esperando aprovação")!.itens.map((i) => i.id)).toContain(s.id);
      expect((await obterPainelFinanceiro(neto, contratoId)).alertas.custosPendentes).toBe(antes + 1);
    });
  });

  describe("pagamento fixo reativado", () => {
    it("não cria contas atrasadas dos meses em que ficou parado", async () => {
      const inicio = somarMeses(MES, -4);
      const fixo = await criarPagamentoFixo(neto, {
        contratoId,
        pessoa: "Ajudante",
        regra: "DIA_20",
        valorCentavos: 100000,
        inicioCompetencia: inicio,
      });
      // Os meses antigos foram pagos; depois o pagamento foi desativado.
      await prisma.despesa.updateMany({
        where: { pagamentoFixoId: fixo.id, competencia: { lt: somarMeses(MES, -2) } },
        data: { pagoEm: new Date(`${HOJE}T00:00:00Z`), valorPago: "1000.00" },
      });
      await prisma.despesa.deleteMany({ where: { pagamentoFixoId: fixo.id, competencia: { gte: somarMeses(MES, -2) } } });
      await prisma.pagamentoFixo.update({ where: { id: fixo.id }, data: { ativo: false } });

      await alterarPagamentoFixo(neto, fixo.id, { pessoa: "Ajudante", valorCentavos: 100000, ativo: true });

      const contas = await prisma.despesa.findMany({ where: { pagamentoFixoId: fixo.id }, orderBy: { competencia: "asc" } });
      const competencias = contas.map((c) => c.competencia);
      expect(competencias).not.toContain(somarMeses(MES, -2));
      expect(competencias).not.toContain(somarMeses(MES, -1));
      expect(competencias).toContain(MES);
      expect(competencias).toContain(somarMeses(MES, 1));
      expect(competencias).toContain(inicio); // histórico pago continua lá
    });
  });

  describe("datas da nota e do recebimento seguem a ordem", () => {
    it("nota não vem antes do envio; recebimento não vem antes da nota", async () => {
      const id = await servicoAprovado("Laje", 10000, 50000);
      await registrarAutorizacao(bruno, id, { data: HOJE });
      const m = await abrirMedicao(neto, contratoId, MES);
      await incluirNaMedicao(neto, m.id, id);
      await fecharMedicao(neto, m.id);

      const ontem = somarDias(HOJE, -1);
      const anteontem = somarDias(HOJE, -2);
      await registrarEnvioDoValor(neto, m.id, ontem);
      await expect(registrarNota(neto, m.id, { numero: "1", data: anteontem })).rejects.toThrow(/antes do envio/);
      await registrarNota(neto, m.id, { numero: "1", data: ontem });
      await expect(registrarEnvioDoValor(neto, m.id, HOJE)).rejects.toThrow(/depois da data da nota/);
      await expect(registrarRecebimento(neto, m.id, { valorCentavos: 50000, data: anteontem })).rejects.toThrow(
        /antes da data da nota/,
      );
      await registrarRecebimento(neto, m.id, { valorCentavos: 50000, data: HOJE });
    });
  });
});
