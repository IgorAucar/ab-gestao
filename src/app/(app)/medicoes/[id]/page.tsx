import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { Etiqueta, Numero, Valor } from "@/componentes/ui";
import { nomeReferencia } from "@/dominio/medicao";
import { formatarCentavos } from "@/lib/dinheiro";
import { formatarDataHora } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { previaMedicao } from "@/nucleo/medicoes";
import { excluir, fechar, incluir, retirar } from "../actions";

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
