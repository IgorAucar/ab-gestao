// Rotina dos avisos no WhatsApp: roda várias vezes por dia e nunca repete
// um aviso (um por conta, pessoa, tipo e vencimento). Conta paga sai da lista sozinha.
// Envio recusado é tentado de novo nas próximas rodadas, até 3 vezes. Sem conexão
// a mensagem nem saiu: continua tentando, sem gastar tentativa.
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
async function reservar(despesaId: string, usuarioId: string, tipo: TipoAviso, telefone: string, vencimento: Date, simulacao: boolean) {
  const chave = { despesaId, usuarioId, tipo, vencimento, simulacao };
  try {
    const novo = await prisma.avisoWhatsapp.create({
      data: { ...chave, telefone, status: "RESERVADO" },
    });
    return { id: novo.id, tentativas: novo.tentativas };
  } catch (erro) {
    if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro;
  }
  // Já existe: só tenta de novo se deu erro e ainda há tentativas.
  const existente = await prisma.avisoWhatsapp.findUnique({
    where: { despesaId_usuarioId_tipo_vencimento_simulacao: chave },
  });
  if (!existente || existente.status !== "ERRO" || existente.tentativas >= MAX_TENTATIVAS) return null;
  const r = await prisma.avisoWhatsapp.updateMany({
    where: { id: existente.id, status: "ERRO", tentativas: existente.tentativas },
    data: { status: "RESERVADO", tentativas: { increment: 1 }, telefone, erro: null },
  });
  return r.count === 1 ? { id: existente.id, tentativas: existente.tentativas + 1 } : null;
}

async function registrarResultado(reserva: { id: string; tentativas: number }, r: ResultadoEnvio) {
  const status: StatusAviso = r.ok ? (r.simulado ? "SIMULADO" : "ENVIADO") : r.semConfirmacao ? "CONFERIR" : "ERRO";
  // Uma resposta atrasada não pode sobrescrever o resultado da tentativa seguinte.
  const salvo = await prisma.avisoWhatsapp.updateMany({
    where: { ...reserva, status: "ENVIANDO" },
    data: { status, mensagemId: r.ok ? r.mensagemId : null, erro: r.ok ? null : r.erro,
      ...(!r.ok && r.naoSaiu && { tentativas: { decrement: 1 } }) },
  });
  return salvo.count ? status : null;
}

export async function executarAvisosWhatsapp(
  opcoes: { hoje?: string; canal?: CanalWhatsapp } = {},
): Promise<ResumoRodada> {
  const hoje = opcoes.hoje ?? hojeManaus();
  const canal = opcoes.canal ?? canalPadrao();
  const resumo: ResumoRodada = { enviados: 0, simulados: 0, erros: 0, destinatarios: 0 };

  // Só a reserva anterior à chamada externa pode voltar à fila automaticamente.
  const parada = { lt: new Date(Date.now() - 5 * 60_000) };
  await prisma.avisoWhatsapp.updateMany({
    where: { status: "RESERVADO", alteradoEm: parada },
    data: { status: "ERRO", erro: "Interrompido antes do envio." },
  });
  await prisma.avisoWhatsapp.updateMany({
    where: { status: "ENVIANDO", alteradoEm: parada },
    data: { status: "CONFERIR", erro: "Envio interrompido sem confirmação." },
  });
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
    select: { id: true, vencimento: true },
    orderBy: { vencimento: "asc" },
  });

  for (const conta of contas) {
    const vencimento = dataDoBanco(conta.vencimento)!;
    const dias = diasEntre(hoje, vencimento);
    const tipo = tipoDeAviso(dias);
    if (!tipo) continue;
    for (const d of destinatarios) {
      const aberta = { id: conta.id, vencimento: conta.vencimento, pagoEm: null, contrato: { ativo: true } };
      const atual = await prisma.despesa.findFirst({
        where: aberta, include: { contrato: { select: { nome: true } } },
      });
      if (!atual) break;
      const parametros = parametrosDoAviso({
        descricao: atual.descricao,
        contrato: atual.contrato.nome,
        valorFormatado: formatarCentavos(decimalParaCentavos(atual.valor)),
        dias,
        vencimentoBR: formatarData(atual.vencimento, true),
      });
      const reserva = await reservar(conta.id, d.id, tipo, d.whatsapp!, conta.vencimento, canal.simulado);
      if (!reserva) continue;
      const reservado = { ...reserva, status: "RESERVADO" as const };
      const inicio = await prisma.avisoWhatsapp.updateMany({
        where: {
          ...reservado, despesa: { ...aberta, valor: atual.valor, descricao: atual.descricao },
          usuario: { ativo: true, papel: "ADMIN", avisosWhatsapp: true, whatsapp: d.whatsapp },
        },
        data: { status: "ENVIANDO" },
      });
      if (!inicio.count) {
        await prisma.avisoWhatsapp.deleteMany({ where: reservado });
        continue;
      }
      let resultado: ResultadoEnvio;
      try {
        resultado = await canal.enviar({ para: d.whatsapp!, parametros });
      } catch {
        resultado = { ok: false, semConfirmacao: true, erro: "Envio interrompido sem confirmação." };
      }
      const status = await registrarResultado(reserva, resultado);
      if (!status) continue;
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
      despesa: { select: { descricao: true, valor: true, contrato: { select: { nome: true } } } },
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
    vencimento: dataDoBanco(a.vencimento)!,
    quando: a.alteradoEm,
  }));
}

/**
 * Avisos que o sistema não vai mandar de novo e talvez não tenham chegado.
 * Saem da conta quando ela é paga ou vence (aí aparece como atrasada).
 */
export async function contarAvisosParaConferir(ator: Ator, hoje = hojeManaus()): Promise<number> {
  exigir(ator, "usuarios.gerenciar");
  return prisma.avisoWhatsapp.count({
    where: {
      simulacao: false,
      vencimento: { gte: new Date(`${hoje}T00:00:00Z`) },
      despesa: { pagoEm: null, contrato: { ativo: true } },
      OR: [{ status: "CONFERIR" }, { status: "ERRO", tentativas: { gte: MAX_TENTATIVAS } }],
    },
  });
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
