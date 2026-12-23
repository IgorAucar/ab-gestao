import type { Despesa } from "@prisma/client";
import { situacaoDaConta } from "@/dominio/financeiro";
import { dataDoBanco } from "@/dominio/periodo";
import { decimalParaCentavos } from "@/lib/dinheiro";

/** Para o custo do serviço, vale o pago quando disponível e o previsto enquanto a conta está aberta. */
export function custoDaConta(d: Pick<Despesa, "valor" | "valorPago" | "pagoEm" | "itemCustoId">) {
  const valor = d.pagoEm && d.valorPago ? d.valorPago : d.valor;
  return { valor: decimalParaCentavos(valor), itemCustoId: d.itemCustoId };
}

export function datasDaConta(d: Pick<Despesa, "vencimento" | "pagoEm">, hoje: string) {
  const vencimento = dataDoBanco(d.vencimento)!;
  const pagoEm = dataDoBanco(d.pagoEm);
  return { vencimento, pagoEm, situacao: situacaoDaConta({ vencimento, pagoEm }, hoje) };
}
