import Link from "next/link";
import { CampoArquivos } from "@/componentes/CampoArquivos";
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
            ? "Inclua os serviços que a fiscal autorizou. O saldo do contrato só muda quando você fechar a medição."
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
          <h2 className="titulo-com-selo">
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
                  <CampoArquivos nome="arquivo" rotulo="Arquivos da nota (PDF ou foto)" accept="application/pdf,image/*" />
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
                <span className="suave">Guarde a nota primeiro.</span>
              )}
            </li>
          </ol>
        </section>
      )}

      {aberta && m.ultrapassaLimite && (
        <p className="aviso aviso-erro esp-abaixo-6" role="alert">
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
                {aberta ? "Escolha em “Prontos para incluir”." : undefined}
              </Vazio>
            ) : (
              <ul className="lista">
                {m.servicos.map((s) => (
                  <li key={s.id} className="linha">
                    <span>
                      <Link href={`/servicos/${s.id}`} className="linha-titulo">
                        {s.titulo}
                      </Link>
                      <span className="linha-sub">
                        <span>nº {s.numero}</span>
                        <span>{s.local}</span>
                      </span>
                    </span>
                    <span className="linha-valor linha-valor-acoes">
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
                <li className="linha linha-total">
                  <span>Total</span>
                  <span className={`linha-valor ${aberta ? "linha-valor-recuo" : ""}`}>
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
                Ao fechar, o total de {formatarCentavos(m.total)} sai do saldo do contrato e os serviços passam
                para Cobrados. Depois disso, a medição não pode mais ser alterada.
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
              <details className="abrir abrir-perigo esp-acima-4">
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
            <Secao titulo="Prontos para incluir">
              {m.disponiveis.length === 0 ? (
                <Vazio titulo="Nenhum serviço para incluir.">
                  Quando a fiscal autorizar um serviço, ele aparece aqui.
                </Vazio>
              ) : (
                <ul className="lista">
                  {m.disponiveis.map((s) => (
                    <li key={s.id} className="linha">
                      <span>
                        <Link href={`/servicos/${s.id}`} className="linha-titulo">
                          {s.titulo}
                        </Link>
                        <span className="linha-sub">
                          <span>nº {s.numero}</span>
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
