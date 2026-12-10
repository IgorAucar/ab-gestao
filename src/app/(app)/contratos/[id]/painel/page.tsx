import Link from "next/link";
import { GraficoMeses } from "@/componentes/GraficoMeses";
import { Numero, Valor } from "@/componentes/ui";
import { NOMES_PERIODO, type ChavePeriodo } from "@/dominio/periodo";
import { formatarDataHora } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { obterPainelFinanceiro, type ServicoLucro } from "@/nucleo/painel-financeiro";
import { AbasContrato } from "../AbasContrato";

function TabelaServicos({ lista }: { lista: ServicoLucro[] }) {
  return (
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
            <td>
              <Link href={`/servicos/${s.id}`}>
                nº {s.numero} · {s.titulo}
              </Link>
              {s.temEstimativa && <span className="suave"> *</span>}
            </td>
            <td className="direita"><Valor centavos={s.valorFinal} /></td>
            <td className="direita"><Valor centavos={s.custo} /></td>
            <td className={`direita ${s.lucro < 0 ? "negativo" : ""}`}><Valor centavos={s.lucro} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Barra({ porcentagem }: { porcentagem: number }) {
  return (
    <span className="progresso" aria-hidden="true">
      <span style={{ width: `${Math.min(100, porcentagem)}%` }} />
    </span>
  );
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

  type Alerta = { texto: string; valor?: number; href: string; grave?: boolean };
  const possiveis: (Alerta | false)[] = [
    a.atrasadas.qtd > 0 && { texto: `${a.atrasadas.qtd} conta(s) atrasada(s)`, valor: a.atrasadas.valor, href: `/contratos/${id}/contas`, grave: true },
    a.vencendo7.qtd > 0 && { texto: `${a.vencendo7.qtd} conta(s) vencendo em até 7 dias`, valor: a.vencendo7.valor, href: `/contratos/${id}/contas` },
    e.aguardandoEnvio.qtd > 0 && { texto: `${e.aguardandoEnvio.qtd} medição(ões) com valor a enviar para a nota`, valor: e.aguardandoEnvio.valor, href: `/contratos/${id}` },
    e.aguardandoNota.qtd > 0 && { texto: `${e.aguardandoNota.qtd} medição(ões) esperando a nota`, valor: e.aguardandoNota.valor, href: `/contratos/${id}` },
    e.aguardandoRecebimento.qtd > 0 && { texto: `${e.aguardandoRecebimento.qtd} medição(ões) esperando o pagamento`, valor: e.aguardandoRecebimento.valor, href: `/contratos/${id}` },
    a.servicosAguardandoAprovacao > 0 && { texto: `${a.servicosAguardandoAprovacao} serviço(s) esperando aprovação`, href: `/contratos/${id}` },
    a.custosPendentes > 0 && { texto: `${a.custosPendentes} custo(s) esperando aprovação`, href: `/` },
  ];
  const alertas = possiveis.filter((x): x is Alerta => Boolean(x));

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${id}`}>{p.contrato.nome}</Link> / Painel financeiro
      </p>
      <div className="titulo-com-acao">
        <h1>{p.contrato.nome}</h1>
        <a href={`/api/contratos/${id}/painel-pdf?periodo=${p.periodo.chave}`} className="botao botao-primario" download>
          Exportar PDF
        </a>
      </div>
      <AbasContrato id={id} papel={ator.papel} atual="painel" />

      <nav className="abas">
        {(Object.keys(NOMES_PERIODO) as ChavePeriodo[]).map((k) => (
          <Link key={k} href={`/contratos/${id}/painel?periodo=${k}`} className={k === p.periodo.chave ? "aba ativa" : "aba"}>
            {NOMES_PERIODO[k]}
          </Link>
        ))}
      </nav>

      {alertas.length > 0 && (
        <section className="cartao alertas">
          <h2>Precisa de atenção</h2>
          <ul className="lista-simples">
            {alertas.map((x) => (
              <li key={x.texto} className={x.grave ? "alerta-grave" : ""}>
                <Link href={x.href}>{x.texto}</Link>
                {x.valor !== undefined && (
                  <strong>
                    {" "}
                    · <Valor centavos={x.valor} />
                  </strong>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`destaque-lucro ${lucro.caixa < 0 ? "negativo" : ""}`}>
        <span className="numero-titulo">Lucro no caixa · {p.periodo.nome}</span>
        <strong>
          <Valor centavos={lucro.caixa} />
        </strong>
        <span>
          Recebido <Valor centavos={e.recebido} /> − pago <Valor centavos={g.pago} />
        </span>
      </section>

      <section className="numeros">
        <Numero titulo="Lucro previsto (cobrado − custo dos serviços)" centavos={lucro.previsto} alerta={lucro.previsto < 0} />
        <Numero titulo="Cobrado no período" centavos={e.cobrado} />
        <Numero titulo="Recebido no período" centavos={e.recebido} />
        <Numero titulo="Pago no período" centavos={g.pago} />
      </section>

      <div className="grade-painel">
        <section className="cartao">
          <h2>Contrato</h2>
          <dl className="pares">
            <dt>Saldo</dt>
            <dd><strong><Valor centavos={n.saldo} /></strong></dd>
            <dt>Limite</dt>
            <dd><Valor centavos={n.limite} /></dd>
            <dt>Já cobrado</dt>
            <dd><Valor centavos={n.faturado} /></dd>
            <dt>Na medição em montagem</dt>
            <dd><Valor centavos={n.emMedicao} /></dd>
          </dl>
          <p className="suave">
            Limite usado: {n.consumoLimite.toLocaleString("pt-BR")}% <Barra porcentagem={n.consumoLimite} />
          </p>
          <p className="suave">
            Prazo: {n.mesesDecorridos} de {p.contrato.prazoMeses} meses ({n.prazoUsado.toLocaleString("pt-BR")}%){" "}
            <Barra porcentagem={n.prazoUsado} />
          </p>
        </section>

        <section className="cartao">
          <h2>A receber</h2>
          <dl className="pares">
            <dt>Total a receber</dt>
            <dd><strong><Valor centavos={e.aReceber} /></strong></dd>
            <dt>Valor a enviar para a nota ({e.aguardandoEnvio.qtd})</dt>
            <dd><Valor centavos={e.aguardandoEnvio.valor} /></dd>
            <dt>Esperando a nota ({e.aguardandoNota.qtd})</dt>
            <dd><Valor centavos={e.aguardandoNota.valor} /></dd>
            <dt>Esperando o pagamento ({e.aguardandoRecebimento.qtd})</dt>
            <dd><Valor centavos={e.aguardandoRecebimento.valor} /></dd>
            {e.diferencaRecebimento > 0 && (
              <>
                <dt>Diferença cobrado × recebido (retenções)</dt>
                <dd><Valor centavos={e.diferencaRecebimento} /></dd>
              </>
            )}
          </dl>
        </section>

        <section className="cartao">
          <h2>Gastos</h2>
          <dl className="pares">
            <dt>Pago no período</dt>
            <dd><strong><Valor centavos={g.pago} /></strong></dd>
            <dt>Total a pagar (todas em aberto)</dt>
            <dd><Valor centavos={g.aPagar} /></dd>
            <dt>Atrasado</dt>
            <dd className={g.atrasado > 0 ? "negativo" : ""}><Valor centavos={g.atrasado} /></dd>
            <dt>Despesas gerais pagas (sem serviço)</dt>
            <dd><Valor centavos={lucro.despesasGerais} /></dd>
          </dl>
        </section>
      </div>

      <section className="cartao">
        <h2>Gastos por tipo</h2>
        {g.porCategoria.length === 0 ? (
          <p className="suave">Nenhum gasto neste período.</p>
        ) : (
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
                  <td>
                    {c.nome}
                    {g.pago > 0 && <Barra porcentagem={(c.pago / g.pago) * 100} />}
                  </td>
                  <td className="direita"><Valor centavos={c.pago} /></td>
                  <td className="direita"><Valor centavos={c.aPagar} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="cartao">
        <h2>Mês a mês</h2>
        <GraficoMeses meses={p.meses} />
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
                <td>{m.nome}</td>
                <td className="direita"><Valor centavos={m.cobrado} /></td>
                <td className="direita"><Valor centavos={m.recebido} /></td>
                <td className="direita"><Valor centavos={m.pago} /></td>
                <td className={`direita ${m.lucroCaixa < 0 ? "negativo" : ""}`}><Valor centavos={m.lucroCaixa} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grade-painel grade-2">
        <section className="cartao">
          <h2>Serviços com mais lucro</h2>
          {p.servicos.melhores.length ? <TabelaServicos lista={p.servicos.melhores} /> : <p className="suave">Nenhum ainda.</p>}
        </section>
        <section className="cartao">
          <h2>Serviços com prejuízo</h2>
          {p.servicos.prejuizo.length ? <TabelaServicos lista={p.servicos.prejuizo} /> : <p className="suave">Nenhum.</p>}
        </section>
      </div>
      <p className="suave legenda">
        {[...p.servicos.melhores, ...p.servicos.prejuizo].some((s) => s.temEstimativa) &&
          "* parte do custo ainda é estimativa (custo aprovado que não virou conta a pagar). "}
        Atualizado em {formatarDataHora(p.geradoEm)}.
      </p>
    </>
  );
}
