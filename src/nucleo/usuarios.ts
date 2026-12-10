// Cadastro de usuários (só o ADMIN).
import { Prisma } from "@prisma/client";
import { exigir, type Ator, type Papel } from "@/dominio/permissoes";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { gerarHashSenha, validarForcaSenha } from "@/lib/senha";
import { normalizarTelefone } from "@/dominio/whatsapp";
import { normalizarEmail } from "./auth";

const PAPEIS: Papel[] = ["ADMIN", "OPERACIONAL", "ORCAMENTO", "RH"];

const camposPublicos = {
  id: true,
  nome: true,
  email: true,
  papel: true,
  ativo: true,
  whatsapp: true,
  avisosWhatsapp: true,
  criadoEm: true,
} satisfies Prisma.UsuarioSelect;

/** Campo vazio = sem WhatsApp. */
function lerWhatsapp(texto: string | undefined): string | null {
  return texto?.trim() ? normalizarTelefone(texto) : null;
}

export async function listarUsuarios(ator: Ator) {
  exigir(ator, "usuarios.gerenciar");
  return prisma.usuario.findMany({ select: camposPublicos, orderBy: { nome: "asc" } });
}

export async function criarUsuario(
  ator: Ator,
  dados: { nome: string; email: string; papel: string; senha: string; whatsapp?: string; avisosWhatsapp?: boolean },
) {
  exigir(ator, "usuarios.gerenciar");
  const nome = dados.nome.trim();
  const email = normalizarEmail(dados.email);
  if (!nome) throw new ErroRegra("Informe o nome.");
  if (!email.includes("@")) throw new ErroRegra("Informe um e-mail válido.");
  if (!PAPEIS.includes(dados.papel as Papel)) throw new ErroRegra("Perfil inválido.");
  const erroSenha = validarForcaSenha(dados.senha);
  if (erroSenha) throw new ErroRegra(erroSenha);

  try {
    return await prisma.usuario.create({
      data: {
        nome,
        email,
        papel: dados.papel as Papel,
        senhaHash: await gerarHashSenha(dados.senha),
        whatsapp: lerWhatsapp(dados.whatsapp),
        avisosWhatsapp: Boolean(dados.avisosWhatsapp),
      },
      select: camposPublicos,
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") {
      throw new ErroRegra("Já existe um usuário com esse e-mail.");
    }
    throw erro;
  }
}

export async function alterarUsuario(
  ator: Ator,
  id: string,
  dados: { papel?: string; ativo?: boolean; novaSenha?: string; whatsapp?: string; avisosWhatsapp?: boolean },
) {
  exigir(ator, "usuarios.gerenciar");
  const alvo = await prisma.usuario.findUnique({ where: { id } });
  if (!alvo) throw new ErroNaoEncontrado("Usuário");

  if (id === ator.id && (dados.ativo === false || (dados.papel && dados.papel !== "ADMIN"))) {
    throw new ErroRegra("Você não pode desativar nem tirar o perfil de administrador de si mesmo.");
  }
  if (dados.papel !== undefined && !PAPEIS.includes(dados.papel as Papel)) {
    throw new ErroRegra("Perfil inválido.");
  }

  const data: Prisma.UsuarioUpdateInput = {};
  if (dados.papel !== undefined) data.papel = dados.papel as Papel;
  if (dados.ativo !== undefined) data.ativo = dados.ativo;
  if (dados.whatsapp !== undefined) data.whatsapp = lerWhatsapp(dados.whatsapp);
  if (dados.avisosWhatsapp !== undefined) data.avisosWhatsapp = dados.avisosWhatsapp;
  if (dados.novaSenha) {
    const erroSenha = validarForcaSenha(dados.novaSenha);
    if (erroSenha) throw new ErroRegra(erroSenha);
    data.senhaHash = await gerarHashSenha(dados.novaSenha);
  }

  return prisma.$transaction(async (tx) => {
    const atualizado = await tx.usuario.update({ where: { id }, data, select: camposPublicos });
    // Desativou ou trocou a senha: derruba as sessões abertas dessa pessoa.
    if (dados.ativo === false || dados.novaSenha) {
      await tx.sessao.deleteMany({ where: { usuarioId: id } });
    }
    return atualizado;
  });
}
