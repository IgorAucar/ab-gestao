import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { CampoDinheiro, Etiqueta, Numero, Valor } from "@/componentes/ui";
import { somarDias } from "@/dominio/calendario";
import { COR_SITUACAO, NOMES_CATEGORIA, NOMES_SITUACAO, precisaLembrete } from "@/dominio/financeiro";
import { formatarData, hojeManaus } from "@/lib/datas";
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
  { chave: "abertas", nome: "A pagar" },
  { chave: "pagas", nome: "Pagas" },
  { chave: "todas", nome: "Todas" },
] as const;

const ACEITA = "image/*,application/pdf";

function dataCurta(texto: string) {
  return formatarData(new Date(`${texto}T00:00:00Z`), true);
}

export default async function ContasAPagar({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filtro?: string; categoria?: string }>;
}) {
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("financeiro.gerenciar");
  const contrato = await ouNaoEncontrado(obterContrato(ator, id));
  await garantirPagamentosFixos();

  const filtro = FILTROS.find((f) => f.chave === busca.filtro)?.chave ?? "abertas";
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
  const linkFiltro = (f: string, c?: string) =>
    `/contratos/${id}/contas?filtro=${f}${c ? `&categoria=${c}` : ""}`;

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${id}`}>{contrato.nome}</Link> / Contas a pagar
      </p>
      <h1>{contrato.nome}</h1>
      <AbasContrato id={id} papel={ator.papel} atual="contas" />

      <section className="numeros">
        <Numero titulo="Atrasadas" centavos={soma(atrasadas)} alerta={atrasadas.length > 0} />
        <Numero titulo="Vencem em até 7 dias" centavos={soma(vencendo)} />
        <Numero titulo="Total a pagar" centavos={soma(abertas)} />
        <Numero titulo="Pago este mês" centavos={pagoNoMes} />
      </section>

      <details className="cartao detalhes" open={todas.length === 0}>
        <summary>Lançar conta a pagar</summary>
        <Formulario acao={novaConta} botao="Lançar conta" limparAoSalvar>
          <input type="hidden" name="contratoId" value={id} />
          <CamposConta servicos={opcoesServico} vencimentoPadrao={somarDias(hoje, 7)} />
          <label>
            Boleto / nota da compra (opcional)
            <input name="boleto" type="file" accept={ACEITA} />
          </label>
        </Formulario>
      </details>

      <section className="cartao">
        <nav className="abas">
          {FILTROS.map((f) => (
            <Link key={f.chave} href={linkFiltro(f.chave, categoria)} className={f.chave === filtro ? "aba ativa" : "aba"}>
              {f.nome}
            </Link>
          ))}
        </nav>
        <nav className="abas abas-pequenas">
          <Link href={linkFiltro(filtro)} className={!categoria ? "aba ativa" : "aba"}>
            Todas as categorias
          </Link>
          {Object.entries(NOMES_CATEGORIA).map(([c, nome]) => (
            <Link key={c} href={linkFiltro(filtro, c)} className={c === categoria ? "aba ativa" : "aba"}>
              {nome}
            </Link>
          ))}
        </nav>

        {lista.length === 0 ? (
          <p className="suave">Nenhuma conta aqui.</p>
        ) : (
          <ul className="lista-contas">
            {lista.map((d) => (
              <li key={d.id} className={`conta conta-${COR_SITUACAO[d.situacao]}`}>
                <div className="conta-linha">
                  <div>
                    <strong>{d.descricao}</strong>
                    <div className="suave">
                      {NOMES_CATEGORIA[d.categoria]}
                      {d.favorecido ? ` · ${d.favorecido}` : ""}
                      {d.servico && (
                        <>
                          {" · "}
                          <Link href={`/servicos/${d.servico.id}`}>serviço nº {d.servico.numero}</Link>
                        </>
                      )}
                      {d.ajustadoManualmente ? " · valor ajustado neste mês" : ""}
                    </div>
                  </div>
                  <div className="direita">
                    <strong>
                      <Valor centavos={d.pagoEm ? d.valorPago : d.valor} />
                    </strong>
                    <div className="suave">
                      {d.pagoEm ? `pago em ${dataCurta(d.pagoEm)}` : `vence ${dataCurta(d.vencimento)}`}
                    </div>
                  </div>
                </div>
                <div className="custo-acoes">
                  <Etiqueta cor={COR_SITUACAO[d.situacao]}>{NOMES_SITUACAO[d.situacao]}</Etiqueta>
                  {d.anexos.map((a) => (
                    <a key={a.id} href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" className="link-anexo">
                      {NOMES_TIPO_ANEXO[a.tipo as keyof typeof NOMES_TIPO_ANEXO] ?? a.tipo}
                    </a>
                  ))}
                  {d.pagoEm && (
                    <Formulario
                      acao={desfazerPagamentoConta}
                      botao="Desfazer pagamento"
                      variante="linha"
                      estiloBotao="secundario"
                      confirmar="Desfazer o pagamento desta conta?"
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
                      confirmar={`Excluir a conta "${d.descricao}"?`}
                    >
                      <input type="hidden" name="despesaId" value={d.id} />
                    </Formulario>
                  )}
                </div>

                {!d.pagoEm && (
                  <details className="detalhes" data-acao="pagar">
                    <summary>Marcar como paga</summary>
                    <Formulario acao={pagarConta} botao="Confirmar pagamento">
                      <input type="hidden" name="despesaId" value={d.id} />
                      <label>
                        Data do pagamento
                        <input name="pagoEm" type="date" defaultValue={hoje} max={hoje} required />
                      </label>
                      <CampoDinheiro nome="valorPago" rotulo="Valor pago (R$)" valor={d.valor} />
                      <label>
                        Comprovante (opcional)
                        <input name="comprovante" type="file" accept={ACEITA} />
                      </label>
                    </Formulario>
                  </details>
                )}
                {!d.pagoEm && (
                  <details className="detalhes">
                    <summary>{d.pagamentoFixoId ? "Ajustar só este mês" : "Editar"}</summary>
                    <Formulario acao={salvarConta} botao="Salvar">
                      <input type="hidden" name="despesaId" value={d.id} />
                      <CamposConta conta={d} servicos={opcoesServico} />
                    </Formulario>
                  </details>
                )}
                <details className="detalhes">
                  <summary>Anexar arquivo</summary>
                  <Formulario acao={anexarNaConta} botao="Enviar" limparAoSalvar>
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
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
