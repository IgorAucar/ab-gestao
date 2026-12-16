// Regras dos arquivos enviados (fotos, boletos, notas...). Sem banco e sem tela:
// servem tanto para o campo no navegador quanto para a conferência no servidor.

const MB = 1024 * 1024;

/** Tamanho máximo de cada arquivo. */
export const TAMANHO_MAXIMO = 15 * MB;
/** Soma máxima por envio (o servidor recusa pedidos acima de 50 MB). */
export const TOTAL_POR_ENVIO = 45 * MB;

type Arquivo = { name: string; size: number; lastModified: number };

/**
 * Junta os arquivos recém-escolhidos aos que já estavam no campo (tirar uma
 * foto e depois outra não perde a primeira). O que não couber fica de fora e
 * vira um aviso.
 */
export function juntarArquivos<T extends Arquivo>(atuais: T[], novos: T[]): { lista: T[]; avisos: string[] } {
  const lista = [...atuais];
  const avisos: string[] = [];
  let total = lista.reduce((s, a) => s + a.size, 0);
  for (const novo of novos) {
    const repetido = lista.some(
      (a) => a.name === novo.name && a.size === novo.size && a.lastModified === novo.lastModified,
    );
    if (repetido) continue;
    if (novo.size > TAMANHO_MAXIMO) {
      avisos.push(`"${novo.name}" passa de 15 MB e não foi incluído.`);
    } else if (total + novo.size > TOTAL_POR_ENVIO) {
      avisos.push(`"${novo.name}" não coube: cada envio aceita até 45 MB no total. Mande o restante em outro envio.`);
    } else {
      lista.push(novo);
      total += novo.size;
    }
  }
  return { lista, avisos };
}
