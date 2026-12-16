"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { arquivos, dinheiro, executar, texto, type EstadoForm } from "@/lib/acoes";
import { validarArquivo } from "@/lib/armazenamento";
import { mensagemDeErro } from "@/lib/erros";
import { exigirUsuario } from "@/lib/sessao-next";
import { anexar, removerAnexo } from "@/nucleo/anexos";
import {
  adicionarCusto,
  alterarCusto,
  aprovarCusto,
  aprovarServico,
  cancelarServico,
  criarServico,
  definirValorFinal,
  editarServico,
  registrarAutorizacao,
  registrarOrcamento,
  removerCusto,
  type DadosCusto,
} from "@/nucleo/servicos";

function atualizar(servicoId: string) {
  revalidatePath(`/servicos/${servicoId}`);
  revalidatePath("/contratos/[id]", "page");
  revalidatePath("/");
}

/** Lê e valida os arquivos ANTES da ação principal, para não salvar pela metade. */
async function arquivosValidados(form: FormData, campo: string) {
  const lista = await arquivos(form, campo);
  for (const arq of lista) validarArquivo(arq.mime, arq.conteudo.length);
  return lista;
}

function lerCusto(form: FormData): DadosCusto {
  return {
    tipo: texto(form, "tipo"),
    descricao: texto(form, "descricao"),
    fornecedor: texto(form, "fornecedor"),
    valorCentavos: dinheiro(form, "valor", "o valor do custo"),
  };
}

/** Registro do serviço já com as fotos tiradas na obra. */
export async function novoServico(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  let id: string;
  let fotosFalharam = 0;
  try {
    const servico = await criarServico(ator, texto(form, "contratoId"), {
      titulo: texto(form, "titulo"),
      local: texto(form, "local"),
      descricao: texto(form, "descricao"),
    });
    id = servico.id;
    for (const foto of await arquivos(form, "fotos")) {
      try {
        await anexar(ator, id, "FOTO", foto);
      } catch {
        fotosFalharam += 1;
      }
    }
  } catch (erro) {
    return { erro: mensagemDeErro(erro) };
  }
  revalidatePath("/");
  redirect(`/servicos/${id}?novo=1${fotosFalharam ? `&fotosFalharam=${fotosFalharam}` : ""}`);
}

export async function salvarDados(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    await editarServico(ator, id, { titulo: texto(form, "titulo"), local: texto(form, "local"), descricao: texto(form, "descricao") });
    atualizar(id);
  });
}

export async function orcar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    const anexos = await arquivosValidados(form, "calculo");
    await registrarOrcamento(ator, id, dinheiro(form, "valor", "o valor do orçamento"));
    for (const arq of anexos) await anexar(ator, id, "CALCULO", arq);
    atualizar(id);
    return "Orçamento registrado.";
  });
}

export async function aprovar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    await aprovarServico(ator, id, dinheiro(form, "valorFinal", "o valor final"));
    atualizar(id);
    return "Serviço aprovado.";
  });
}

export async function ajustarValorFinal(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    await definirValorFinal(ator, id, dinheiro(form, "valorFinal", "o valor final"));
    atualizar(id);
    return "Valor final atualizado.";
  });
}

export async function autorizar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    const anexos = await arquivosValidados(form, "documento");
    await registrarAutorizacao(ator, id, { data: texto(form, "data"), referencia: texto(form, "referencia") });
    for (const arq of anexos) await anexar(ator, id, "AUTORIZACAO", arq);
    atualizar(id);
    return "Autorização registrada.";
  });
}

export async function cancelar(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    await cancelarServico(ator, id, texto(form, "motivo"));
    atualizar(id);
    return "Serviço cancelado.";
  });
}

export async function novoCusto(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    const anexos = await arquivosValidados(form, "cotacao");
    await adicionarCusto(ator, id, lerCusto(form));
    for (const arq of anexos) await anexar(ator, id, "COTACAO", arq);
    atualizar(id);
    return "Custo lançado.";
  });
}

export async function mudarCusto(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await alterarCusto(ator, texto(form, "itemId"), lerCusto(form));
    atualizar(texto(form, "servicoId"));
    return "Custo atualizado.";
  });
}

export async function aprovarItem(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await aprovarCusto(ator, texto(form, "itemId"));
    atualizar(texto(form, "servicoId"));
  });
}

export async function removerItem(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await removerCusto(ator, texto(form, "itemId"));
    atualizar(texto(form, "servicoId"));
  });
}

export async function enviarAnexos(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  const id = texto(form, "servicoId");
  return executar(async () => {
    // confere todos antes de guardar: ou vão todos, ou nenhum
    const lista = await arquivosValidados(form, "arquivos");
    if (lista.length === 0) return "Escolha pelo menos um arquivo.";
    for (const arq of lista) await anexar(ator, id, texto(form, "tipo"), arq);
    atualizar(id);
    return lista.length === 1 ? "Anexo enviado." : `${lista.length} anexos enviados.`;
  });
}

export async function apagarAnexo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const ator = await exigirUsuario();
  return executar(async () => {
    await removerAnexo(ator, texto(form, "anexoId"));
    atualizar(texto(form, "servicoId"));
  });
}
