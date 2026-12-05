// Regras da medição (cobrança do mês) e do saldo do contrato. Puro.
import { formatarCentavos } from "@/lib/dinheiro";
import { ErroRegra } from "@/lib/erros";

/**
 * Saldo do contrato = limite − soma das medições FECHADAS.
 * Medição aberta (em montagem) não mexe no saldo.
 */
export function calcularSaldo(limite: number, totaisFechados: number[]): number {
  return totaisFechados.reduce((saldo, total) => saldo - total, limite);
}

export function validarReferencia(referencia: string): string {
  const ref = referencia.trim();
  const m = /^(\d{4})-(\d{2})$/.exec(ref);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) {
    throw new ErroRegra("Mês de referência inválido. Use o formato AAAA-MM (ex.: 2026-12).");
  }
  return ref;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export function nomeReferencia(referencia: string): string {
  const [ano, mes] = referencia.split("-");
  return `${MESES[Number(mes) - 1] ?? mes}/${ano}`;
}

export type ServicoNaMedicao = { numero: number; status: string; valorFinal: number | null };

export function somarMedicao(servicos: ServicoNaMedicao[]): number {
  return servicos.reduce((soma, s) => soma + (s.valorFinal ?? 0), 0);
}

/** Tudo que precisa ser verdade para fechar a medição. */
export function validarFechamento(dados: { saldo: number; servicos: ServicoNaMedicao[] }): number {
  if (dados.servicos.length === 0) throw new ErroRegra("A medição não tem nenhum serviço.");

  for (const s of dados.servicos) {
    if (s.status !== "AUTORIZADO") {
      throw new ErroRegra(`O serviço nº ${s.numero} não está autorizado e não pode ser cobrado.`);
    }
    if (s.valorFinal == null || s.valorFinal <= 0) {
      throw new ErroRegra(`O serviço nº ${s.numero} está sem valor final.`);
    }
  }

  const total = somarMedicao(dados.servicos);
  if (total > dados.saldo) {
    throw new ErroRegra(
      `A medição soma ${formatarCentavos(total)}, mas o saldo do contrato é ${formatarCentavos(dados.saldo)}. ` +
        "Não é possível cobrar acima do limite.",
    );
  }
  return total;
}
