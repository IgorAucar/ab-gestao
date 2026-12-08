// Anexos da ficha do serviço (fotos, cotações, cálculo, autorização...).
import type { TipoAnexo } from "@prisma/client";
import { exigir, pode, type Ator } from "@/dominio/permissoes";
import { apagarArquivo, lerArquivo, salvarArquivo, validarArquivo } from "@/lib/armazenamento";
import { ErroNaoEncontrado, ErroPermissao, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { registrarHistorico } from "./servicos";

export const NOMES_TIPO_ANEXO: Record<TipoAnexo, string> = {
  FOTO: "Foto do local",
  COTACAO: "Cotação de loja",
  CALCULO: "Cálculo do orçamento",
  AUTORIZACAO: "Autorização da fiscal",
  PROPOSTA: "Proposta",
  BOLETO: "Boleto",
  COMPROVANTE: "Comprovante de pagamento",
  NOTA_FISCAL: "Nota fiscal",
  OUTRO: "Outro",
};

const TIPOS = Object.keys(NOMES_TIPO_ANEXO) as TipoAnexo[];

export type ArquivoRecebido = { nome: string; mime: string; conteudo: Buffer };

function limparNome(nome: string): string {
  const base = nome.split(/[\\/]/).pop()?.trim() ?? "";
  return (base || "arquivo").slice(0, 200);
}

export async function anexar(ator: Ator, servicoId: string, tipo: string, arquivo: ArquivoRecebido) {
  exigir(ator, "servicos.anexar");
  if (!TIPOS.includes(tipo as TipoAnexo)) throw new ErroRegra("Tipo de anexo inválido.");
  validarArquivo(arquivo.mime, arquivo.conteudo.length);

  const servico = await prisma.servico.findUnique({ where: { id: servicoId }, select: { status: true } });
  if (!servico) throw new ErroNaoEncontrado("Serviço");
  if (servico.status === "CANCELADO") throw new ErroRegra("Não é possível anexar em um serviço cancelado.");

  const chave = await salvarArquivo(arquivo.conteudo, arquivo.mime);
  const nomeOriginal = limparNome(arquivo.nome);
  try {
    return await prisma.$transaction(async (tx) => {
      const anexo = await tx.anexo.create({
        data: {
          servicoId,
          tipo: tipo as TipoAnexo,
          nomeOriginal,
          chave,
          mime: arquivo.mime,
          tamanho: arquivo.conteudo.length,
          enviadoPorId: ator.id,
        },
      });
      await registrarHistorico(tx, servicoId, ator.id, "Anexo enviado", `${NOMES_TIPO_ANEXO[tipo as TipoAnexo]}: ${nomeOriginal}`);
      return anexo;
    });
  } catch (erro) {
    await apagarArquivo(chave);
    throw erro;
  }
}

/** Anexo de conta a pagar (boleto, comprovante) ou de medição (nota fiscal). Só ADMIN. */
export async function anexarFinanceiro(
  ator: Ator,
  alvo: { despesaId: string } | { medicaoId: string },
  tipo: string,
  arquivo: ArquivoRecebido,
) {
  exigir(ator, "financeiro.gerenciar");
  if (!TIPOS.includes(tipo as TipoAnexo)) throw new ErroRegra("Tipo de anexo inválido.");
  validarArquivo(arquivo.mime, arquivo.conteudo.length);
  if ("despesaId" in alvo) {
    if (!(await prisma.despesa.findUnique({ where: { id: alvo.despesaId }, select: { id: true } }))) {
      throw new ErroNaoEncontrado("Conta");
    }
  } else if (!(await prisma.medicao.findUnique({ where: { id: alvo.medicaoId }, select: { id: true } }))) {
    throw new ErroNaoEncontrado("Medição");
  }

  const chave = await salvarArquivo(arquivo.conteudo, arquivo.mime);
  try {
    return await prisma.anexo.create({
      data: {
        ...alvo,
        tipo: tipo as TipoAnexo,
        nomeOriginal: limparNome(arquivo.nome),
        chave,
        mime: arquivo.mime,
        tamanho: arquivo.conteudo.length,
        enviadoPorId: ator.id,
      },
    });
  } catch (erro) {
    await apagarArquivo(chave);
    throw erro;
  }
}

export async function obterArquivoDoAnexo(ator: Ator, anexoId: string) {
  const anexo = await prisma.anexo.findUnique({ where: { id: anexoId } });
  if (!anexo) throw new ErroNaoEncontrado("Anexo");
  // Anexo de serviço: quem vê serviços. Boleto, comprovante e nota: só o financeiro.
  exigir(ator, anexo.servicoId ? "servicos.ver" : "financeiro.gerenciar");
  return { nome: anexo.nomeOriginal, mime: anexo.mime, conteudo: await lerArquivo(anexo.chave) };
}

/** Quem enviou ou o ADMIN pode apagar. */
export async function removerAnexo(ator: Ator, anexoId: string) {
  const anexo = await prisma.anexo.findUnique({ where: { id: anexoId } });
  if (!anexo) throw new ErroNaoEncontrado("Anexo");
  if (!anexo.servicoId) {
    exigir(ator, "financeiro.gerenciar");
    await prisma.anexo.delete({ where: { id: anexoId } });
    await apagarArquivo(anexo.chave);
    return;
  }
  const servicoId = anexo.servicoId;
  exigir(ator, "servicos.anexar");
  if (anexo.enviadoPorId !== ator.id && !pode(ator.papel, "servicos.aprovar")) {
    throw new ErroPermissao("Só quem enviou ou o administrador pode apagar este anexo.");
  }
  await prisma.$transaction(async (tx) => {
    await tx.anexo.delete({ where: { id: anexoId } });
    await registrarHistorico(tx, servicoId, ator.id, "Anexo apagado", anexo.nomeOriginal);
  });
  await apagarArquivo(anexo.chave);
}
