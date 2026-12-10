import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, CampoDinheiro, Etiqueta, Indicadores, Secao, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { NOMES_ETAPA_COBRANCA } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import { formatarCentavos } from "@/lib/dinheiro";
import { formatarDataHora, hojeManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { previaMedicao } from "@/nucleo/medicoes";
import { desfazerReceber, enviarValor, excluir, fechar, guardarNota, incluir, receber, retirar } from "../actions";

export default async function Medicao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ator = await exigirPagina("medicoes.gerenciar");
  const m = await ouNaoEncontrado(previaMedicao(ator, id));
  const aberta = m.status === "ABERTA";
  const hoje = hojeManaus();
  const ids = (
    <>
      <input type="hidden" name="medicaoId" value={m.id} />
      <input type="hidden" name="contratoId" value={m.contrato.id} />
    </>
  );
  const c = m.cobranca;

  return (
    <>
      <Cabecalho
        trilha={[
          { nome: "Início", href: "/" },
          { nome: m.contrato.nome, href: `/contratos/${m.contrato.id}` },
          { nome: "Medição" },
        ]}
        titulo={
          <>
            Medição de {nomeReferencia(m.referencia)}{" "}
            {aberta ? (
              <Etiqueta cor="andamento">Em montagem</Etiqueta>
            ) : (
              <Etiqueta cor="pago">Fechada{m.fechadaEm ? ` em ${formatarDataHora(m.fechadaEm)}` : ""}</Etiqueta>
            )}
          </>
        }
        meta={
          aberta
            ? "Inclua os serviços autorizados pela fiscal. O saldo do contrato só cai quando você fechar a medição."
            : undefined
        }
      />

      <Indicadores
        rotulo="Valores da medição"
        itens={
          aberta
            ? [
                { rotulo: "Total da medição", centavos: m.total, destaque: true, nota: `${m.servicos.length} ${m.servicos.length === 1 ? "serviço" : "serviços"}` },
                { rotulo: "Saldo hoje", centavos: m.saldoAtual },
                { rotulo: "Saldo depois de fechar", centavos: m.saldoDepois, alerta: m.ultrapassaLimite },
              ]
            : [
                { rotulo: "Total da medição", centavos: m.total, destaque: true, nota: `${m.servicos.length} ${m.servicos.length === 1 ? "serviço" : "serviços"}` },
                { rotulo: "Saldo atual do contrato", centavos: m.saldoAtual },
              ]
        }
      />

      {c && (
        <section className={`passo ${c.etapa === "RECEBIDA" ? "passo-concluido" : ""}`}>
          <h2 style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center", marginBottom: "1.1rem" }}>
            Nota e recebimento{" "}
            <Etiqueta cor={c.etapa === "RECEBIDA" ? "pago" : "vencendo"}>{NOMES_ETAPA_COBRANCA[c.etapa]}</Etiqueta>
          </h2>
          <ol className="etapas">
            <li className={c.valorEnviadoEm ? "feito" : "atual"}>
              <span className="etapas-titulo">Enviar o valor final para a empresa da nota</span>
              {c.valorEnviadoEm ? (
                <span className="suave">Valor enviado em {dataCurta(c.valorEnviadoEm)}.</span>
              ) : (
                <Formulario acao={enviarValor} botao="Marcar como enviado" variante="linha">
                  {ids}
                  <label>
                    em <input name="data" type="date" defaultValue={hoje} max={hoje} required />
                  </label>
                </Formulario>
              )}
            </li>
            <li className={c.notaData ? "feito" : c.valorEnviadoEm ? "atual" : ""}>
              <span className="etapas-titulo">Guardar a nota emitida</span>
              {c.notaData ? (
                <span className="suave">
                  Guardada: nota nº {c.notaNumero} de {dataCurta(c.notaData)}.
                </span>
              ) : (
                <Formulario acao={guardarNota} botao="Guardar nota">
                  {ids}
                  <div className="campos-2">
                    <label>
                      Número da nota
                      <input name="numero" required />
                    </label>
                    <label>
                      Data da nota
                      <input name="data" type="date" defaultValue={hoje} max={hoje} required />
                    </label>
                  </div>
                  <label>
                    Arquivo da nota (PDF ou foto)
                    <input name="arquivo" type="file" accept="application/pdf,image/*" />
                  </label>
                </Formulario>
              )}
              {c.anexos.map((a) => (
                <a key={a.id} href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" className="pequeno">
                  {a.nomeOriginal}
                </a>
              ))}
            </li>
            <li className={c.recebidoEm ? "feito" : c.notaData ? "atual" : ""}>
              <span className="etapas-titulo">Registrar o valor recebido</span>
              {c.recebidoEm ? (
                <>
                  <span className="suave">
                    Recebido <Valor centavos={c.valorRecebido} /> em {dataCurta(c.recebidoEm)}
                    {c.valorRecebido != null && c.valorRecebido < m.total && (
                      <> (diferença de {formatarCentavos(m.total - c.valorRecebido)}, retenções)</>
                    )}
                    .
                  </span>
                  <div>
                    <Formulario
                      acao={desfazerReceber}
                      botao="Corrigir"
                      variante="linha"
                      estiloBotao="secundario"
                      confirmar="Desfazer o recebimento para registrar de novo?"
                    >
                      {ids}
                    </Formulario>
                  </div>
                </>
              ) : c.notaData ? (
                <Formulario acao={receber} botao="Registrar recebimento">
                  {ids}
                  <div className="campos-2">
                    <CampoDinheiro nome="valor" rotulo="Valor que entrou na conta (R$)" valor={m.total} />
                    <label>
                      Data
                      <input name="data" type="date" defaultValue={hoje} max={hoje} required />
                    </label>
                  </div>
                </Formulario>
              ) : (
                <span className="suave">Disponível depois de guardar a nota.</span>
              )}
            </li>
          </ol>
        </section>
      )}

      {aberta && m.ultrapassaLimite && (
        <p className="aviso aviso-erro" role="alert" style={{ marginBottom: "1.5rem" }}>
          <span>
            A medição passa do saldo do contrato em {formatarCentavos(m.total - m.saldoAtual)}. Retire serviços ou ajuste
            valores antes de fechar.
          </span>
        </p>
      )}

      <div className={aberta ? "colunas" : undefined}>
        <div>
          <Secao titulo="Serviços nesta medição">
            {m.servicos.length === 0 ? (
              <Vazio titulo="Nenhum serviço incluído ainda.">
                {aberta ? "Inclua os serviços autorizados listados ao lado." : undefined}
              </Vazio>
            ) : (
              <ul className="lista">
                {m.servicos.map((s) => (
                  <li key={s.id} className="linha">
                    <span>
                      <Link href={`/servicos/${s.id}`} className="linha-titulo">
                        nº {s.numero} · {s.titulo}
                      </Link>
                      <span className="linha-sub">{s.local}</span>
                    </span>
                    <span className="linha-valor" style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                      <Valor centavos={s.valorFinal} />
                      {aberta && (
                        <Formulario acao={retirar} botao="Retirar" variante="linha" estiloBotao="secundario">
                          {ids}
                          <input type="hidden" name="servicoId" value={s.id} />
                        </Formulario>
                      )}
                    </span>
                  </li>
                ))}
                <li className="linha" style={{ fontWeight: 650 }}>
                  <span>Total</span>
                  <span className="linha-valor" style={{ paddingRight: aberta ? "5.6rem" : 0 }}>
                    <Valor centavos={m.total} />
                  </span>
                </li>
              </ul>
            )}
          </Secao>

          {aberta && (
            <section className="passo">
              <h2>Fechar a medição</h2>
              <p>
                Ao fechar, o total de {formatarCentavos(m.total)} sai do saldo do contrato e os serviços ficam marcados
                como cobrados. Depois de fechada, a medição não pode mais ser alterada.
              </p>
              <Formulario
                acao={fechar}
                botao="Fechar medição"
                enviando="Fechando…"
                confirmar={`Fechar a medição de ${nomeReferencia(m.referencia)} com ${formatarCentavos(m.total)}? O saldo do contrato vai cair e não dá para desfazer.`}
              >
                {ids}
                <input type="hidden" name="referencia" value={m.referencia} />
              </Formulario>
              <details className="abrir abrir-perigo" style={{ marginTop: "1rem" }}>
                <summary>Abriu por engano?</summary>
                <Formulario
                  acao={excluir}
                  botao="Excluir esta medição"
                  estiloBotao="perigo"
                  confirmar="Excluir a medição? Os serviços voltam para a lista de autorizados."
                >
                  {ids}
                </Formulario>
              </details>
            </section>
          )}
        </div>

        {aberta && (
          <aside className="colunas-lado">
            <Secao titulo="Autorizados que podem entrar">
              {m.disponiveis.length === 0 ? (
                <Vazio titulo="Nenhum outro serviço autorizado.">
                  Os serviços aparecem aqui depois que a fiscal autoriza.
                </Vazio>
              ) : (
                <ul className="lista">
                  {m.disponiveis.map((s) => (
                    <li key={s.id} className="linha">
                      <span>
                        <Link href={`/servicos/${s.id}`} className="linha-titulo">
                          nº {s.numero} · {s.titulo}
                        </Link>
                        <span className="linha-sub">
                          <Valor centavos={s.valorFinal} />
                        </span>
                      </span>
                      <Formulario acao={incluir} botao="Incluir" variante="linha">
                        {ids}
                        <input type="hidden" name="servicoId" value={s.id} />
                      </Formulario>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          </aside>
        )}
      </div>
    </>
  );
}
