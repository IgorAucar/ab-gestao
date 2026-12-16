// Peças visuais compartilhadas, sem estado (server components).
import Link from "next/link";
import { Wallet } from "lucide-react";
import { COR_STATUS, NOMES_STATUS, type StatusServico } from "@/dominio/servico";
import { formatarCentavos } from "@/lib/dinheiro";

export type Cor = "andamento" | "vencendo" | "pago" | "atrasado" | "neutro";

export function EtiquetaStatus({ status }: { status: StatusServico }) {
  return <span className={`etiqueta etiqueta-${COR_STATUS[status]}`}>{NOMES_STATUS[status]}</span>;
}

export function Etiqueta({ cor, children }: { cor: Cor; children: React.ReactNode }) {
  return <span className={`etiqueta etiqueta-${cor}`}>{children}</span>;
}

/** Número pequeno ao lado de um título de grupo (ex.: 3 atrasadas). */
export function Contagem({ cor, n }: { cor: Cor; n: number }) {
  return <span className={`contagem contagem-${cor}`}>{n}</span>;
}

export function Valor({ centavos }: { centavos: number | null | undefined }) {
  return <span className="cifra">{centavos == null ? "—" : formatarCentavos(centavos)}</span>;
}

// ---------- cabeçalho de tela ----------

export type Migalha = { nome: string; href?: string };

export function Cabecalho({
  trilha,
  titulo,
  meta,
  acoes,
}: {
  trilha?: Migalha[];
  titulo: React.ReactNode;
  meta?: React.ReactNode;
  acoes?: React.ReactNode;
}) {
  return (
    <header className="cabecalho">
      <div className="cabecalho-texto">
        {trilha && trilha.length > 0 && (
          <nav className="trilha" aria-label="Você está em">
            {trilha.map((m) =>
              m.href ? (
                <Link key={m.nome} href={m.href}>
                  {m.nome}
                </Link>
              ) : (
                <span key={m.nome}>{m.nome}</span>
              ),
            )}
          </nav>
        )}
        <h1>{titulo}</h1>
        {meta && <p className="cabecalho-meta">{meta}</p>}
      </div>
      {acoes && <div className="cabecalho-acoes">{acoes}</div>}
    </header>
  );
}

// ---------- seção: bloco branco com ícone no título ----------

