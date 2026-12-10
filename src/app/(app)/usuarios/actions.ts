"use server";

import { revalidatePath } from "next/cache";
import { executar, texto, type EstadoForm } from "@/lib/acoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { alterarUsuario, criarUsuario } from "@/nucleo/usuarios";

export async function novoUsuario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await criarUsuario(ator, {
      nome: texto(form, "nome"),
      email: texto(form, "email"),
      papel: texto(form, "papel"),
      senha: String(form.get("senha") ?? ""),
      whatsapp: texto(form, "whatsapp"),
      avisosWhatsapp: form.get("avisosWhatsapp") === "on",
    });
    revalidatePath("/usuarios");
    return "Usuário criado. Passe o e-mail e a senha para a pessoa.";
  });
}

export async function editarUsuario(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await alterarUsuario(ator, texto(form, "id"), {
      papel: texto(form, "papel"),
      ativo: form.get("ativo") === "on",
      novaSenha: String(form.get("novaSenha") ?? "") || undefined,
      whatsapp: texto(form, "whatsapp"),
      avisosWhatsapp: form.get("avisosWhatsapp") === "on",
    });
    revalidatePath("/usuarios");
    return "Alterações salvas.";
  });
}
