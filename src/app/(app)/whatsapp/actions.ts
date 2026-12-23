"use server";

import { revalidatePath } from "next/cache";
import { executar, texto, type EstadoForm } from "@/lib/acoes";
import { ErroRegra } from "@/lib/erros";
import { exigirUsuario } from "@/lib/sessao-next";
import { enviarTesteWhatsapp, executarAvisosWhatsapp } from "@/nucleo/avisos-whatsapp";
import { exigir } from "@/dominio/permissoes";

export async function testarEnvio(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    const { resultado } = await enviarTesteWhatsapp(ator, texto(form, "telefone"));
    if (!resultado.ok) {
      const recusou = !resultado.naoSaiu && !resultado.semConfirmacao;
      throw new ErroRegra(recusou ? `O WhatsApp recusou: ${resultado.erro}` : resultado.erro);
    }
    return resultado.simulado
      ? "Simulado: o WhatsApp ainda não está configurado, então nada foi enviado. A mensagem ficaria como na prévia abaixo."
      : "Mensagem de teste enviada. Confira no celular.";
  });
}

export async function verificarAgora(_: EstadoForm): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    exigir(ator, "usuarios.gerenciar");
    const r = await executarAvisosWhatsapp();
    revalidatePath("/whatsapp");
    if (r.destinatarios === 0) return "Ninguém para receber: cadastre o WhatsApp do administrador em Usuários e marque \"Receber avisos\".";
    const total = r.enviados + r.simulados + r.erros;
    if (total === 0) return "Verificado: nenhum aviso novo para mandar agora.";
    return `${r.enviados} enviado(s), ${r.simulados} simulado(s), ${r.erros} com erro.`;
  });
}
