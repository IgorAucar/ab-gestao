import { History } from "lucide-react";
import { Secao } from "@/componentes/ui";
import { formatarDataHora } from "@/lib/datas";
import type { ServicoDTO } from "@/nucleo/servicos";

export function HistoricoServico({ historico }: { historico: ServicoDTO["historico"] }) {
  return (
    <Secao titulo="Histórico" icone={<History aria-hidden="true" />}>
      <ol className="historico esp-dentro-acima-3">
        {historico.map((h) => (
          <li key={h.id}>
            <time>{formatarDataHora(h.criadoEm)}</time>
            <span>
              <strong>{h.usuario}</strong>: {h.acao}
            </span>
            {h.detalhe && <span className="suave">{h.detalhe}</span>}
          </li>
        ))}
      </ol>
    </Secao>
  );
}
