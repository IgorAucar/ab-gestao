import Link from "next/link";
import { Contagem, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { COR_SITUACAO } from "@/dominio/financeiro";
import type { GrupoLembretes } from "@/nucleo/lembretes";

export function ListaLembretes({
  grupos,
  comLinks,
  mostrarContrato = true,
}: {
  grupos: GrupoLembretes[];
  comLinks: boolean;
  mostrarContrato?: boolean;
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
        return (
          <div key={g.situacao} className="grupo">
            <h3 className="grupo-titulo">
              <Contagem cor={cor} n={g.itens.length} /> {g.titulo}
            </h3>
            <ul className="lista">
              {g.itens.map((i) => {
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
          </div>
        );
      })}
    </>
  );
}
