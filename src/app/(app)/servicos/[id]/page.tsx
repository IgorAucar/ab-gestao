import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { CampoDinheiro, Etiqueta, EtiquetaStatus, Numero, Valor } from "@/componentes/ui";
import { nomeReferencia } from "@/dominio/medicao";
import { pode } from "@/dominio/permissoes";
import { podeNoStatus } from "@/dominio/servico";
import { somarDias } from "@/dominio/calendario";
import { COR_SITUACAO, NOMES_SITUACAO } from "@/dominio/financeiro";
import { formatarData, formatarDataHora, hojeManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { NOMES_TIPO_ANEXO } from "@/nucleo/anexos";
import { NOMES_TIPO_CUSTO, obterServico, type CustoDTO } from "@/nucleo/servicos";
import {
  ajustarValorFinal,
  apagarAnexo,
  aprovar,
  aprovarItem,
  autorizar,
  cancelar,
  enviarAnexos,
  mudarCusto,
  novoCusto,
  orcar,
  removerItem,
  salvarDados,
} from "../actions";
import { gerarConta } from "../../contas/actions";

const ACEITA = "image/*,application/pdf,.doc,.docx,.xls,.xlsx";

function CamposCusto({ custo }: { custo?: CustoDTO }) {
  return (
    <>
      <label>
        Tipo
        <select name="tipo" defaultValue={custo?.tipo ?? "MATERIAL"}>
          {Object.entries(NOMES_TIPO_CUSTO).map(([tipo, nome]) => (
            <option key={tipo} value={tipo}>
              {nome}
            </option>
          ))}
        </select>
      </label>
      <label>
        Descrição
        <input name="descricao" defaultValue={custo?.descricao} placeholder="Ex.: 40 telhas fibrocimento" required />
      </label>
      <label>
        Fornecedor / quem executa
        <input name="fornecedor" defaultValue={custo?.fornecedor ?? ""} placeholder="Ex.: Loja X" />
      </label>
      <CampoDinheiro nome="valor" rotulo="Valor (R$)" valor={custo?.valor} />
    </>
  );
}

function tamanho(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

export default async function FichaServico({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ novo?: string; fotosFalharam?: string }>;
}) {
  const [{ id }, aviso] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("servicos.ver");
  const s = await ouNaoEncontrado(obterServico(ator, id));
  const ehAdmin = s.verFinanceiro;
  const sid = <input type="hidden" name="servicoId" value={s.id} />;

  const podeCustos = pode(ator.papel, "servicos.custos") && podeNoStatus(s.status, "custos");
  const podeAnexar = pode(ator.papel, "servicos.anexar") && s.status !== "CANCELADO";

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${s.contrato.id}`}>{s.contrato.nome}</Link> / Serviço nº{" "}
        {s.numero}
      </p>

      {aviso.novo && <p className="aviso aviso-ok">Serviço registrado. Agora lance as cotações e a mão de obra.</p>}
      {aviso.fotosFalharam && (
        <p className="aviso aviso-erro">
          {aviso.fotosFalharam} foto(s) não foram enviadas (formato ou tamanho). Tente de novo em Anexos.
        </p>
      )}

      <h1>
        nº {s.numero} · {s.titulo}
      </h1>
      <p className="cabecalho-servico">
        <EtiquetaStatus status={s.status} />
        <span className="suave">
          {s.local} · registrado por {s.criadoPor} em {formatarData(s.criadoEm)}
        </span>
      </p>
      {s.descricao && <p className="descricao">{s.descricao}</p>}

      {/* ---------- próximo passo ---------- */}
      <section className="cartao passo">
        <h2>Próximo passo</h2>

        {(s.status === "REGISTRADO" || s.status === "ORCADO") && (
          <>
            {s.status === "REGISTRADO" && <p>Aguardando o orçamento inicial.</p>}
            {s.status === "ORCADO" && (
              <p>
                Orçamento: <strong><Valor centavos={s.valorOrcado} /></strong>. Aguardando aprovação do administrador.
              </p>
            )}
            {pode(ator.papel, "servicos.orcamento") && (
              <Formulario acao={orcar} botao={s.status === "ORCADO" ? "Corrigir orçamento" : "Registrar orçamento"}>
                {sid}
                <CampoDinheiro nome="valor" rotulo="Valor total do orçamento (R$)" valor={s.valorOrcado} />
                <label>
                  Cálculo do orçamento (opcional)
                  <input name="calculo" type="file" accept={ACEITA} />
                </label>
              </Formulario>
            )}
          </>
        )}

        {s.status === "ORCADO" && pode(ator.papel, "servicos.aprovar") && (
          <div className="bloco-admin">
            <h3>Aprovar e definir o valor final</h3>
            <p className="suave">
              Custos lançados: <Valor centavos={s.totais.custosAprovados + s.totais.custosPendentes} />. Ao aprovar, os
              custos pendentes também ficam aprovados.
            </p>
            <Formulario acao={aprovar} botao="Aprovar serviço">
              {sid}
              <CampoDinheiro nome="valorFinal" rotulo="Valor final a cobrar (R$)" />
            </Formulario>
          </div>
        )}

        {s.status === "APROVADO" && (
          <>
            <p>Aprovado. Aguardando o aval da fiscal do DNIT.</p>
            {pode(ator.papel, "servicos.autorizacaoFiscal") && (
              <Formulario acao={autorizar} botao="Registrar autorização">
                {sid}
                <label>
                  Data da autorização
                  <input name="data" type="date" defaultValue={hojeManaus()} max={hojeManaus()} required />
                </label>
                <label>
                  Referência (nº do ofício, e-mail, observação)
                  <input name="referencia" />
                </label>
                <label>
                  Documento da autorização (opcional)
                  <input name="documento" type="file" accept={ACEITA} />
                </label>
              </Formulario>
            )}
          </>
        )}

        {s.status === "AUTORIZADO" && (
          <p>
            Autorizado pela fiscal em {s.autorizacaoData ? formatarData(s.autorizacaoData, true) : "—"}
            {s.autorizacaoReferencia ? ` (${s.autorizacaoReferencia})` : ""}.{" "}
            {s.medicao ? (
              <>
                Está na medição de{" "}
                {ehAdmin ? <Link href={`/medicoes/${s.medicao.id}`}>{nomeReferencia(s.medicao.referencia)}</Link> : nomeReferencia(s.medicao.referencia)}{" "}
                (em montagem).
              </>
            ) : (
              "Pronto para entrar na medição do mês."
            )}
          </p>
        )}

        {s.status === "MEDIDO" && s.medicao && (
          <p>
            Cobrado na medição de{" "}
            {ehAdmin ? <Link href={`/medicoes/${s.medicao.id}`}>{nomeReferencia(s.medicao.referencia)}</Link> : nomeReferencia(s.medicao.referencia)}.
          </p>
        )}

        {s.status === "CANCELADO" && <p>Serviço cancelado (veja o motivo no histórico).</p>}
      </section>

      {/* ---------- valores (financeiro só para o ADMIN) ---------- */}
      <section className="numeros">
        <Numero titulo="Orçamento inicial" centavos={s.valorOrcado ?? 0} />
        <Numero titulo="Custos aprovados" centavos={s.totais.custosAprovados} />
        {s.totais.custosPendentes > 0 && <Numero titulo="Custos a aprovar" centavos={s.totais.custosPendentes} alerta />}
        {ehAdmin && s.totais.custoReal > 0 && <Numero titulo="Gasto em contas a pagar" centavos={s.totais.custoReal} />}
        {ehAdmin && s.valorFinal != null && <Numero titulo="Valor final" centavos={s.valorFinal} destaque />}
        {ehAdmin && s.totais.lucro != null && (
          <Numero titulo="Lucro" centavos={s.totais.lucro} alerta={s.totais.lucro < 0} />
        )}
      </section>

      {ehAdmin && podeNoStatus(s.status, "definirValorFinal") && (
        <details className="cartao detalhes">
          <summary>Ajustar valor final</summary>
          <Formulario acao={ajustarValorFinal} botao="Salvar valor final">
            {sid}
            <CampoDinheiro nome="valorFinal" rotulo="Valor final a cobrar (R$)" valor={s.valorFinal} />
          </Formulario>
        </details>
      )}

      {/* ---------- custos ---------- */}
      <section className="cartao">
        <h2>Custos (cotações e mão de obra)</h2>
        {s.custos.length === 0 ? (
          <p className="suave">Nenhum custo lançado.</p>
        ) : (
          <ul className="lista-custos">
            {s.custos.map((c) => (
              <li key={c.id}>
                <div className="custo-linha">
                  <span>
                    <strong>{c.descricao}</strong>
                    <span className="suave">
                      {" "}
                      · {NOMES_TIPO_CUSTO[c.tipo]}
                      {c.fornecedor ? ` · ${c.fornecedor}` : ""}
                    </span>
                  </span>
                  <strong>
                    <Valor centavos={c.valor} />
                  </strong>
                </div>
                <div className="custo-acoes">
                  {c.aprovado ? (
                    <Etiqueta cor="pago">Aprovado</Etiqueta>
                  ) : (
                    <Etiqueta cor="vencendo">{c.substituiId ? "Mudança aguardando aprovação" : "Aguardando aprovação"}</Etiqueta>
                  )}
                  {c.temConta && <Etiqueta cor="andamento">Em contas a pagar</Etiqueta>}
                  {ehAdmin && c.aprovado && !c.temConta && (
                    <Formulario acao={gerarConta} botao="Gerar conta a pagar" variante="linha" estiloBotao="secundario">
                      {sid}
                      <input type="hidden" name="itemId" value={c.id} />
                      <label>
                        vence em <input name="vencimento" type="date" defaultValue={somarDias(hojeManaus(), 7)} required />
                      </label>
                    </Formulario>
                  )}
                  {!c.aprovado && pode(ator.papel, "servicos.aprovar") && podeNoStatus(s.status, "custos") && (
                    <Formulario acao={aprovarItem} botao="Aprovar" variante="linha">
                      {sid}
                      <input type="hidden" name="itemId" value={c.id} />
                    </Formulario>
                  )}
                  {podeCustos && (!c.aprovado || ehAdmin) && (
                    <Formulario
                      acao={removerItem}
                      botao="Retirar"
                      variante="linha"
                      estiloBotao="secundario"
                      confirmar={`Retirar o custo "${c.descricao}"?`}
                    >
                      {sid}
                      <input type="hidden" name="itemId" value={c.id} />
                    </Formulario>
                  )}
                </div>
                {podeCustos && (
                  <details className="detalhes">
                    <summary>{c.aprovado && !ehAdmin ? "Mudou o valor? Pedir alteração" : "Alterar"}</summary>
                    <Formulario acao={mudarCusto} botao="Salvar alteração">
                      {sid}
                      <input type="hidden" name="itemId" value={c.id} />
                      <CamposCusto custo={c} />
                    </Formulario>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}

        {s.custosAnteriores.length > 0 && (
          <details className="detalhes">
            <summary>Custos substituídos ou retirados ({s.custosAnteriores.length})</summary>
            <ul className="lista-simples suave">
              {s.custosAnteriores.map((c) => (
                <li key={c.id}>
                  {c.descricao}: <Valor centavos={c.valor} />
                </li>
              ))}
            </ul>
          </details>
        )}

        {podeCustos && (
          <details className="detalhes" open={s.custos.length === 0}>
            <summary>Lançar custo</summary>
            <Formulario acao={novoCusto} botao="Lançar custo" limparAoSalvar>
              {sid}
              <CamposCusto />
              <label>
                Cotação / proposta da loja (opcional)
                <input name="cotacao" type="file" accept={ACEITA} />
              </label>
            </Formulario>
          </details>
        )}
      </section>

      {/* ---------- contas a pagar ligadas (só ADMIN) ---------- */}
      {ehAdmin && (
        <section className="cartao">
          <h2>Contas a pagar deste serviço</h2>
          {s.contas.length === 0 ? (
            <p className="suave">
              Nenhuma conta ligada. Use "Gerar conta a pagar" num custo aprovado ou ligue uma conta a este serviço em{" "}
              <Link href={`/contratos/${s.contrato.id}/contas`}>Contas a pagar</Link>.
            </p>
          ) : (
            <table className="tabela">
              <tbody>
                {s.contas.map((c) => (
                  <tr key={c.id}>
                    <td>{c.descricao}</td>
                    <td>{formatarData(new Date(`${c.vencimento}T00:00:00Z`), true)}</td>
                    <td className="direita">
                      <Valor centavos={c.valor} />
                    </td>
                    <td className="direita">
                      <Etiqueta cor={COR_SITUACAO[c.situacao]}>{NOMES_SITUACAO[c.situacao]}</Etiqueta>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="suave">
            O lucro usa o valor das contas ligadas; custos aprovados que ainda não viraram conta entram como estimativa
            (<Valor centavos={s.totais.custoEstimado} />).
          </p>
        </section>
      )}

      {/* ---------- anexos ---------- */}
      <section className="cartao">
        <h2>Anexos</h2>
        {s.anexos.length === 0 ? (
          <p className="suave">Nenhum anexo.</p>
        ) : (
          <ul className="lista-anexos">
            {s.anexos.map((a) => (
              <li key={a.id}>
                <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener">
                  {a.mime.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/anexos/${a.id}`} alt={a.nomeOriginal} className="miniatura" loading="lazy" />
                  ) : (
                    <span className="icone-arquivo">{a.nomeOriginal.split(".").pop()?.toUpperCase()}</span>
                  )}
                </a>
                <div>
                  <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener">
                    {a.nomeOriginal}
                  </a>
                  <div className="suave">
                    {NOMES_TIPO_ANEXO[a.tipo as keyof typeof NOMES_TIPO_ANEXO] ?? a.tipo} · {tamanho(a.tamanho)} · {a.enviadoPor},{" "}
                    {formatarDataHora(a.criadoEm)}
                  </div>
                  {(a.enviadoPorId === ator.id || ehAdmin) && (
                    <Formulario
                      acao={apagarAnexo}
                      botao="Apagar"
                      variante="linha"
                      estiloBotao="secundario"
                      confirmar={`Apagar o anexo "${a.nomeOriginal}"?`}
                    >
                      {sid}
                      <input type="hidden" name="anexoId" value={a.id} />
                    </Formulario>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {podeAnexar && (
          <details className="detalhes">
            <summary>Enviar anexo</summary>
            <Formulario acao={enviarAnexos} botao="Enviar" limparAoSalvar>
              {sid}
              <label>
                Tipo
                <select name="tipo" defaultValue="FOTO">
                  {Object.entries(NOMES_TIPO_ANEXO).map(([tipo, nome]) => (
                    <option key={tipo} value={tipo}>
                      {nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Arquivos (fotos, PDF, Word, Excel — até 15 MB cada)
                <input name="arquivos" type="file" accept={ACEITA} multiple required />
              </label>
            </Formulario>
          </details>
        )}
      </section>

      {/* ---------- editar / cancelar ---------- */}
      {pode(ator.papel, "servicos.registrar") && podeNoStatus(s.status, "editar") && (
        <details className="cartao detalhes">
          <summary>Editar dados do serviço</summary>
          <Formulario acao={salvarDados} botao="Salvar">
            {sid}
            <label>
              O que é o serviço
              <input name="titulo" defaultValue={s.titulo} required />
            </label>
            <label>
              Local
              <input name="local" defaultValue={s.local} required />
            </label>
            <label>
              Detalhes
              <textarea name="descricao" rows={3} defaultValue={s.descricao ?? ""} />
            </label>
          </Formulario>
        </details>
      )}

      {pode(ator.papel, "servicos.cancelar") && podeNoStatus(s.status, "cancelar") && (
        <details className="cartao detalhes">
          <summary>Cancelar serviço</summary>
          <Formulario
            acao={cancelar}
            botao="Cancelar serviço"
            estiloBotao="perigo"
            confirmar="Cancelar este serviço? Ele sai da medição em montagem, se estiver nela."
          >
            {sid}
            <label>
              Motivo
              <input name="motivo" required />
            </label>
          </Formulario>
        </details>
      )}

      {/* ---------- histórico ---------- */}
      <section className="cartao">
        <h2>Histórico</h2>
        <ol className="historico">
          {s.historico.map((h) => (
            <li key={h.id}>
              <span className="suave">{formatarDataHora(h.criadoEm)}</span> · <strong>{h.usuario}</strong>: {h.acao}
              {h.detalhe ? <span className="suave"> — {h.detalhe}</span> : null}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
