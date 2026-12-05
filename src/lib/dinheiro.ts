// Utilitários de dinheiro.
// Regra do projeto: valores são calculados em CENTAVOS (inteiros) para nunca
// haver erro de arredondamento de ponto flutuante. No banco ficam em
// DECIMAL(14,2).

const formatadorBRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** 123456 -> "R$ 1.234,56" (com espaço comum, não o espaço inseparável do Intl). */
export function formatarCentavos(centavos: number): string {
  if (!Number.isInteger(centavos)) {
    throw new Error(`Valor em centavos precisa ser inteiro: ${centavos}`);
  }
  return formatadorBRL.format(centavos / 100).replace(/ /g, " ");
}

/**
 * Converte o que a pessoa digita em centavos.
 * Aceita "1.234,56", "1234,56", "R$ 1.234,56", "1234", "0,5" e "-10,00".
 */
export function paraCentavos(texto: string): number {
  const limpo = texto.replace(/R\$/i, "").replace(/\s/g, "");
  if (!/^-?\d{1,3}(\.\d{3})*(,\d{1,2})?$|^-?\d+(,\d{1,2})?$/.test(limpo)) {
    throw new Error(`Valor inválido: "${texto}"`);
  }

  const negativo = limpo.startsWith("-");
  const [inteiro, decimal = ""] = limpo.replace("-", "").replace(/\./g, "").split(",");
  const centavos = Number(inteiro) * 100 + Number(decimal.padEnd(2, "0"));

  return negativo ? -centavos : centavos;
}

/** Converte um Decimal do banco (ou string "1234.56") em centavos. */
export function decimalParaCentavos(valor: { toString(): string } | string): number {
  const texto = valor.toString();
  if (!/^-?\d+(\.\d+)?$/.test(texto)) {
    throw new Error(`Decimal inválido: "${texto}"`);
  }
  const negativo = texto.startsWith("-");
  const [inteiro, decimal = ""] = texto.replace("-", "").split(".");
  if (decimal.length > 2 && /[1-9]/.test(decimal.slice(2))) {
    throw new Error(`Decimal com mais de 2 casas: "${texto}"`);
  }
  const centavos = Number(inteiro) * 100 + Number(decimal.slice(0, 2).padEnd(2, "0"));
  return negativo ? -centavos : centavos;
}

/** 123456 -> "1234.56" (texto aceito pelo Prisma em campos Decimal). */
export function centavosParaDecimalTexto(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new Error(`Valor em centavos precisa ser inteiro: ${centavos}`);
  }
  const negativo = centavos < 0;
  const abs = Math.abs(centavos);
  const texto = `${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  return negativo ? `-${texto}` : texto;
}

/** Decimal opcional do banco -> centavos ou null. */
export function centavosOuNulo(valor: { toString(): string } | null | undefined): number | null {
  return valor == null ? null : decimalParaCentavos(valor);
}
