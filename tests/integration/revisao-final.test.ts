import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Ator } from "@/dominio/permissoes";
import { somarDias, somarMeses } from "@/dominio/calendario";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { criarContrato } from "@/nucleo/contratos";
import { editarDespesa, gerarContaDoCusto, pagarDespesa } from "@/nucleo/despesas";
import { criarPagamentoFixo, listarEquipe } from "@/nucleo/equipe";
import { contarLembretes, lembretes } from "@/nucleo/lembretes";
import { adicionarCusto, alterarCusto, aprovarCusto, criarServico, obterServico, removerCusto } from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("conferência final de custos e pagamentos", () => {
  let admin: Ator, bruno: Ator, rh: Ator, contratoId: string;
  const hoje = hojeManaus();
  const tinta = (valorCentavos: number) => ({ tipo: "MATERIAL", descricao: "Tinta", valorCentavos });

  beforeAll(async () => {
    await limparTudo();
    admin = await criarUsuarioTeste("ADMIN");
    bruno = await criarUsuarioTeste("OPERACIONAL");
    rh = await criarUsuarioTeste("RH");
    contratoId = (await criarContrato(admin, { nome: "Sede", limiteCentavos: 900000, prazoMeses: 20 })).id;
  });
  afterAll(async () => { await prisma.$disconnect(); });

  it.each(["alterar", "retirar"])("invalida a proposta anterior ao %s o custo original", async (acao) => {
    const s = await criarServico(bruno, contratoId, { titulo: "Pintura", local: "Sala" });
    const original = await adicionarCusto(admin, s.id, tinta(10000));
    const proposta = await alterarCusto(bruno, original.id, tinta(12000));
    if (acao === "alterar") {
      await gerarContaDoCusto(admin, original.id);
      await alterarCusto(admin, original.id, tinta(13000));
    } else {
      await removerCusto(admin, original.id);
    }
    await expect(aprovarCusto(admin, proposta.id)).rejects.toThrow(/custo/i);
    const ficha = await obterServico(admin, s.id);
    expect(ficha.custosPendentes).toBe(0);
    expect(ficha.totais.custoEstimado).toBe(0);
    expect(ficha.totais.custoReal).toBe(acao === "alterar" ? 13000 : 0);
  });

  it("mostra o valor pago para RH e preserva o valor contratado", async () => {
    const f = await criarPagamentoFixo(admin, { contratoId, pessoa: "Carol", regra: "DIA_20", valorCentavos: 200000 });
    const d = await prisma.despesa.findFirstOrThrow({ where: { pagamentoFixoId: f.id } });
    await pagarDespesa(admin, d.id, { pagoEm: hoje, valorPagoCentavos: 180000 });
    const pessoa = (await listarEquipe(rh)).find((p) => p.id === f.id)!;
    expect(pessoa.valor).toBe(200000);
    expect(pessoa.pagamentos.find((p) => p.id === d.id)).toMatchObject({ valor: 180000, situacao: "PAGA" });
  });

  it("lembretes não carregam observações, anexos ou ligações financeiras", async () => {
    const inicioCompetencia = somarMeses(mesAtualManaus(), -1);
    const f = await criarPagamentoFixo(admin, {
      contratoId, pessoa: "Bruno", regra: "DIA_20", usuarioId: bruno.id, valorCentavos: 50000, inicioCompetencia,
    });
    const d = await prisma.despesa.findFirstOrThrow({ where: { pagamentoFixoId: f.id, competencia: inicioCompetencia } });
    await editarDespesa(admin, d.id, { descricao: "Equipe", categoria: "EQUIPE", valorCentavos: 50000, vencimento: hoje, observacao: "Privado" });
    for (const perfil of [bruno, rh]) {
      const item = (await lembretes(perfil)).flatMap((g) => g.itens).find((i) => i.id === d.id)!;
      expect(item.descricao).toBe("Equipe");
      for (const campo of ["observacao", "anexos", "servico", "itemCustoId", "valorPago"]) expect(item).not.toHaveProperty(campo);
    }
  });

  it("conta todas as atrasadas sem esconder vencimentos de hoje", async () => {
    const antes = await contarLembretes(admin);
    await prisma.despesa.createMany({ data: Array.from({ length: 201 }, (_, i) => ({
      contratoId, descricao: "Conta " + i, categoria: "BOLETO" as const, valor: 50,
      vencimento: new Date(i === 200 ? hoje : somarDias(hoje, -2)),
    })) });
    expect(await contarLembretes(admin)).toEqual({ total: antes.total + 201, atrasadas: antes.atrasadas + 200 });
    const grupos = await lembretes(admin);
    expect(grupos.find((g) => g.situacao === "VENCE_HOJE")?.itens.some((d) => d.descricao === "Conta 200")).toBe(true);
  });
});
