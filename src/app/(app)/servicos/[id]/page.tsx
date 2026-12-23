import Link from "next/link";
import { Check, Coins, SquarePen } from "lucide-react";
import { CampoArquivos } from "@/componentes/CampoArquivos";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, CampoDinheiro, Etiqueta, EtiquetaStatus, Secao, Valor, Vazio } from "@/componentes/ui";
import { nomeReferencia } from "@/dominio/medicao";
import { pode } from "@/dominio/permissoes";
import { podeNoStatus, type StatusServico } from "@/dominio/servico";
import { somarDias } from "@/dominio/calendario";
import { formatarData, hojeManaus, mesAtualManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { listarMedicoes } from "@/nucleo/medicoes";
import { NOMES_TIPO_CUSTO, obterServico, type CustoDTO } from "@/nucleo/servicos";
import {
  aprovar,
  aprovarItem,
  autorizar,
  cancelar,
  mudarCusto,
  novoCusto,
  orcar,
  removerItem,
  salvarDados,
} from "../actions";
import { gerarConta } from "../../contas/actions";
import { incluirPelaFicha } from "../../medicoes/actions";
import { AnexosServico, FORMATOS_SERVICO } from "./AnexosServico";
import { ContasServico, ValoresServico } from "./FinanceiroServico";
import { HistoricoServico } from "./HistoricoServico";

const CAMINHO: { status: StatusServico; nome: string }[] = [
  { status: "REGISTRADO", nome: "Registrado" },
  { status: "ORCADO", nome: "Orçado" },
  { status: "APROVADO", nome: "Aprovado" },
  { status: "AUTORIZADO", nome: "Autorizado pela fiscal" },
  { status: "MEDIDO", nome: "Cobrado" },
];

function Caminho({ status }: { status: StatusServico }) {
  if (status === "CANCELADO") return null;
  const atual = CAMINHO.findIndex((c) => c.status === status);
  return (
    <>
    <p className="caminho-legenda">
      Etapa {atual + 1} de {CAMINHO.length}: <strong>{CAMINHO[atual].nome}</strong>
    </p>
    <ol className="caminho" aria-label="Etapas do serviço">
      {CAMINHO.map((c, i) => (
        <li
          key={c.status}
          className={i < atual || status === "MEDIDO" ? "feito" : i === atual ? "atual" : ""}
          aria-current={i === atual ? "step" : undefined}
        >
          <span className="caminho-marca" aria-hidden="true">
            {i < atual || status === "MEDIDO" ? <Check strokeWidth={3} /> : i + 1}
          </span>
          {c.nome}
        </li>
      ))}
    </ol>
    </>
  );
}

function CamposCusto({ custo }: { custo?: CustoDTO }) {
  return (
    <>
      <div className="campos-2">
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
        <CampoDinheiro nome="valor" rotulo="Valor (R$)" valor={custo?.valor} />
      </div>
      <label>
        Descrição
        <input name="descricao" defaultValue={custo?.descricao} placeholder="Ex.: 40 telhas fibrocimento" required />
      </label>
      <label>
        Fornecedor / quem executa
        <input name="fornecedor" defaultValue={custo?.fornecedor ?? ""} placeholder="Ex.: Loja X" />
      </label>
    </>
  );
}

export default async function FichaServico({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ novo?: string; semEnviar?: string | string[] }>;
}) {
  const [{ id }, aviso] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("servicos.ver");
  const s = await ouNaoEncontrado(obterServico(ator, id));
  const semEnviar = [aviso.semEnviar ?? []].flat();
  const ehAdmin = s.verFinanceiro;
  // Serviço autorizado e fora da medição: o ADMIN já inclui daqui.
  const podeIncluir = ehAdmin && s.status === "AUTORIZADO" && !s.medicao;
  const medicaoAberta = podeIncluir
    ? (await listarMedicoes(ator, s.contrato.id)).find((m) => m.status === "ABERTA")
    : undefined;
  const sid = <input type="hidden" name="servicoId" value={s.id} />;

  const podeCustos = pode(ator.papel, "servicos.custos") && podeNoStatus(s.status, "custos");
  const podeEditar = pode(ator.papel, "servicos.registrar") && podeNoStatus(s.status, "editar");
  const podeCancelar = pode(ator.papel, "servicos.cancelar") && podeNoStatus(s.status, "cancelar");
  const linkMedicao = ehAdmin && s.medicao && (
    <Link href={`/medicoes/${s.medicao.id}`}>{nomeReferencia(s.medicao.referencia)}</Link>
  );

  // Quem age agora? Se for a pessoa logada, o bloco ganha destaque.
  const temAcaoAqui =
    ((s.status === "REGISTRADO" || s.status === "ORCADO") && pode(ator.papel, "servicos.orcamento")) ||
    (s.status === "ORCADO" && pode(ator.papel, "servicos.aprovar")) ||
    (s.status === "APROVADO" && pode(ator.papel, "servicos.autorizacaoFiscal"));
  const classePasso =
    s.status === "MEDIDO" ? "passo passo-concluido" : temAcaoAqui ? "passo" : "passo passo-parado";

  return (
    <>
      {(aviso.novo || semEnviar.length > 0) && (
        <div className="avisos-topo">
          {aviso.novo && (
            <p className="aviso aviso-ok" role="status">
              <span>Serviço registrado. Agora lance em Custos as cotações e a mão de obra.</span>
            </p>
          )}
          {semEnviar.length > 0 && (
            <p className="aviso aviso-erro" role="alert">
              <span>
                {semEnviar.length === 1 ? "1 foto não foi enviada" : `${semEnviar.length} fotos não foram enviadas`}:{" "}
                <strong>{semEnviar.join(", ")}</strong>. O arquivo pode estar com defeito ou em formato não aceito. Tire
                ou escolha outra foto em Fotos e documentos.
              </span>
            </p>
          )}
        </div>
      )}

      <Cabecalho
        trilha={[
          { nome: "Início", href: "/" },
          { nome: s.contrato.nome, href: `/contratos/${s.contrato.id}` },
          { nome: `Serviço nº ${s.numero}` },
        ]}
        titulo={s.titulo}
        meta={
          <span className="cabecalho-servico">
            <EtiquetaStatus status={s.status} />
            <span>{s.local}</span>
            <span>
              Registrado por {s.criadoPor} em {formatarData(s.criadoEm)}
            </span>
          </span>
        }
      />

      <Caminho status={s.status} />

      <div className="colunas">
        <div>
          {s.descricao && <p className="descricao">{s.descricao}</p>}

          {/* ---------- próximo passo ---------- */}
          <section className={classePasso}>
            {(s.status === "REGISTRADO" || s.status === "ORCADO") && (
              <>
                <h2>{s.status === "REGISTRADO" ? "Falta o orçamento" : "Falta a aprovação"}</h2>
                {s.status === "ORCADO" && (
                  <p>
                    Orçamento de{" "}
                    <strong>
                      <Valor centavos={s.valorOrcado} />
                    </strong>
                    . {ehAdmin ? "Confira os custos e defina o valor final." : "Agora é com o administrador."}
                  </p>
                )}
                {s.status === "REGISTRADO" && !pode(ator.papel, "servicos.orcamento") && (
                  <p>Está com a equipe de orçamento. Depois segue para aprovação.</p>
                )}
                {pode(ator.papel, "servicos.orcamento") &&
                  (() => {
                    const form = (
                      <Formulario acao={orcar} botao={s.status === "ORCADO" ? "Corrigir orçamento" : "Registrar orçamento"}>
                        {sid}
                        <CampoDinheiro nome="valor" rotulo="Valor total do orçamento (R$)" valor={s.valorOrcado} />
                        <CampoArquivos nome="calculo" rotulo="Cálculo do orçamento (opcional)" accept={FORMATOS_SERVICO} />
                      </Formulario>
                    );
                    return s.status === "ORCADO" ? (
                      <details className="abrir">
                        <summary>Corrigir o orçamento</summary>
                        {form}
                      </details>
                    ) : (
                      form
                    );
                  })()}
              </>
            )}

            {s.status === "ORCADO" && pode(ator.papel, "servicos.aprovar") && (
              <div className="bloco-admin">
                <h3>Aprovar e definir o valor final</h3>
                <p>
                  {s.custos.length === 0 ? (
                    "Nenhum custo foi lançado neste serviço ainda."
                  ) : (
                    <>
                      Custos lançados: <Valor centavos={s.totais.custosAprovados + s.totais.custosPendentes} />. Ao aprovar o
                      serviço, você aprova também todos esses custos.
                    </>
                  )}
                </p>
                <Formulario acao={aprovar} botao="Aprovar serviço" enviando="Aprovando…">
                  {sid}
                  <CampoDinheiro nome="valorFinal" rotulo="Valor final a cobrar (R$)" />
                </Formulario>
              </div>
            )}

            {s.status === "APROVADO" && (
              <>
                <h2>Falta a autorização da fiscal</h2>
                <p>
                  {pode(ator.papel, "servicos.autorizacaoFiscal")
                    ? "Quando a fiscal autorizar, registre a data aqui. Depois disso o serviço já pode ser cobrado."
                    : "Quando a fiscal autorizar, o serviço já pode ser cobrado."}
                </p>
                {pode(ator.papel, "servicos.autorizacaoFiscal") && (
                  <Formulario acao={autorizar} botao="Registrar autorização">
                    {sid}
                    <div className="campos-2">
                      <label>
                        Data da autorização
                        <input name="data" type="date" defaultValue={hojeManaus()} max={hojeManaus()} required />
                      </label>
                      <label>
                        Referência (nº do ofício, e-mail)
                        <input name="referencia" />
                      </label>
                    </div>
                    <CampoArquivos nome="documento" rotulo="Documento da autorização (opcional)" accept={FORMATOS_SERVICO} />
                  </Formulario>
                )}
              </>
            )}

            {s.status === "AUTORIZADO" && (
              <>
                <h2>{!ehAdmin ? "Autorização registrada" : s.medicao ? "Já está na medição" : "Pronto para cobrar"}</h2>
                <p>
                  Autorizado pela fiscal em {s.autorizacaoData ? formatarData(s.autorizacaoData, true) : "—"}
                  {s.autorizacaoReferencia ? ` (${s.autorizacaoReferencia})` : ""}.{" "}
                  {ehAdmin && (s.medicao ? <>Entra na cobrança de {linkMedicao} quando a medição for fechada.</> : "Inclua na medição do mês.")}
                </p>
                {podeIncluir &&
                  (medicaoAberta ? (
                    <Formulario acao={incluirPelaFicha} botao={`Incluir na medição de ${nomeReferencia(medicaoAberta.referencia)}`} enviando="Incluindo…">
                      {sid}
                      <input type="hidden" name="contratoId" value={s.contrato.id} />
                      <input type="hidden" name="medicaoId" value={medicaoAberta.id} />
                    </Formulario>
                  ) : (
                    <Formulario acao={incluirPelaFicha} botao="Abrir a medição e incluir" enviando="Abrindo…">
                      {sid}
                      <input type="hidden" name="contratoId" value={s.contrato.id} />
                      <label>
                        Mês da medição
                        <input name="referencia" type="month" defaultValue={mesAtualManaus()} required />
                      </label>
                      <p className="dica">Ainda não há medição aberta neste contrato. Ela já começa com este serviço.</p>
                    </Formulario>
                  ))}
              </>
            )}

            {s.status === "MEDIDO" && (
              <>
                <h2>Serviço cobrado</h2>
                {linkMedicao && <p>Cobrado na medição de {linkMedicao}.</p>}
              </>
            )}

            {s.status === "CANCELADO" && (
              <>
                <h2>Serviço cancelado</h2>
                <p>Veja o motivo no histórico.</p>
              </>
            )}
          </section>

          {/* ---------- custos ---------- */}
          <Secao
            titulo="Custos"
            icone={<Coins aria-hidden="true" />}
            extra={
              <span className="suave pequeno">
                aprovados <Valor centavos={s.totais.custosAprovados} />
              </span>
            }
          >
            {s.custos.length === 0 ? (
              <Vazio titulo="Nenhum custo lançado.">
                {podeCustos ? "Lance as cotações e a mão de obra aqui embaixo." : undefined}
              </Vazio>
            ) : (
              <ul className="lista lista-custos">
                {s.custos.map((c) => (
                  <li key={c.id}>
                    <div className="linha">
                      <span>
                        <span className="linha-titulo">{c.descricao}</span>
                        <span className="linha-sub">
                          <span>{NOMES_TIPO_CUSTO[c.tipo]}</span>
                          {c.fornecedor && <span>{c.fornecedor}</span>}
                        </span>
                      </span>
                      <span className="linha-valor">
                        <Valor centavos={c.valor} />
                      </span>
                      <span className="linha-marcas">
                        {c.aprovado ? (
                          <Etiqueta cor="pago">Aprovado</Etiqueta>
                        ) : (
                          <Etiqueta cor="vencendo">{c.substituiId ? "Mudança: falta aprovação" : "Falta aprovação"}</Etiqueta>
                        )}
                        {c.temConta && <Etiqueta cor="andamento">Em contas a pagar</Etiqueta>}
                      </span>
                    </div>
                    <div className="acoes-linha">
                      {!c.aprovado && pode(ator.papel, "servicos.aprovar") && podeNoStatus(s.status, "custos") && (
                        <Formulario acao={aprovarItem} botao="Aprovar" variante="linha">
                          {sid}
                          <input type="hidden" name="itemId" value={c.id} />
                        </Formulario>
                      )}
                      {ehAdmin && c.aprovado && !c.temConta && (
                        <Formulario acao={gerarConta} botao="Gerar conta a pagar" variante="linha" estiloBotao="secundario">
                          {sid}
                          <input type="hidden" name="itemId" value={c.id} />
                          <label>
                            vence em <input name="vencimento" type="date" defaultValue={somarDias(hojeManaus(), 7)} required />
                          </label>
                        </Formulario>
                      )}
                      {podeCustos && (
                        <details className="abrir">
                          <summary>{c.aprovado && !ehAdmin ? "Mudou o valor? Peça a alteração" : "Alterar"}</summary>
                          <Formulario acao={mudarCusto} botao="Salvar alteração">
                            {sid}
                            <input type="hidden" name="itemId" value={c.id} />
                            <CamposCusto custo={c} />
                          </Formulario>
                        </details>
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
                  </li>
                ))}
              </ul>
            )}

            {podeCustos && (
              <details className="abrir abrir-painel" open={s.custos.length === 0}>
                <summary>Lançar custo</summary>
                <Formulario acao={novoCusto} botao="Lançar custo">
                  {sid}
                  <CamposCusto />
                  <CampoArquivos nome="cotacao" rotulo="Cotação ou proposta da loja (opcional)" accept={FORMATOS_SERVICO} />
                </Formulario>
              </details>
            )}

            {s.custosAnteriores.length > 0 && (
              <details className="abrir esp-acima-2">
                <summary>Custos substituídos ou retirados ({s.custosAnteriores.length})</summary>
                <ul className="lista">
                  {s.custosAnteriores.map((c) => (
                    <li key={c.id} className="linha suave">
                      <span>{c.descricao}</span>
                      <span className="cifra">
                        <Valor centavos={c.valor} />
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Secao>

          <ContasServico servico={s} />
          <AnexosServico servico={s} ator={ator} />
        </div>

        <aside className="colunas-lado">
          <ValoresServico servico={s} />

          {(podeEditar || podeCancelar) && (
            <Secao titulo="Dados do serviço" icone={<SquarePen aria-hidden="true" />}>
              <div className="pilha-detalhes">
                {podeEditar && (
                  <details className="abrir">
                    <summary>Editar dados do serviço</summary>
                    <Formulario acao={salvarDados} botao="Salvar alterações">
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
                {podeCancelar && (
                  <details className="abrir abrir-perigo">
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
              </div>
            </Secao>
          )}

          <HistoricoServico historico={s.historico} />
        </aside>
      </div>
    </>
  );
}
