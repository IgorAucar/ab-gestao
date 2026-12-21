// Barras agrupadas mês a mês: recebido x pago (mesmo eixo, em reais).
// Feito com blocos HTML (não SVG esticado) para os textos ficarem sempre no
// tamanho real (12,5 px) no computador e no celular. O detalhe de cada mês vem
// no title; a tabela mês a mês fica logo abaixo (leitura sem depender de cor).
// No celular a linha rola de lado e já abre mostrando os meses mais recentes.
import { formatarCentavos } from "@/lib/dinheiro";

type Mes = { mes: string; nome: string; recebido: number; pago: number };

function abreviar(centavos: number): string {
  const reais = centavos / 100;
  if (Math.abs(reais) >= 1_000_000) return `R$ ${(reais / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (Math.abs(reais) >= 1_000) return `R$ ${(reais / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return `R$ ${reais.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

/** Topo do eixo num número "redondo". */
function topoEixo(maximo: number): number {
  if (maximo <= 0) return 100000; // R$ 1.000
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * potencia >= maximo) return m * potencia;
  return 10 * potencia;
}

const LINHAS = [0, 0.25, 0.5, 0.75, 1];

/** Altura da barra como variável CSS (valor do dado, não estilo solto). */
function altura(valor: number, topo: number) {
  return { "--altura": `${Math.max(0, Math.min(100, (valor / topo) * 100))}%` } as React.CSSProperties;
}

export function GraficoMeses({ meses }: { meses: Mes[] }) {
  const topo = topoEixo(Math.max(0, ...meses.flatMap((m) => [m.recebido, m.pago])));
  // Ordem invertida + "row-reverse" no CSS: na tela fica do mais antigo ao mais
  // novo, e a rolagem do celular começa no mês mais recente.
  const recentesPrimeiro = [...meses].reverse();

  return (
    <figure className="grafico">
      <div className="legenda" aria-hidden="true">
        <span>
          <i className="chip chip-recebido" /> Recebido
        </span>
        <span>
          <i className="chip chip-pago" /> Pago
        </span>
      </div>
      <div className="grafico-area" role="img" aria-label="Recebido e pago por mês. Os valores estão na tabela mês a mês.">
        <div className="grafico-eixo" aria-hidden="true">
          {LINHAS.map((f) => (
            <span key={f} className={`grafico-eixo-rotulo grafico-nivel-${f * 100}`}>
              {abreviar(topo * f)}
            </span>
          ))}
        </div>
        <div className="grafico-rolagem">
          <div className="grafico-meses">
            <div className="grafico-linhas" aria-hidden="true">
              {LINHAS.map((f) => (
                <span key={f} className={`grafico-linha grafico-nivel-${f * 100}`} />
              ))}
            </div>
            {recentesPrimeiro.map((m) => (
              <div
                key={m.mes}
                className="grafico-mes"
                title={`${m.nome}\nRecebido: ${formatarCentavos(m.recebido)}\nPago: ${formatarCentavos(m.pago)}\nLucro no caixa: ${formatarCentavos(m.recebido - m.pago)}`}
              >
                <div className="grafico-barras">
                  <span className="barra-recebido" style={altura(m.recebido, topo)} />
                  <span className="barra-pago" style={altura(m.pago, topo)} />
                </div>
                <span className="grafico-mes-nome">{m.nome.replace(/^([^/]{3})[^/]*\/\d{2}(\d{2})$/, "$1/$2")}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
