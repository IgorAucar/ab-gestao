// Apoio às páginas: erro "não encontrado" do núcleo vira página 404.
import "server-only";
import { notFound } from "next/navigation";
import { ErroNaoEncontrado } from "./erros";

export async function ouNaoEncontrado<T>(promessa: Promise<T>): Promise<T> {
  try {
    return await promessa;
  } catch (erro) {
    if (erro instanceof ErroNaoEncontrado) notFound();
    throw erro;
  }
}
