import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Ator } from "@/dominio/permissoes";
import { prisma } from "@/lib/prisma";
import { criarContrato } from "@/nucleo/contratos";
import { pendencias } from "@/nucleo/painel";
import { adicionarCusto, aprovarServico, criarServico, registrarOrcamento } from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("painel 'precisa de atenção' (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let carol: Ator;

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([
      criarUsuarioTeste("ADMIN", "neto"),
      criarUsuarioTeste("OPERACIONAL", "bruno"),
      criarUsuarioTeste("ORCAMENTO", "carol"),
    ]);
    [neto, bruno, carol] = u.map((x) => ({ id: x.id, papel: x.papel }));
    const c = await criarContrato(neto, { nome: "DNIT", limiteCentavos: 90000000, prazoMeses: 20 });
    const a = await criarServico(bruno, c.id, { titulo: "A registrar", local: "X" });
    const b = await criarServico(bruno, c.id, { titulo: "B orçado", local: "X" });
    const d = await criarServico(bruno, c.id, { titulo: "D aprovado", local: "X" });
    await adicionarCusto(bruno, a.id, { tipo: "MATERIAL", descricao: "Cimento", valorCentavos: 1000 });
    await registrarOrcamento(carol, b.id, 1000);
    await registrarOrcamento(carol, d.id, 1000);
    await aprovarServico(neto, d.id, 2000);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const titulos = async (ator: Ator) =>
    Object.fromEntries((await pendencias(ator)).map((g) => [g.titulo, g.itens.map((i) => i.titulo)]));

  it("cada perfil vê o que é com ele", async () => {
    expect(await titulos(carol)).toEqual({ "Aguardando orçamento": ["A registrar"] });
    expect(await titulos(bruno)).toEqual({ "Aguardando autorização da fiscal": ["D aprovado"] });
    expect(await titulos(neto)).toEqual({
      "Aguardando orçamento": ["A registrar"],
      "Aguardando sua aprovação": ["B orçado"],
      "Custos esperando aprovação": ["A registrar"],
      "Aguardando autorização da fiscal": ["D aprovado"],
    });
    expect(await pendencias({ id: "x", papel: "RH" })).toEqual([]);
  });
});
