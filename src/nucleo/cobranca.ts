// Depois de fechar a medição (a nota é emitida fora do sistema):
// 1. Neto envia o valor final à empresa responsável pela nota.
// 2. A empresa emite a nota e devolve; Neto guarda a nota no sistema.
// 3. Neto registra o valor recebido.
import { exigir, type Ator } from "@/dominio/permissoes";
import { centavosParaDecimalTexto, decimalParaCentavos, formatarCentavos } from "@/lib/dinheiro";
import { hojeManaus } from "@/lib/datas";
import { ErroNaoEncontrado, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { lerDataTexto } from "./despesas";

async function fechada(medicaoId: string) {
  const m = await prisma.medicao.findUnique({ where: { id: medicaoId } });
  if (!m) throw new ErroNaoEncontrado("Medição");
  if (m.status !== "FECHADA") throw new ErroRegra("Feche a medição antes de cuidar da nota e do recebimento.");
  return m;
}

function dataPassada(texto: string, oQue: string): Date {
  const data = lerDataTexto(texto, oQue);
  if (texto > hojeManaus()) throw new ErroRegra(`A ${oQue} não pode ser no futuro.`);
  return data;
}

export async function registrarEnvioDoValor(ator: Ator, medicaoId: string, data: string) {
  exigir(ator, "financeiro.gerenciar");
  const m = await fechada(medicaoId);
  const valorEnviadoEm = dataPassada(data, "data do envio");
  if (m.notaData && valorEnviadoEm > m.notaData) {
    throw new ErroRegra("A data do envio não pode ser depois da data da nota.");
  }
  return prisma.medicao.update({ where: { id: medicaoId }, data: { valorEnviadoEm } });
}

export async function registrarNota(ator: Ator, medicaoId: string, dados: { numero: string; data: string }) {
  exigir(ator, "financeiro.gerenciar");
  const m = await fechada(medicaoId);
  const numero = dados.numero.trim();
  if (!numero) throw new ErroRegra("Informe o número da nota.");
  const notaData = dataPassada(dados.data, "data da nota");
  if (m.valorEnviadoEm && notaData < m.valorEnviadoEm) {
    throw new ErroRegra("A data da nota não pode ser antes do envio do valor à empresa da nota.");
  }
  if (m.recebidoEm && notaData > m.recebidoEm) {
    throw new ErroRegra("A data da nota não pode ser depois do recebimento. Corrija o recebimento antes.");
  }
  return prisma.medicao.update({
    where: { id: medicaoId },
    // Se o envio não foi marcado, a nota prova que ele aconteceu.
    data: { notaNumero: numero, notaData, valorEnviadoEm: m.valorEnviadoEm ?? notaData },
  });
}

export async function registrarRecebimento(
  ator: Ator,
  medicaoId: string,
  dados: { valorCentavos: number; data: string },
) {
  exigir(ator, "financeiro.gerenciar");
  const m = await fechada(medicaoId);
  if (!m.notaData) throw new ErroRegra("Registre a nota antes do recebimento.");
  if (!Number.isInteger(dados.valorCentavos) || dados.valorCentavos <= 0) {
    throw new ErroRegra("O valor recebido precisa ser maior que zero.");
  }
  const total = m.valorTotal ? decimalParaCentavos(m.valorTotal) : 0;
  if (dados.valorCentavos > total) {
    throw new ErroRegra(`O valor recebido não pode passar do total da medição (${formatarCentavos(total)}).`);
  }
  const recebidoEm = dataPassada(dados.data, "data do recebimento");
  if (recebidoEm < m.notaData) throw new ErroRegra("A data do recebimento não pode ser antes da data da nota.");
  return prisma.medicao.update({
    where: { id: medicaoId },
    data: { valorRecebido: centavosParaDecimalTexto(dados.valorCentavos), recebidoEm },
  });
}

export async function desfazerRecebimento(ator: Ator, medicaoId: string) {
  exigir(ator, "financeiro.gerenciar");
  await fechada(medicaoId);
  return prisma.medicao.update({ where: { id: medicaoId }, data: { valorRecebido: null, recebidoEm: null } });
}
