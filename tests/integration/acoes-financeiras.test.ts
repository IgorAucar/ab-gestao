import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as contas from "@/app/(app)/contas/actions";
import * as contratos from "@/app/(app)/contratos/actions";
import * as equipe from "@/app/(app)/equipe/actions";
import * as medicoes from "@/app/(app)/medicoes/actions";
import { aprovar, ajustarValorFinal, aprovarItem, cancelar, apagarAnexo } from "@/app/(app)/servicos/actions";
import { hojeManaus } from "@/lib/datas";
import { ErroPermissao } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { criarSessao } from "@/nucleo/auth";
import { criarContrato } from "@/nucleo/contratos";
import { criarDespesa } from "@/nucleo/despesas";
import { abrirMedicao } from "@/nucleo/medicoes";
import { criarPagamentoFixo } from "@/nucleo/equipe";
import { adicionarCusto, criarServico } from "@/nucleo/servicos";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

// Só a leitura do cookie é simulada. Sessão, perfil e gravações usam o banco de teste.
let token: string;
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: token }) }) }));

async function estado() {
  const ordem = { orderBy: { id: "asc" } } as const;
  return Promise.all([
    prisma.contrato.findMany(ordem), prisma.servico.findMany(ordem), prisma.itemCusto.findMany(ordem),
    prisma.medicao.findMany(ordem), prisma.despesa.findMany(ordem), prisma.pagamentoFixo.findMany(ordem),
    prisma.anexo.findMany(ordem), prisma.historicoServico.findMany(ordem),
  ]);
}

describe.skipIf(!temBanco)("ações financeiras chamadas diretamente", () => {
  const hoje = hojeManaus();
  const form = new FormData();
  let fixoId: string;
  beforeAll(async () => {
    await limparTudo();
    const admin = await criarUsuarioTeste("ADMIN");
    const contrato = await criarContrato(admin, { nome: "Sede", prazoMeses: 12, limiteCentavos: 900000 });
    const contratoId = contrato.id;
    const s = await criarServico(admin, contratoId, { titulo: "Pintura", local: "Sala" });
    const item = await adicionarCusto(admin, s.id, { tipo: "MATERIAL", descricao: "Tinta", valorCentavos: 5000 });
    const m = await abrirMedicao(admin, contratoId, "2027-01");
    const conta = await criarDespesa(admin, contratoId, {
      categoria: "BOLETO", descricao: "Loja", vencimento: hoje, valorCentavos: 5000,
    });
    const anexo = await prisma.anexo.create({ data: {
      despesaId: conta.id, tipo: "BOLETO", nomeOriginal: "boleto.pdf", chave: "teste",
      mime: "application/pdf", tamanho: 10, enviadoPorId: admin.id,
    } });
    fixoId = (await criarPagamentoFixo(admin, {
      contratoId, pessoa: "Carol", regra: "QUINTO_DIA_UTIL", valorCentavos: 100000,
    })).id;
    const campos = {
      contratoId, servicoId: s.id, itemId: item.id, despesaId: conta.id, medicaoId: m.id, anexoId: anexo.id,
      valor: "120,00", valorPago: "120,00", valorFinal: "120,00", limite: "200,00", prazoMeses: "12",
      referencia: "2027-02", categoria: "BOLETO", descricao: "Teste", nome: "Outro", motivo: "Teste",
      pagoEm: hoje, data: hoje, vencimento: hoje, numero: "123", pessoa: "Carol", regra: "DIA_20",
      tipo: "BOLETO", papel: "ADMIN", usuarioId: admin.id,
    };
    for (const [k, v] of Object.entries(campos)) form.set(k, v);
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    form.set("arquivos", new File([png], "foto.png", { type: "image/png" }));
  });
  afterAll(async () => { await prisma.$disconnect(); });

  it.each(["OPERACIONAL", "ORCAMENTO", "RH"] as const)("%s recebe só a recusa e não altera os dados", async (papel) => {
    token = (await criarSessao((await criarUsuarioTeste(papel)).id)).token;
    const antes = await estado();
    const acoes = { ...contas, ...contratos, ...equipe, ...medicoes, aprovar, ajustarValorFinal, aprovarItem, cancelar, apagarAnexo };
    for (const [nome, acao] of Object.entries(acoes)) {
      form.set("id", nome === "salvarPagamentoFixo" ? fixoId : String(form.get("contratoId")));
      expect(await acao(null, form), nome).toStrictEqual({ erro: new ErroPermissao().message });
    }
    form.delete("medicaoId");
    expect(await medicoes.incluirPelaFicha(null, form)).toStrictEqual({ erro: new ErroPermissao().message });
    form.set("medicaoId", antes[3][0].id);
    expect(await estado()).toEqual(antes);
  });
});
