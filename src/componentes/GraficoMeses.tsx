// Barras agrupadas mês a mês: recebido x pago (mesmo eixo, em reais).
// SVG desenhado no servidor; o tooltip de cada barra vem do <title>.
// A tabela mês a mês fica logo abaixo (leitura sem depender de cor).
import { formatarCentavos } from "@/lib/dinheiro";

type Mes = { mes: string; nome: string; recebido: number; pago: number };

const L = 640;
const A = 220;
const ESQ = 64;
const BASE = A - 28;
const TOPO = 12;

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

/** Barra com só o topo arredondado (4px), presa na linha de base. */
function barra(x: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  const y = BASE - h;
  return `M${x},${BASE}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${BASE}Z`;
}

export function GraficoMeses({ meses }: { meses: Mes[] }) {
  const topo = topoEixo(Math.max(0, ...meses.flatMap((m) => [m.recebido, m.pago])));
  const escala = (v: number) => (v / topo) * (BASE - TOPO);
  const largura = (L - ESQ - 8) / Math.max(1, meses.length);
  const barraW = Math.max(4, Math.min(22, (largura - 10) / 2));
  const linhas = [0, 0.25, 0.5, 0.75, 1];

  return (
    <figure className="grafico">
      <div className="legenda" aria-hidden="true">
        <span><i className="chip chip-recebido" /> Recebido</span>
        <span><i className="chip chip-pago" /> Pago</span>
      </div>
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Recebido e pago por mês">
        {linhas.map((f) => {
          const y = BASE - f * (BASE - TOPO);
          return (
            <g key={f}>
              <line x1={ESQ} x2={L - 4} y1={y} y2={y} className={f === 0 ? "eixo" : "grade"} />
              <text x={ESQ - 6} y={y + 4} className="rotulo-eixo" textAnchor="end">
                {abreviar(topo * f)}
              </text>
            </g>
          );
        })}
        {meses.map((m, i) => {
          const centro = ESQ + largura * i + largura / 2;
          const x1 = centro - barraW - 1; // 2px de folga entre as barras
          const x2 = centro + 1;
          return (
            <g key={m.mes}>
              <path d={barra(x1, barraW, escala(m.recebido))} className="barra-recebido">
                <title>{`${m.nome} · recebido ${formatarCentavos(m.recebido)}`}</title>
              </path>
              <path d={barra(x2, barraW, escala(m.pago))} className="barra-pago">
                <title>{`${m.nome} · pago ${formatarCentavos(m.pago)}`}</title>
              </path>
              {/* área de toque maior que a barra */}
              <rect x={centro - largura / 2} y={TOPO} width={largura} height={BASE - TOPO} className="alvo">
                <title>{`${m.nome}\nRecebido: ${formatarCentavos(m.recebido)}\nPago: ${formatarCentavos(m.pago)}\nLucro no caixa: ${formatarCentavos(m.recebido - m.pago)}`}</title>
              </rect>
              <text x={centro} y={A - 8} className="rotulo-eixo" textAnchor="middle">
                {m.nome.replace(/^([^/]{3})[^/]*\/\d{2}(\d{2})$/, "$1/$2")}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
