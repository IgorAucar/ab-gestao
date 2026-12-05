"use server";

import { redirect } from "next/navigation";
import { apagarCookieSessao, lerTokenSessao } from "@/lib/sessao-next";
import { encerrarSessao } from "@/nucleo/auth";

export async function sair() {
  await encerrarSessao(await lerTokenSessao());
  await apagarCookieSessao();
  redirect("/login");
}
