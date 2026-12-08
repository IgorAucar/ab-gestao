import Link from "next/link";
import { Etiqueta, Valor } from "@/componentes/ui";
import { COR_SITUACAO } from "@/dominio/financeiro";
import { formatarData } from "@/lib/datas";
import type { GrupoLembretes } from "@/nucleo/lembretes";

export function ListaLembretes({ grupos, comLinks }: { grupos: GrupoLembretes[]; comLinks: boolean }) {
  if (grupos.length === 0) return <p className="suave">Nenhum vencimento nos próximos 7 dias.</p>;
  return (
    <>
      {grupos.map((g) => (
        <div key={g.situacao} className="grupo-pendencia">
          <h3>
            <Etiqueta cor={COR_SITUACAO[g.situacao]}>{g.itens.length}</Etiqueta> {g.titulo}
          </h3>
          <ul className="lista-simples">
            {g.itens.map((i) => (
              <li key={i.id} className="lembrete">
                <span>
                  {comLinks ? (
                    <Link href={`/contratos/${i.contrato.id}/contas`}>{i.descricao}</Link>
                  ) : (
                    i.descricao
                  )}{" "}
                  <span className="suave">
                    · {i.contrato.nome} · vence {formatarData(new Date(`${i.vencimento}T00:00:00Z`), true)}
                  </span>
                </span>
                <strong>
                  <Valor centavos={i.valor} />
                </strong>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}
