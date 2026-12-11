import Link from "next/link";
import { CalendarClock, CircleAlert, CircleCheck, Plus, ReceiptText } from "lucide-react";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, CampoDinheiro, Etiqueta, Indicadores, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { somarDias } from "@/dominio/calendario";
import { COR_SITUACAO, NOMES_CATEGORIA, NOMES_SITUACAO, precisaLembrete } from "@/dominio/financeiro";
import { hojeManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { NOMES_TIPO_ANEXO } from "@/nucleo/anexos";
import { obterContrato } from "@/nucleo/contratos";
import { listarDespesas } from "@/nucleo/despesas";
import { garantirPagamentosFixos } from "@/nucleo/equipe";
import { listarServicos } from "@/nucleo/servicos";
import {
  anexarNaConta,
  desfazerPagamentoConta,
  excluirConta,
  novaConta,
  pagarConta,
  salvarConta,
} from "../../../contas/actions";
import { CamposConta } from "../../../contas/CamposConta";
import { AbasContrato } from "../AbasContrato";

const FILTROS = [
  { chave: "abertas", nome: "A pagar", vazio: "Nenhuma conta a pagar." },
  { chave: "pagas", nome: "Pagas", vazio: "Nenhuma conta paga ainda." },
  { chave: "todas", nome: "Todas", vazio: "Nenhuma conta lançada." },
] as const;

const ACEITA = "image/*,application/pdf";

export default async function ContasAPagar({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filtro?: string; categoria?: string; lancar?: string; conta?: string }>;
}) {
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("financeiro.gerenciar");
  const contrato = await ouNaoEncontrado(obterContrato(ator, id));
  await garantirPagamentosFixos();

  const filtroAtual = FILTROS.find((f) => f.chave === busca.filtro) ?? FILTROS[0];
  const filtro = filtroAtual.chave;
  const categoria = busca.categoria && busca.categoria in NOMES_CATEGORIA ? busca.categoria : undefined;
  const [todas, servicos] = await Promise.all([
    listarDespesas(ator, id, { situacao: "todas" }),
    listarServicos(ator, id),
  ]);
  const opcoesServico = servicos.filter((s) => s.status !== "CANCELADO");

  const hoje = hojeManaus();
  const mesAtual = hoje.slice(0, 7);
  const abertas = todas.filter((d) => !d.pagoEm);
  const soma = (lista: typeof todas) => lista.reduce((s, d) => s + d.valor, 0);
  const atrasadas = abertas.filter((d) => d.situacao === "ATRASADA");
  const vencendo = abertas.filter((d) => precisaLembrete(d.situacao) && d.situacao !== "ATRASADA");
  const pagoNoMes = todas.filter((d) => d.pagoEm?.startsWith(mesAtual)).reduce((s, d) => s + (d.valorPago ?? 0), 0);

  const lista = todas
    .filter((d) => (filtro === "abertas" ? !d.pagoEm : filtro === "pagas" ? Boolean(d.pagoEm) : true))
    .filter((d) => !categoria || d.categoria === categoria)
    .sort((a, b) =>
      filtro === "pagas" ? (b.pagoEm ?? "").localeCompare(a.pagoEm ?? "") : a.vencimento.localeCompare(b.vencimento),
    );
  const linkFiltro = (f: string, c?: string) => `/contratos/${id}/contas?filtro=${f}${c ? `&categoria=${c}` : ""}`;

  return (
    <>
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: contrato.nome, href: `/contratos/${id}` }, { nome: "Contas a pagar" }]}
        titulo={contrato.nome}
        acoes={
          <a href={`/contratos/${id}/contas?lancar=1#lancar`} className="botao botao-primario">
            <Plus aria-hidden="true" />
            Lançar conta
          </a>
        }
      />
      <AbasContrato id={id} papel={ator.papel} atual="contas" />

      <Indicadores
        rotulo="Resumo das contas"
        itens={[
          {
            rotulo: "Atrasadas",
            centavos: soma(atrasadas),
            nota: atrasadas.length ? `${atrasadas.length} ${atrasadas.length === 1 ? "conta" : "contas"}` : "nenhuma",
            alerta: atrasadas.length > 0,
            icone: <CircleAlert aria-hidden="true" />,
          },
          {
            rotulo: "Vencem em até 7 dias",
            centavos: soma(vencendo),
            nota: vencendo.length ? `${vencendo.length} ${vencendo.length === 1 ? "conta" : "contas"}` : "nenhuma",
            icone: <CalendarClock aria-hidden="true" />,
          },
          { rotulo: "Total a pagar", centavos: soma(abertas), nota: `${abertas.length} em aberto`, icone: <ReceiptText aria-hidden="true" /> },
          { rotulo: "Pago este mês", centavos: pagoNoMes, icone: <CircleCheck aria-hidden="true" /> },
        ]}
      />

      <details id="lancar" className="abrir abrir-painel" open={todas.length === 0 || Boolean(busca.lancar)} style={{ marginBottom: "2rem" }}>
        <summary>Lançar conta a pagar</summary>
        <Formulario acao={novaConta} botao="Lançar conta" limparAoSalvar>
          <input type="hidden" name="contratoId" value={id} />
          <CamposConta servicos={opcoesServico} vencimentoPadrao={somarDias(hoje, 7)} />
          <label>
            Boleto ou nota da compra (opcional)
            <input name="boleto" type="file" accept={ACEITA} />
          </label>
        </Formulario>
      </details>

      <section className="secao">
        <div className="secao-topo" style={{ alignItems: "center" }}>
          <nav className="filtros" aria-label="Situação">
            {FILTROS.map((f) => (
              <Link key={f.chave} href={linkFiltro(f.chave, categoria)} aria-current={f.chave === filtro ? "page" : undefined}>
                {f.nome}
              </Link>
            ))}
          </nav>
          <span className="suave pequeno">
            {lista.length} {lista.length === 1 ? "conta" : "contas"}
          </span>
        </div>
        <nav className="filtros filtros-rolagem" aria-label="Categoria" style={{ margin: "0.75rem 0" }}>
          <Link href={linkFiltro(filtro)} aria-current={!categoria ? "page" : undefined}>
            Todas as categorias
          </Link>
          {Object.entries(NOMES_CATEGORIA).map(([c, nome]) => (
            <Link key={c} href={linkFiltro(filtro, c)} aria-current={c === categoria ? "page" : undefined}>
              {nome}
            </Link>
          ))}
        </nav>

        {lista.length === 0 ? (
          <div className="folha">
            <Vazio
              titulo={categoria ? `Nenhuma conta de ${NOMES_CATEGORIA[categoria as keyof typeof NOMES_CATEGORIA]} aqui.` : filtroAtual.vazio}
              acao={
                filtro !== "pagas" && (
                  <a href={`/contratos/${id}/contas?lancar=1#lancar`} className="botao botao-secundario botao-pequeno">
                    Lançar conta
                  </a>
                )
              }
            >
              {filtro === "abertas" && !categoria ? "Tudo pago. Novas contas aparecem aqui até serem pagas." : undefined}
            </Vazio>
          </div>
        ) : (
          <ul className="lista folha lista-contas">
            {lista.map((d) => {
              const cor = COR_SITUACAO[d.situacao];
              return (
                <li
                  key={d.id}
                  id={`conta-${d.id}`}
                  className={`conta com-marca marca-${cor} ${busca.conta === d.id ? "conta-escolhida" : ""}`}
                >
                  <div className="linha">
                    <span>
                      <span className="linha-titulo">{d.descricao}</span>
                      <span className="linha-sub">
                        <span>{NOMES_CATEGORIA[d.categoria]}</span>
                        {d.favorecido && <span>{d.favorecido}</span>}
                        {d.servico && <Link href={`/servicos/${d.servico.id}`}>serviço nº {d.servico.numero}</Link>}
                        {d.ajustadoManualmente && <span>valor ajustado neste mês</span>}
                      </span>
                    </span>
                    <span className="linha-valor">
                      <Valor centavos={d.pagoEm ? d.valorPago : d.valor} />
                      <small>{d.pagoEm ? `pago em ${dataCurta(d.pagoEm)}` : `vence ${dataCurta(d.vencimento)}`}</small>
                    </span>
                    <span className="linha-marcas">
                      <Etiqueta cor={cor}>{NOMES_SITUACAO[d.situacao]}</Etiqueta>
                      {d.anexos.map((a) => (
                        <a key={a.id} href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" className="pequeno">
                          {NOMES_TIPO_ANEXO[a.tipo as keyof typeof NOMES_TIPO_ANEXO] ?? a.tipo}
                        </a>
                      ))}
                    </span>
                  </div>

                  <div className="acoes-linha">
                    {!d.pagoEm && (
                      <details className="abrir" data-acao="pagar" open={busca.conta === d.id}>
                        <summary>Marcar como paga</summary>
                        <Formulario acao={pagarConta} botao="Confirmar pagamento">
                          <input type="hidden" name="despesaId" value={d.id} />
                          <div className="campos-2">
                            <label>
                              Data do pagamento
                              <input name="pagoEm" type="date" defaultValue={hoje} max={hoje} required />
                            </label>
                            <CampoDinheiro nome="valorPago" rotulo="Valor pago (R$)" valor={d.valor} />
                          </div>
                          <label>
                            Comprovante (opcional)
                            <input name="comprovante" type="file" accept={ACEITA} />
                          </label>
                        </Formulario>
                      </details>
                    )}
                    {!d.pagoEm && (
                      <details className="abrir">
                        <summary>{d.pagamentoFixoId ? "Ajustar só este mês" : "Editar"}</summary>
                        <Formulario acao={salvarConta} botao="Salvar alterações">
                          <input type="hidden" name="despesaId" value={d.id} />
                          <CamposConta conta={d} servicos={opcoesServico} />
                        </Formulario>
                      </details>
                    )}
                    <details className="abrir">
                      <summary>Anexar arquivo</summary>
                      <Formulario acao={anexarNaConta} botao="Enviar arquivo" limparAoSalvar enviando="Enviando…">
                        <input type="hidden" name="despesaId" value={d.id} />
                        <label>
                          Tipo
                          <select name="tipo" defaultValue={d.pagoEm ? "COMPROVANTE" : "BOLETO"}>
                            <option value="BOLETO">Boleto</option>
                            <option value="COMPROVANTE">Comprovante de pagamento</option>
                            <option value="OUTRO">Outro</option>
                          </select>
                        </label>
                        <label>
                          Arquivo
                          <input name="arquivos" type="file" accept={ACEITA} required />
                        </label>
                      </Formulario>
                    </details>
                    {d.pagoEm && (
                      <Formulario
                        acao={desfazerPagamentoConta}
                        botao="Desfazer pagamento"
                        variante="linha"
                        estiloBotao="secundario"
                        confirmar="Desfazer o pagamento desta conta? Ela volta para a lista a pagar."
                      >
                        <input type="hidden" name="despesaId" value={d.id} />
                      </Formulario>
                    )}
                    {!d.pagoEm && !d.pagamentoFixoId && (
                      <Formulario
                        acao={excluirConta}
                        botao="Excluir"
                        variante="linha"
                        estiloBotao="secundario"
                        confirmar={`Excluir a conta "${d.descricao}"? Isso não pode ser desfeito.`}
                      >
                        <input type="hidden" name="despesaId" value={d.id} />
                      </Formulario>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
