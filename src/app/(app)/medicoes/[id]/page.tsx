import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { CampoDinheiro, Etiqueta, Numero, Valor } from "@/componentes/ui";
import { NOMES_ETAPA_COBRANCA } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import { formatarCentavos } from "@/lib/dinheiro";
import { formatarData, formatarDataHora, hojeManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { previaMedicao } from "@/nucleo/medicoes";
import { desfazerReceber, enviarValor, excluir, fechar, guardarNota, incluir, receber, retirar } from "../actions";

function dataCurta(texto: string) {
  return formatarData(new Date(`${texto}T00:00:00Z`), true);
}

export default async function Medicao({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ator = await exigirPagina("medicoes.gerenciar");
  const m = await ouNaoEncontrado(previaMedicao(ator, id));
  const aberta = m.status === "ABERTA";
  const ids = (
    <>
      <input type="hidden" name="medicaoId" value={m.id} />
      <input type="hidden" name="contratoId" value={m.contrato.id} />
    </>
  );

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${m.contrato.id}`}>{m.contrato.nome}</Link> / Medição
      </p>
      <h1>
        Medição de {nomeReferencia(m.referencia)}{" "}
        {aberta ? (
          <Etiqueta cor="andamento">Em montagem</Etiqueta>
        ) : (
          <Etiqueta cor="pago">Fechada{m.fechadaEm ? ` em ${formatarDataHora(m.fechadaEm)}` : ""}</Etiqueta>
        )}
      </h1>

      <section className="numeros">
        <Numero titulo="Total da medição" centavos={m.total} destaque />
        {aberta ? (
          <>
            <Numero titulo="Saldo hoje" centavos={m.saldoAtual} />
            <Numero titulo="Saldo depois de fechar" centavos={m.saldoDepois} alerta={m.ultrapassaLimite} />
          </>
        ) : (
          <Numero titulo="Saldo atual do contrato" centavos={m.saldoAtual} />
        )}
      </section>

      {m.cobranca && (
        <section className="cartao passo">
          <h2>
            Nota e recebimento{" "}
            <Etiqueta cor={m.cobranca.etapa === "RECEBIDA" ? "pago" : "vencendo"}>{NOMES_ETAPA_COBRANCA[m.cobranca.etapa]}</Etiqueta>
          </h2>
          <ol className="etapas-cobranca">
            <li className={m.cobranca.valorEnviadoEm ? "feito" : ""}>
              <strong>1. Enviar o valor final para a empresa da nota</strong>
              {m.cobranca.valorEnviadoEm ? (
                <span className="suave"> — enviado em {dataCurta(m.cobranca.valorEnviadoEm)}</span>
              ) : (
                <Formulario acao={enviarValor} botao="Marcar como enviado" variante="linha">
                  {ids}
                  <label>
                    em <input name="data" type="date" defaultValue={hojeManaus()} max={hojeManaus()} required />
                  </label>
                </Formulario>
              )}
            </li>
            <li className={m.cobranca.notaData ? "feito" : ""}>
              <strong>2. Guardar a nota emitida</strong>
              {m.cobranca.notaData ? (
                <span className="suave">
                  {" "}
                  — nota nº {m.cobranca.notaNumero} de {dataCurta(m.cobranca.notaData)}
                </span>
              ) : (
                <Formulario acao={guardarNota} botao="Guardar nota">
                  {ids}
                  <label>
                    Número da nota
                    <input name="numero" required />
                  </label>
                  <label>
                    Data da nota
                    <input name="data" type="date" defaultValue={hojeManaus()} max={hojeManaus()} required />
                  </label>
                  <label>
                    Arquivo da nota (PDF ou foto)
                    <input name="arquivo" type="file" accept="application/pdf,image/*" />
                  </label>
                </Formulario>
              )}
              {m.cobranca.anexos.map((a) => (
                <div key={a.id}>
                  <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener">
                    {a.nomeOriginal}
                  </a>
                </div>
              ))}
            </li>
            <li className={m.cobranca.recebidoEm ? "feito" : ""}>
              <strong>3. Registrar o valor recebido</strong>
              {m.cobranca.recebidoEm ? (
                <>
                  <span className="suave">
                    {" "}
                    — <Valor centavos={m.cobranca.valorRecebido} /> em {dataCurta(m.cobranca.recebidoEm)}
                    {m.cobranca.valorRecebido != null && m.cobranca.valorRecebido < m.total && (
                      <> (diferença de {formatarCentavos(m.total - m.cobranca.valorRecebido)})</>
                    )}
                  </span>
                  <Formulario acao={desfazerReceber} botao="Corrigir" variante="linha" estiloBotao="secundario" confirmar="Desfazer o recebimento para registrar de novo?">
                    {ids}
                  </Formulario>
                </>
              ) : m.cobranca.notaData ? (
                <Formulario acao={receber} botao="Registrar recebimento">
                  {ids}
                  <CampoDinheiro nome="valor" rotulo="Valor que entrou na conta (R$)" valor={m.total} />
                  <label>
                    Data
                    <input name="data" type="date" defaultValue={hojeManaus()} max={hojeManaus()} required />
                  </label>
                </Formulario>
              ) : (
                <span className="suave"> — depois da nota.</span>
              )}
            </li>
          </ol>
        </section>
      )}

      {aberta && m.ultrapassaLimite && (
        <p className="aviso aviso-erro">
          A medição passa do saldo do contrato em {formatarCentavos(m.total - m.saldoAtual)}. Retire serviços ou ajuste
          valores antes de fechar.
        </p>
      )}

      <section className="cartao">
        <h2>Serviços nesta medição</h2>
        {m.servicos.length === 0 ? (
          <p className="suave">Nenhum serviço incluído ainda.</p>
        ) : (
          <table className="tabela">
            <tbody>
              {m.servicos.map((s) => (
                <tr key={s.id}>
                  <td>
                    <Link href={`/servicos/${s.id}`}>
                      nº {s.numero} · {s.titulo}
                    </Link>
                    <div className="suave">{s.local}</div>
                  </td>
                  <td className="direita">
                    <Valor centavos={s.valorFinal} />
                  </td>
                  {aberta && (
                    <td className="direita">
                      <Formulario acao={retirar} botao="Retirar" variante="linha" estiloBotao="secundario">
                        {ids}
                        <input type="hidden" name="servicoId" value={s.id} />
                      </Formulario>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {aberta && (
        <>
          <section className="cartao">
            <h2>Autorizados que podem entrar</h2>
            {m.disponiveis.length === 0 ? (
              <p className="suave">Nenhum outro serviço autorizado pela fiscal.</p>
            ) : (
              <table className="tabela">
                <tbody>
                  {m.disponiveis.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/servicos/${s.id}`}>
                          nº {s.numero} · {s.titulo}
                        </Link>
                      </td>
                      <td className="direita">
                        <Valor centavos={s.valorFinal} />
                      </td>
                      <td className="direita">
                        <Formulario acao={incluir} botao="Incluir" variante="linha">
                          {ids}
                          <input type="hidden" name="servicoId" value={s.id} />
                        </Formulario>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="cartao">
            <h2>Fechar a medição</h2>
            <p className="suave">
              Ao fechar, o total de {formatarCentavos(m.total)} sai do saldo do contrato e os serviços ficam marcados
              como cobrados. Depois de fechada, a medição não pode mais ser alterada.
            </p>
            <Formulario
              acao={fechar}
              botao="Fechar medição"
              confirmar={`Fechar a medição de ${nomeReferencia(m.referencia)} com ${formatarCentavos(m.total)}? O saldo do contrato vai cair e não dá para desfazer.`}
            >
              {ids}
              <input type="hidden" name="referencia" value={m.referencia} />
            </Formulario>
            <details className="detalhes">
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
        </>
      )}
    </>
  );
}
