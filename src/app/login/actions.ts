"use server";

import { redirect } from "next/navigation";
import { texto, type EstadoForm } from "@/lib/acoes";
import { mensagemDeErro } from "@/lib/erros";
import { gravarCookieSessao } from "@/lib/sessao-next";
import { autenticar, criarPrimeiroAdmin, criarSessao } from "@/nucleo/auth";

export async function entrar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const usuario = await autenticar(texto(form, "email"), String(form.get("senha") ?? ""));
  if (!usuario) return { erro: "E-mail ou senha incorretos." };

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
