// Como as fotos e os documentos do serviço aparecem na tela: um grupo por
// assunto e, dentro dele, o que cada pessoa mandou de uma vez.

export const ASSUNTOS = [
  { titulo: "Fotos do local", tipos: ["FOTO"] },
  { titulo: "Cotações e propostas", tipos: ["COTACAO", "PROPOSTA"] },
  { titulo: "Cálculo do orçamento", tipos: ["CALCULO"] },
  { titulo: "Autorização da fiscal", tipos: ["AUTORIZACAO"] },
] as const;

const OUTROS = "Outros documentos";
/** Arquivos da mesma pessoa com até 10 minutos entre um e outro contam como um envio só. */
const MESMO_ENVIO_MS = 10 * 60 * 1000;

type Item = { tipo: string; enviadoPorId: string; enviadoPor: string; criadoEm: Date };

export type Envio<T> = { enviadoPor: string; quando: Date; itens: T[] };
export type GrupoAnexos<T> = { titulo: string; total: number; envios: Envio<T>[] };

/** Recebe os anexos do mais novo para o mais antigo e mantém essa ordem. */
export function agruparAnexos<T extends Item>(anexos: T[]): GrupoAnexos<T>[] {
  const assuntoDe = (tipo: string) => ASSUNTOS.find((a) => (a.tipos as readonly string[]).includes(tipo))?.titulo ?? OUTROS;
  return [...ASSUNTOS.map((a) => a.titulo), OUTROS]
    .map((titulo) => {
      const doAssunto = anexos.filter((a) => assuntoDe(a.tipo) === titulo);
      const envios: Envio<T>[] = [];
      for (const anexo of doAssunto) {
        const atual = envios.at(-1);
        const anterior = atual?.itens.at(-1);
        if (
          atual &&
          anterior?.enviadoPorId === anexo.enviadoPorId &&
          Math.abs(anterior.criadoEm.getTime() - anexo.criadoEm.getTime()) <= MESMO_ENVIO_MS
        ) {
          atual.itens.push(anexo);
        } else {
          envios.push({ enviadoPor: anexo.enviadoPor, quando: anexo.criadoEm, itens: [anexo] });
        }
      }
      return { titulo, total: doAssunto.length, envios };
    })
    .filter((g) => g.total > 0);
}
