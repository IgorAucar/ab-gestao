"use server";

import { revalidatePath } from "next/cache";
import { dinheiro, executar, texto, type EstadoForm } from "@/lib/acoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { alterarPagamentoFixo, criarPagamentoFixo } from "@/nucleo/equipe";

function atualizar() {
  revalidatePath("/equipe");
  revalidatePath("/contratos/[id]/contas", "page");
  revalidatePath("/", "layout");
}

export async function novoPagamentoFixo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await criarPagamentoFixo(ator, {
      contratoId: texto(form, "contratoId"),
      pessoa: texto(form, "pessoa"),
      usuarioId: texto(form, "usuarioId") || undefined,
      regra: texto(form, "regra"),
      valorCentavos: dinheiro(form, "valor", "o valor"),
      inicioCompetencia: texto(form, "inicio") || undefined,
    });
    atualizar();
    return "Pagamento fixo criado. As contas do mês já aparecem em Contas a pagar.";
  });
}

export async function salvarPagamentoFixo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await alterarPagamentoFixo(ator, texto(form, "id"), {
      pessoa: texto(form, "pessoa"),
      usuarioId: texto(form, "usuarioId") || undefined,
      valorCentavos: dinheiro(form, "valor", "o valor"),
      ativo: form.get("ativo") === "on",
    });
    atualizar();
    return "Alterações salvas (valem para os meses ainda não pagos).";
  });
}
