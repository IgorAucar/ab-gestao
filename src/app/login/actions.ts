"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { texto, type EstadoForm } from "@/lib/acoes";
import { mensagemDeErro } from "@/lib/erros";
import { gravarCookieSessao } from "@/lib/sessao-next";
import { autenticar, criarPrimeiroAdmin, criarSessao } from "@/nucleo/auth";

export async function entrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  // Na publicação, só o Caddy alcança o servidor e sobrescreve este cabeçalho.
  const origem = process.env.USAR_CADDY === "1" ? (await headers()).get("x-ab-origem") : null;
  const usuario = await autenticar(texto(form, "email"), String(form.get("senha") ?? ""), origem ?? undefined);
  if (!usuario) return { erro: "Confira o e-mail e a senha. Após várias tentativas, aguarde 15 minutos." };

  const { token, expiraEm } = await criarSessao(usuario.id);
  await gravarCookieSessao(token, expiraEm);
  redirect("/");
}

export async function configurarPrimeiroAdmin(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const senha = String(form.get("senha") ?? "");
  if (senha !== String(form.get("confirmacao") ?? "")) return { erro: "As senhas não conferem." };

  let usuarioId: string;
  try {
    const admin = await criarPrimeiroAdmin({ nome: texto(form, "nome"), email: texto(form, "email"), senha });
    usuarioId = admin.id;
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }

  const { token, expiraEm } = await criarSessao(usuarioId);
  await gravarCookieSessao(token, expiraEm);
  redirect("/");
}
