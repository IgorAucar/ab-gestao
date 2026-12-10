// Rotina dos avisos no WhatsApp: roda várias vezes por dia e nunca repete
// um aviso (um por conta, pessoa e tipo). Conta paga sai da lista sozinha.
// Envio com erro é tentado de novo nas próximas rodadas, até 3 vezes.
import { Prisma, type StatusAviso, type TipoAviso } from "@prisma/client";
import { somarDias } from "@/dominio/calendario";
import { dataDoBanco } from "@/dominio/periodo";
import { exigir, type Ator } from "@/dominio/permissoes";
import { normalizarTelefone, parametrosDoAviso, previaDaMensagem, tipoDeAviso } from "@/dominio/whatsapp";
import { decimalParaCentavos, formatarCentavos } from "@/lib/dinheiro";
import { formatarData, hojeManaus } from "@/lib/datas";
import { prisma } from "@/lib/prisma";
import { canalPadrao, configuracaoWhatsapp, type CanalWhatsapp, type ResultadoEnvio } from "@/lib/whatsapp";
import { garantirPagamentosFixos } from "./equipe";

export const MAX_TENTATIVAS = 3;

export type ResumoRodada = { enviados: number; simulados: number; erros: number; destinatarios: number };

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/** Quem recebe: administradores ativos que cadastraram o WhatsApp e pediram os avisos. */
export async function destinatariosWhatsapp() {
  return prisma.usuario.findMany({
    where: { ativo: true, papel: "ADMIN", avisosWhatsapp: true, whatsapp: { not: null } },
    select: { id: true, nome: true, whatsapp: true },
  });
}

/** Reserva o aviso antes de enviar (a chave única impede envio duplicado). */
async function reservar(despesaId: string, usuarioId: string, tipo: TipoAviso, telefone: string): Promise<string | null> {
  try {
    const novo = await prisma.avisoWhatsapp.create({
      data: { despesaId, usuarioId, tipo, telefone, status: "ENVIANDO" },
    });
    return novo.id;
  } catch (erro) {
    if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro;
  }
  // Já existe: só tenta de novo se deu erro e ainda há tentativas.
  const existente = await prisma.avisoWhatsapp.findUnique({
    where: { despesaId_usuarioId_tipo: { despesaId, usuarioId, tipo } },
  });
  if (!existente || existente.status !== "ERRO" || existente.tentativas >= MAX_TENTATIVAS) return null;
  const r = await prisma.avisoWhatsapp.updateMany({
    where: { id: existente.id, status: "ERRO", tentativas: existente.tentativas },
    data: { status: "ENVIANDO", tentativas: { increment: 1 }, telefone },
  });
  return r.count === 1 ? existente.id : null;
}

async function registrarResultado(id: string, r: ResultadoEnvio) {
  const status: StatusAviso = r.ok ? (r.simulado ? "SIMULADO" : "ENVIADO") : "ERRO";
  await prisma.avisoWhatsapp.update({
    where: { id },
    data: { status, mensagemId: r.ok ? r.mensagemId : null, erro: r.ok ? null : r.erro },
  });
  return status;
}

export async function executarAvisosWhatsapp(
  opcoes: { hoje?: string; canal?: CanalWhatsapp } = {},
): Promise<ResumoRodada> {
  const hoje = opcoes.hoje ?? hojeManaus();
  const canal = opcoes.canal ?? canalPadrao();
  const resumo: ResumoRodada = { enviados: 0, simulados: 0, erros: 0, destinatarios: 0 };

  const destinatarios = await destinatariosWhatsapp();
  resumo.destinatarios = destinatarios.length;
  if (destinatarios.length === 0) return resumo;

  await garantirPagamentosFixos(hoje.slice(0, 7));
  const contas = await prisma.despesa.findMany({
    where: {
      pagoEm: null,
      contrato: { ativo: true },
      vencimento: { gte: new Date(`${hoje}T00:00:00Z`), lte: new Date(`${somarDias(hoje, 7)}T00:00:00Z`) },
    },
    include: { contrato: { select: { nome: true } } },
    orderBy: { vencimento: "asc" },
  });

  for (const conta of contas) {
    const vencimento = dataDoBanco(conta.vencimento)!;
    const dias = diasEntre(hoje, vencimento);
    const tipo = tipoDeAviso(dias);
    if (!tipo) continue;
    const parametros = parametrosDoAviso({
      descricao: conta.descricao,
      contrato: conta.contrato.nome,
      valorFormatado: formatarCentavos(decimalParaCentavos(conta.valor)),
      dias,
      vencimentoBR: formatarData(conta.vencimento, true),
    });

    for (const d of destinatarios) {
      const id = await reservar(conta.id, d.id, tipo, d.whatsapp!);
      if (!id) continue;
      const status = await registrarResultado(id, await canal.enviar({ para: d.whatsapp!, parametros }));
      if (status === "ENVIADO") resumo.enviados += 1;
      else if (status === "SIMULADO") resumo.simulados += 1;
      else resumo.erros += 1;
    }
  }
  return resumo;
}

// ---------- para a tela do ADMIN ----------

export type StatusWhatsapp = {
  configurado: boolean;
  faltando: string[];
  modelo: string;
  idioma: string;
  destinatarios: { id: string; nome: string; whatsapp: string }[];
};

export async function statusWhatsapp(ator: Ator): Promise<StatusWhatsapp> {
  exigir(ator, "usuarios.gerenciar");
  const cfg = configuracaoWhatsapp();
  const destinatarios = await destinatariosWhatsapp();
  return {
    configurado: cfg.configurado,
    faltando: cfg.faltando,
    modelo: cfg.modelo,
    idioma: cfg.idioma,
    destinatarios: destinatarios.map((d) => ({ id: d.id, nome: d.nome, whatsapp: d.whatsapp! })),
  };
}

export async function listarAvisos(ator: Ator, limite = 50) {
  exigir(ator, "usuarios.gerenciar");
  const avisos = await prisma.avisoWhatsapp.findMany({
    include: {
      usuario: { select: { nome: true } },
      despesa: { select: { descricao: true, vencimento: true, valor: true, contrato: { select: { nome: true } } } },
    },
    orderBy: { alteradoEm: "desc" },
    take: limite,
  });
  return avisos.map((a) => ({
    id: a.id,
    tipo: a.tipo,
    status: a.status,
    tentativas: a.tentativas,
    erro: a.erro,
    para: a.usuario.nome,
    conta: a.despesa.descricao,
    contrato: a.despesa.contrato.nome,
    valor: decimalParaCentavos(a.despesa.valor),
    vencimento: dataDoBanco(a.despesa.vencimento)!,
    quando: a.alteradoEm,
  }));
}

/** Mensagem de teste para conferir a configuração (não fica no histórico). */
export async function enviarTesteWhatsapp(ator: Ator, telefone: string, canal: CanalWhatsapp = canalPadrao()) {
  exigir(ator, "usuarios.gerenciar");
  const para = normalizarTelefone(telefone);
  const parametros = parametrosDoAviso({
    descricao: "TESTE do sistema",
    contrato: "AB Gestão",
    valorFormatado: formatarCentavos(100),
    dias: 1,
    vencimentoBR: formatarData(new Date(`${somarDias(hojeManaus(), 1)}T00:00:00Z`), true),
  });
  const resultado = await canal.enviar({ para, parametros });
  return { resultado, previa: previaDaMensagem(parametros) };
}
