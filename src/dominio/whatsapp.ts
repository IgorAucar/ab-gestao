// Regras dos avisos no WhatsApp. Puro e testado.
// Combinado na proposta: o Neto recebe aviso 7 dias antes e 1 dia antes de cada
// vencimento; quando a conta é paga, os avisos param.
import { ErroRegra } from "@/lib/erros";

export type TipoAviso = "SETE_DIAS" | "UM_DIA";

export const NOMES_TIPO_AVISO: Record<TipoAviso, string> = {
  SETE_DIAS: "7 dias antes",
  UM_DIA: "1 dia antes",
};

/**
 * Qual aviso cabe para uma conta que vence daqui a `dias` dias.
 * Se o sistema ficar um dia sem rodar, o aviso sai no dia seguinte, ainda
 * dentro da janela (ex.: conta lançada para daqui a 3 dias recebe o de 7 dias).
 */
export function tipoDeAviso(dias: number): TipoAviso | null {
  if (dias >= 0 && dias <= 1) return "UM_DIA";
  if (dias >= 2 && dias <= 7) return "SETE_DIAS";
  return null;
}

export function textoPrazo(dias: number, vencimentoBR: string): string {
  if (dias === 0) return `hoje (${vencimentoBR})`;
  if (dias === 1) return `amanhã (${vencimentoBR})`;
  return `em ${dias} dias (${vencimentoBR})`;
}

/**
 * Celular brasileiro → formato internacional só com dígitos (5592991234567).
 * Aceita "(92) 99123-4567", "+55 92 99123-4567", "92991234567".
 */
export function normalizarTelefone(texto: string): string {
  let digitos = texto.replace(/\D/g, "");
  // Com "+", o código do país já veio escrito: só aceitamos o do Brasil (55).
  const comCodigoPais = texto.trim().startsWith("+");
  if (!comCodigoPais && (digitos.length === 10 || digitos.length === 11)) digitos = `55${digitos}`;
  if (!/^55\d{10,11}$/.test(digitos)) {
    throw new ErroRegra("Telefone inválido. Use DDD + número, ex.: (92) 99123-4567.");
  }
  return digitos;
}

export function formatarTelefone(digitos: string): string {
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(digitos);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : digitos;
}

/** O WhatsApp recusa variável com quebra de linha, tabulação ou mais de 4 espaços seguidos. */
export function limparParametro(texto: string, maximo = 200): string {
  const limpo = texto.replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  if (!limpo) return "-";
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1)}…` : limpo;
}

/**
 * Variáveis do modelo "lembrete_vencimento", nesta ordem:
 * {{1}} conta, {{2}} contrato, {{3}} valor, {{4}} prazo.
 */
export function parametrosDoAviso(dados: {
  descricao: string;
  contrato: string;
  valorFormatado: string;
  dias: number;
  vencimentoBR: string;
}): string[] {
  return [
    limparParametro(dados.descricao),
    limparParametro(dados.contrato, 60),
    limparParametro(dados.valorFormatado, 30),
    limparParametro(textoPrazo(dados.dias, dados.vencimentoBR), 40),
  ];
}

/** Texto do modelo para cadastrar na Meta (categoria Utilidade, idioma pt_BR). */
export const TEXTO_MODELO =
  "Lembrete AB Gestão: a conta {{1}} do contrato {{2}}, no valor de {{3}}, vence {{4}}. " +
  "Se já foi paga, registre o pagamento no sistema para parar os avisos.";

/** Como a mensagem fica para quem recebe (para mostrar na tela). */
export function previaDaMensagem(parametros: string[]): string {
  return parametros.reduce((texto, p, i) => texto.replace(`{{${i + 1}}}`, p), TEXTO_MODELO);
}
