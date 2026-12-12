import Link from "next/link";
import {
  CalendarClock,
  ChartColumn,
  ChartPie,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  FileDown,
  HandCoins,
  Info,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { GraficoMeses } from "@/componentes/GraficoMeses";
import { Barra, Cabecalho, Indicadores, Regua, Secao, Valor, Vazio } from "@/componentes/ui";
import { NOMES_PERIODO, type ChavePeriodo } from "@/dominio/periodo";
import { formatarDataHora } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { obterPainelFinanceiro, type ServicoLucro } from "@/nucleo/painel-financeiro";
import { AbasContrato } from "../AbasContrato";

function TabelaServicos({ lista }: { lista: ServicoLucro[] }) {
  return (
    <div className="rolagem">
      <table className="tabela">
        <thead>
          <tr>
            <th>Serviço</th>
            <th className="direita">Valor final</th>
            <th className="direita">Custo</th>
            <th className="direita">Lucro</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((s) => (
            <tr key={s.id}>
              <td data-rotulo="Serviço">
                <Link href={`/servicos/${s.id}`}>
                  nº {s.numero} · {s.titulo}
                </Link>
                {s.temEstimativa && <span className="suave"> *</span>}
              </td>
              <td data-rotulo="Valor final" className="direita">
                <Valor centavos={s.valorFinal} />
              </td>
              <td data-rotulo="Custo" className="direita">
                <Valor centavos={s.custo} />
              </td>
              <td data-rotulo="Lucro" className={`direita ${s.lucro < 0 ? "negativo" : ""}`}>
                <Valor centavos={s.lucro} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export default async function PainelFinanceiro({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ periodo?: string }>;
}) {
  const [{ id }, { periodo: chave }] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("financeiro.gerenciar");
  const p = await ouNaoEncontrado(obterPainelFinanceiro(ator, id, chave));
  const { entradas: e, gastos: g, lucro, numerosContrato: n, alertas: a } = p;

  type Alerta = { texto: string; valor?: number; href: string; tipo: "grave" | "atencao" | "info" };
  const possiveis: (Alerta | false)[] = [
    a.atrasadas.qtd > 0 && {
      texto: plural(a.atrasadas.qtd, "conta atrasada", "contas atrasadas"),
      valor: a.atrasadas.valor,
      href: `/contratos/${id}/contas`,
      tipo: "grave",
    },
    a.vencendo7.qtd > 0 && {
      texto: `${plural(a.vencendo7.qtd, "conta vence", "contas vencem")} em até 7 dias`,
      valor: a.vencendo7.valor,
      href: `/contratos/${id}/contas`,
      tipo: "atencao",
    },
    e.aguardandoEnvio.qtd > 0 && {
      texto: `${plural(e.aguardandoEnvio.qtd, "medição", "medições")} com valor a enviar para a nota`,
      valor: e.aguardandoEnvio.valor,
      href: `/contratos/${id}`,
      tipo: "atencao",
    },
    e.aguardandoNota.qtd > 0 && {
      texto: `${plural(e.aguardandoNota.qtd, "medição esperando", "medições esperando")} a nota`,
      valor: e.aguardandoNota.valor,
      href: `/contratos/${id}`,
      tipo: "info",
    },
    e.aguardandoRecebimento.qtd > 0 && {
      texto: `${plural(e.aguardandoRecebimento.qtd, "medição esperando", "medições esperando")} o pagamento`,
      valor: e.aguardandoRecebimento.valor,
      href: `/contratos/${id}`,
      tipo: "info",
    },
    a.servicosAguardandoAprovacao > 0 && {
      texto: `${plural(a.servicosAguardandoAprovacao, "serviço esperando", "serviços esperando")} sua aprovação`,
      href: `/`,
      tipo: "atencao",
    },
    a.custosPendentes > 0 && {
      texto: `${plural(a.custosPendentes, "custo esperando", "custos esperando")} sua aprovação`,
      href: `/`,
      tipo: "atencao",
    },
  ];
  const alertas = possiveis.filter((x): x is Alerta => Boolean(x));
  const temEstimativa = [...p.servicos.melhores, ...p.servicos.prejuizo].some((s) => s.temEstimativa);

  return (
    <>
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: p.contrato.nome, href: `/contratos/${id}` }, { nome: "Painel financeiro" }]}
        titulo={p.contrato.nome}
        acoes={
          <a href={`/api/contratos/${id}/painel-pdf?periodo=${p.periodo.chave}`} className="botao botao-secundario" download>
            <FileDown aria-hidden="true" />
            Exportar PDF
          </a>
        }
      />
      <AbasContrato id={id} papel={ator.papel} atual="painel" />

      <nav className="filtros filtros-rolagem esp-abaixo-6" aria-label="Período">
        {(Object.keys(NOMES_PERIODO) as ChavePeriodo[]).map((k) => (
          <Link key={k} href={`/contratos/${id}/painel?periodo=${k}`} aria-current={k === p.periodo.chave ? "page" : undefined}>
            {NOMES_PERIODO[k]}
          </Link>
        ))}
      </nav>

      {/* 1. o número principal, com a conta à vista */}
      <section className={`lucro-caixa ${lucro.caixa < 0 ? "lucro-caixa-negativo" : ""}`} aria-label="Lucro no caixa">
        <div>
          <span className="lucro-caixa-rotulo">
            <Wallet aria-hidden="true" />
            Lucro no caixa · {p.periodo.nome}
          </span>
          <strong className="lucro-caixa-valor">
            <Valor centavos={lucro.caixa} />
          </strong>
          <span className="lucro-caixa-sinal">
            {lucro.caixa < 0 ? <TrendingDown aria-hidden="true" size={14} /> : <TrendingUp aria-hidden="true" size={14} />}
            {lucro.caixa < 0 ? "Pagou mais do que recebeu" : "Recebeu mais do que pagou"}
          </span>
        </div>
        <dl className="conta-caixa">
          <dt>Recebido</dt>
          <dd>
            <Valor centavos={e.recebido} />
          </dd>
          <dt>Pago</dt>
          <dd>
            − <Valor centavos={g.pago} />
          </dd>
          <dt className="resultado">Lucro no caixa</dt>
          <dd className="resultado">
            <Valor centavos={lucro.caixa} />
          </dd>
        </dl>
      </section>

      {/* 2. o que pede ação */}
      {alertas.length > 0 && (
        <ul className="alertas" aria-label="Precisa de atenção">
          {alertas.map((x) => (
            <li key={x.texto} className={x.tipo === "grave" ? "alerta-grave" : x.tipo === "info" ? "alerta-info" : ""}>
              <Link href={x.href}>
                <span className="alerta-icone" aria-hidden="true">
                  {x.tipo === "grave" ? <CircleAlert /> : x.tipo === "info" ? <Info /> : <CalendarClock />}
                </span>
                <span>{x.texto}</span>
                {x.valor !== undefined ? <Valor centavos={x.valor} /> : <span />}
                <ChevronRight aria-hidden="true" className="seta" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* 3. números de apoio do período */}
      <Indicadores
        rotulo="Números do período"
        itens={[
          {
            rotulo: "Lucro previsto",
            centavos: lucro.previsto,
            nota: "cobrado menos o custo dos serviços",
            alerta: lucro.previsto < 0,
            icone: <TrendingUp aria-hidden="true" />,
          },
          { rotulo: "Cobrado no período", centavos: e.cobrado, nota: "medições fechadas", icone: <ClipboardList aria-hidden="true" /> },
          { rotulo: "A receber", centavos: e.aReceber, nota: "de medições já fechadas", icone: <HandCoins aria-hidden="true" /> },
          { rotulo: "A pagar", centavos: g.aPagar, nota: "todas as contas em aberto", alerta: g.atrasado > 0, icone: <ReceiptText aria-hidden="true" /> },
        ]}
      />

      {/* 4. detalhes lado a lado */}
      <div className="painel-tres">
        <Secao titulo="A receber" icone={<HandCoins aria-hidden="true" />}>
          <dl className="pares">
            <dt>Valor a enviar para a nota ({e.aguardandoEnvio.qtd})</dt>
            <dd>
              <Valor centavos={e.aguardandoEnvio.valor} />
            </dd>
            <dt>Esperando a nota ({e.aguardandoNota.qtd})</dt>
            <dd>
              <Valor centavos={e.aguardandoNota.valor} />
            </dd>
            <dt>Esperando o pagamento ({e.aguardandoRecebimento.qtd})</dt>
            <dd>
              <Valor centavos={e.aguardandoRecebimento.valor} />
            </dd>
            <dt className="total">Total a receber</dt>
            <dd className="total">
              <Valor centavos={e.aReceber} />
            </dd>
            {e.diferencaRecebimento > 0 && (
              <>
                <dt>Diferença cobrado × recebido (retenções)</dt>
                <dd>
                  <Valor centavos={e.diferencaRecebimento} />
                </dd>
              </>
            )}
          </dl>
        </Secao>

        <Secao titulo="Gastos" icone={<ReceiptText aria-hidden="true" />}>
          <dl className="pares">
            <dt>Pago no período</dt>
            <dd>
              <Valor centavos={g.pago} />
            </dd>
            <dt className="recuo">despesas gerais (sem serviço)</dt>
            <dd className="recuo">
              <Valor centavos={lucro.despesasGerais} />
            </dd>
            <dt>Atrasado</dt>
            <dd className={g.atrasado > 0 ? "negativo" : ""}>
              <Valor centavos={g.atrasado} />
            </dd>
            <dt className="total">Total a pagar (todas em aberto)</dt>
            <dd className="total">
              <Valor centavos={g.aPagar} />
            </dd>
          </dl>
        </Secao>

        <Secao titulo="Contrato" icone={<ClipboardList aria-hidden="true" />}>
          <div className="esp-dentro-acima-3">
            <Regua limite={n.limite} cobrado={n.faturado} emMontagem={n.emMedicao} saldo={n.saldo} />
          </div>
          <p className="secao-nota">
            Prazo: {n.mesesDecorridos} de {p.contrato.prazoMeses} meses ({n.prazoUsado.toLocaleString("pt-BR")}%)
          </p>
          <Barra porcentagem={n.prazoUsado} />
        </Secao>
      </div>

      {/* 5. evolução */}
      <Secao titulo="Mês a mês" icone={<ChartColumn aria-hidden="true" />}>
        <GraficoMeses meses={p.meses} />
        <details className="abrir">
          <summary>Ver a tabela mês a mês</summary>
          <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Mês</th>
                  <th className="direita">Cobrado</th>
                  <th className="direita">Recebido</th>
                  <th className="direita">Pago</th>
                  <th className="direita">Lucro no caixa</th>
                </tr>
              </thead>
              <tbody>
                {p.meses.map((m) => (
                  <tr key={m.mes}>
                    <td data-rotulo="Mês">{m.nome}</td>
                    <td data-rotulo="Cobrado" className="direita">
                      <Valor centavos={m.cobrado} />
                    </td>
                    <td data-rotulo="Recebido" className="direita">
                      <Valor centavos={m.recebido} />
                    </td>
                    <td data-rotulo="Pago" className="direita">
                      <Valor centavos={m.pago} />
                    </td>
                    <td data-rotulo="Lucro no caixa" className={`direita ${m.lucroCaixa < 0 ? "negativo" : ""}`}>
                      <Valor centavos={m.lucroCaixa} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Secao>

      <Secao titulo="Gastos por tipo" icone={<ChartPie aria-hidden="true" />}>
        {g.porCategoria.length === 0 ? (
          <Vazio titulo="Nenhum gasto neste período.">Troque o período acima para ver outros meses.</Vazio>
        ) : (
          <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th className="direita">Pago no período</th>
                  <th className="direita">A pagar</th>
                </tr>
              </thead>
              <tbody>
                {g.porCategoria.map((c) => (
                  <tr key={c.categoria}>
                    <td data-rotulo="Tipo">
                      {c.nome}
                      {g.pago > 0 && (
                        <span className="barra-categoria">
                          <Barra porcentagem={(c.pago / g.pago) * 100} />
                        </span>
                      )}
                    </td>
                    <td data-rotulo="Pago no período" className="direita">
                      <Valor centavos={c.pago} />
                    </td>
                    <td data-rotulo="A pagar" className="direita">
                      <Valor centavos={c.aPagar} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      <div className="painel-dois">
        <Secao titulo="Serviços com mais lucro" icone={<TrendingUp aria-hidden="true" />}>
          {p.servicos.melhores.length ? (
            <TabelaServicos lista={p.servicos.melhores} />
          ) : (
            <Vazio titulo="Nenhum serviço com valor final ainda." />
          )}
        </Secao>
        <Secao titulo="Serviços com prejuízo" icone={<TrendingDown aria-hidden="true" />}>
          {p.servicos.prejuizo.length ? <TabelaServicos lista={p.servicos.prejuizo} /> : <Vazio titulo="Nenhum serviço com prejuízo." />}
        </Secao>
      </div>
      <p className="secao-nota">
        {temEstimativa && "* Parte do custo ainda é estimativa (custo aprovado que não virou conta a pagar). "}
        Atualizado em {formatarDataHora(p.geradoEm)}.
      </p>
    </>
  );
}
