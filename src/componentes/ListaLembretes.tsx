import Link from "next/link";
import { Contagem, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { COR_SITUACAO } from "@/dominio/financeiro";
import type { GrupoLembretes } from "@/nucleo/lembretes";

export function ListaLembretes({
  grupos,
  comLinks,
  mostrarContrato = true,
  paginaPorGrupo = {},
  porPagina = 50,
}: {
  grupos: GrupoLembretes[];
  comLinks: boolean;
  mostrarContrato?: boolean;
  paginaPorGrupo?: Record<string, string | string[] | undefined>;
  porPagina?: number;
}) {
  if (grupos.length === 0) {
    return (
      <Vazio titulo="Nada vencendo nos próximos 7 dias.">
        Os avisos aparecem aqui 7 dias antes do vencimento e somem depois do pagamento.
      </Vazio>
    );
  }
  return (
    <>
      {grupos.map((g) => {
        const cor = COR_SITUACAO[g.situacao];
        const paginas = Math.ceil(g.itens.length / porPagina);
        const atual = Math.min(paginas, Math.max(1, Math.floor(Number(paginaPorGrupo[g.situacao])) || 1));
        const inicio = (atual - 1) * porPagina;
        const link = (pagina: number) => `/lembretes?${g.situacao}=${pagina}#${g.situacao}`;
        return (
          <div key={g.situacao} id={g.situacao} className="grupo">
            <h3 className="grupo-titulo">
              <Contagem cor={cor} n={g.itens.length} /> {g.titulo}
            </h3>
            <ul className="lista">
              {g.itens.slice(inicio, inicio + porPagina).map((i) => {
                const titulo = <span className="linha-titulo">{i.descricao}</span>;
                const conteudo = (
                  <>
                    <span>
                      {titulo}
                      <span className="linha-sub">
                        <span>{g.situacao === "ATRASADA" ? "venceu em" : "vence em"} {dataCurta(i.vencimento)}</span>
                        {mostrarContrato && <span>{i.contrato.nome}</span>}
                      </span>
                    </span>
                    <span className="linha-valor">
                      <Valor centavos={i.valor} />
                    </span>
                  </>
                );
                return (
                  <li key={i.id} className={`lembrete com-marca marca-${cor}`}>
                    {comLinks ? (
                      <Link href={`/contratos/${i.contrato.id}/contas?conta=${i.id}#conta-${i.id}`} className="linha">
                        {conteudo}
                      </Link>
                    ) : (
                      <div className="linha">
                        {conteudo}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {paginas > 1 && (
              <nav className="acoes-linha" aria-label={g.titulo}>
                {atual > 1 && <Link className="botao botao-secundario" href={link(atual - 1)}>Anterior</Link>}
                <span>{atual} de {paginas}</span>
                {atual < paginas && <Link className="botao botao-secundario" href={link(atual + 1)}>Próxima</Link>}
              </nav>
            )}
          </div>
        );
      })}
    </>
  );
}