export function Secao({
  titulo,
  extra,
  children,
  id,
  icone,
}: {
  titulo: React.ReactNode;
  extra?: React.ReactNode;
  children: React.ReactNode;
  id?: string;
  /** Ícone (lucide) ao lado do título. */
  icone?: React.ReactNode;
}) {
  return (
    <section className="secao secao-cartao" id={id}>
      <div className="secao-topo">
        <h2>
          {icone}
          {titulo}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

// ---------- números em quadros ----------

export type ItemIndicador = {
  rotulo: string;
  centavos: number;
  nota?: React.ReactNode;
  destaque?: boolean;
  alerta?: boolean;
  /** Ícone (lucide) ao lado do rótulo. */
  icone?: React.ReactNode;
};

export function Indicadores({ itens, rotulo }: { itens: ItemIndicador[]; rotulo?: string }) {
  return (
    <dl
      className={`indicadores ${itens.length === 4 ? "ind-4" : ""}`}
      style={{ "--n": itens.length } as React.CSSProperties}
      aria-label={rotulo}
    >
      {itens.map((i) => (
        <div
          key={i.rotulo}
          className={`indicador ${i.destaque ? "indicador-destaque" : ""} ${i.alerta ? "indicador-alerta" : ""}`}
        >
          <dt className="indicador-rotulo">
            <span className="indicador-icone" aria-hidden="true">
              {i.icone ?? <Wallet />}
            </span>
            <span className="indicador-rotulo-texto">{i.rotulo}</span>
          </dt>
          <dd className="indicador-valor">
            {formatarCentavos(i.centavos)}
          </dd>
          {i.nota && <dd className="indicador-nota">{i.nota}</dd>}
        </div>
      ))}
    </dl>
  );
}

// ---------- régua do contrato: limite → cobrado → em montagem → saldo ----------

export function Regua({
  limite,
  cobrado,
  emMontagem,
  saldo,
  grande,
  comSaldoEmDestaque,
}: {
  limite: number;
  cobrado: number;
  emMontagem: number;
  saldo: number;
  grande?: boolean;
  comSaldoEmDestaque?: boolean;
}) {
  const pct = (v: number) => (limite > 0 ? Math.max(0, Math.min(100, (v / limite) * 100)) : 0);
  const pCobrado = pct(cobrado);
  const pMontagem = Math.min(100 - pCobrado, pct(emMontagem));
  const usado = limite > 0 ? Math.round(((cobrado + emMontagem) / limite) * 1000) / 10 : 0;
  return (
    <div className={`regua ${grande ? "regua-grande" : ""}`}>
      {comSaldoEmDestaque && (
        <div className="regua-saldo-destaque">
          <span>
            <span className="suave">Saldo do contrato</span>
            <br />
            <strong className="regua-saldo">{formatarCentavos(saldo)}</strong>
          </span>
          <span className="suave pequeno">
            de {formatarCentavos(limite)} · {usado.toLocaleString("pt-BR")}% usado
          </span>
        </div>
      )}
      <div
        className="regua-barra"
        role="img"
        aria-label={`Já cobrado ${formatarCentavos(cobrado)}, em montagem ${formatarCentavos(emMontagem)}, saldo ${formatarCentavos(saldo)} de ${formatarCentavos(limite)}`}
      >
        <span className="regua-cobrado" style={{ width: `${pCobrado}%` }} />
        <span className="regua-montagem" style={{ width: `${pMontagem}%` }} />
      </div>
      <dl className="regua-legenda">
        <div>
          <i className="i-cobrado" aria-hidden="true" />
          <dt>Já cobrado</dt>
          <dd>{formatarCentavos(cobrado)}</dd>
        </div>
        {emMontagem > 0 && (
          <div>
            <i className="i-montagem" aria-hidden="true" />
            <dt>Na medição em montagem</dt>
            <dd>{formatarCentavos(emMontagem)}</dd>
          </div>
        )}
        {!comSaldoEmDestaque && (
          <div>
            <i className="i-saldo" aria-hidden="true" />
            <dt>Saldo</dt>
            <dd>{formatarCentavos(saldo)}</dd>
          </div>
        )}
        {!comSaldoEmDestaque && (
          <div>
            <dt>Limite</dt>
            <dd>{formatarCentavos(limite)}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

/** Barra fina de progresso (prazo, participação de uma categoria). */
export function Barra({ porcentagem }: { porcentagem: number }) {
  return (
    <span className="progresso" aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, porcentagem))}%` }} />
    </span>
  );
}

// ---------- lista vazia: diz o que fazer ----------

export function Vazio({
  titulo,
  children,
  acao,
  icone,
}: {
  titulo: string;
  children?: React.ReactNode;
  acao?: React.ReactNode;
  /** Ícone opcional acima do título (estado vazio dentro de um bloco). */
  icone?: React.ReactNode;
}) {
  return (
    <div className={`vazio ${icone ? "vazio-com-icone" : ""}`}>
      {icone && <span className="vazio-icone">{icone}</span>}
      <strong>{titulo}</strong>
      {children && <p>{children}</p>}
      {acao}
    </div>
  );
}

// ---------- campos ----------

/** Campo de dinheiro: teclado numérico no celular, formato 1.234,56. */
export function CampoDinheiro({
  nome,
  rotulo,
  valor,
  obrigatorio = true,
  dica,
}: {
  nome: string;
  rotulo: string;
  valor?: number | null;
  obrigatorio?: boolean;
  dica?: string;
}) {
  return (
    <label>
      {rotulo}
      <input
        name={nome}
        inputMode="decimal"
        placeholder="0,00"
        defaultValue={valor == null ? undefined : formatarCentavos(valor).replace("R$ ", "").replace(/ /g, "")}
        required={obrigatorio}
        autoComplete="off"
      />
      {dica && <span className="dica">{dica}</span>}
    </label>
  );
}

/** Data "AAAA-MM-DD" (campo só-data) → "dd/mm/aaaa". */
export function dataCurta(texto: string) {
  const [a, m, d] = texto.split("-");
  return `${d}/${m}/${a}`;
}

/**
 * Medidor em cápsula do contrato: mesmos números da Régua, em volta do saldo.
 * Formato inspirado no estilo de Matheus Mongarde (ZapFlow OS, MIT).
 */
export function MedidorContrato({
  limite,
  cobrado,
  emMontagem,
  saldo,
}: {
  limite: number;
  cobrado: number;
  emMontagem: number;
  saldo: number;
}) {
  const parte = (v: number) => (limite > 0 ? Math.max(0, Math.min(100, (v / limite) * 100)) : 0);
  const pCobrado = parte(cobrado);
  const pMontagem = Math.min(parte(emMontagem), 100 - pCobrado);
  const capsula = { x: 7, y: 7, width: 286, height: 106, rx: 53, pathLength: 100 };
  return (
    <div className="medidor">
      <div
        className="medidor-capsula"
        role="img"
        aria-label={`Saldo para cobrar ${formatarCentavos(saldo)} de ${formatarCentavos(limite)}. Já cobrado ${formatarCentavos(cobrado)}, em montagem ${formatarCentavos(emMontagem)}`}
      >
        <svg viewBox="0 0 300 120" aria-hidden="true">
          <rect {...capsula} className="medidor-trilho" />
          {pMontagem > 0 && (
            <rect
              {...capsula}
              className="medidor-montagem"
              strokeDasharray={`${pMontagem} ${100 - pMontagem}`}
              strokeDashoffset={-pCobrado}
            />
          )}
          {pCobrado > 0 && <rect {...capsula} className="medidor-cobrado" strokeDasharray={`${pCobrado} ${100 - pCobrado}`} />}
        </svg>
        <div className="medidor-centro">
          <span>Saldo para cobrar</span>
          <strong className="cifra">{formatarCentavos(saldo)}</strong>
        </div>
      </div>
      <dl className="regua-legenda">
        <div>
          <i className="i-cobrado" aria-hidden="true" />
          <dt>Já cobrado</dt>
          <dd>{formatarCentavos(cobrado)}</dd>
        </div>
        {emMontagem > 0 && (
          <div>
            <i className="i-montagem" aria-hidden="true" />
            <dt>Na medição em montagem</dt>
            <dd>{formatarCentavos(emMontagem)}</dd>
          </div>
        )}
        <div>
          <dt>Limite</dt>
          <dd>{formatarCentavos(limite)}</dd>
        </div>
      </dl>
    </div>
  );
}
