import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, Etiqueta, EtiquetaStatus, Regua, Secao, Valor, Vazio } from "@/componentes/ui";
import { NOMES_ETAPA_COBRANCA } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import { pode } from "@/dominio/permissoes";
import type { StatusServico } from "@/dominio/servico";
import { formatarData, mesAtualManaus } from "@/lib/datas";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { obterContrato } from "@/nucleo/contratos";
import { listarMedicoes } from "@/nucleo/medicoes";
import { listarServicos } from "@/nucleo/servicos";
import { novaMedicao } from "../../medicoes/actions";
import { AbasContrato } from "./AbasContrato";

const FILTROS: { chave: string; nome: string; vazio: string; status?: StatusServico[] }[] = [
  {
    chave: "andamento",
    nome: "Em andamento",
    vazio: "Nenhum serviço em andamento.",
    status: ["REGISTRADO", "ORCADO", "APROVADO", "AUTORIZADO"],
  },
  { chave: "medidos", nome: "Cobrados", vazio: "Nenhum serviço cobrado ainda.", status: ["MEDIDO"] },
  { chave: "cancelados", nome: "Cancelados", vazio: "Nenhum serviço cancelado.", status: ["CANCELADO"] },
  { chave: "todos", nome: "Todos", vazio: "Nenhum serviço registrado neste contrato." },
];

export default async function Contrato({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filtro?: string }>;
}) {
  const [{ id }, { filtro = "andamento" }] = await Promise.all([params, searchParams]);
  const ator = await exigirPagina("contratos.ver");
  const contrato = await ouNaoEncontrado(obterContrato(ator, id));
  const filtroAtual = FILTROS.find((f) => f.chave === filtro) ?? FILTROS[0];
  const ehAdmin = pode(ator.papel, "medicoes.gerenciar");
  const podeRegistrar = pode(ator.papel, "servicos.registrar") && contrato.ativo;

  const [servicos, medicoes] = await Promise.all([
    listarServicos(ator, id, { status: filtroAtual.status }),
    ehAdmin ? listarMedicoes(ator, id) : Promise.resolve([]),
  ]);
  const medicaoAberta = medicoes.find((m) => m.status === "ABERTA");

  const meta = [
    contrato.orgao && contrato.orgao !== contrato.nome ? contrato.orgao : null,
    `${contrato.prazoMeses} meses`,
    contrato.dataInicio ? `início em ${formatarData(contrato.dataInicio, true)}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const listaServicos = (
    <Secao titulo="Serviços">
      <nav className="filtros" aria-label="Filtrar serviços" style={{ margin: "0.75rem 0 0.25rem" }}>
        {FILTROS.map((f) => (
          <Link
            key={f.chave}
            href={`/contratos/${id}?filtro=${f.chave}`}
            aria-current={f.chave === filtroAtual.chave ? "page" : undefined}
          >
            {f.nome}
          </Link>
        ))}
      </nav>
      {servicos.length === 0 ? (
        <Vazio
          titulo={filtroAtual.vazio}
          acao={
            podeRegistrar &&
            filtroAtual.chave !== "cancelados" &&
            filtroAtual.chave !== "medidos" && (
              <Link href={`/contratos/${id}/servicos/novo`} className="botao botao-secundario botao-pequeno">
                Registrar serviço
              </Link>
            )
          }
        >
          {podeRegistrar && filtroAtual.chave !== "cancelados" && filtroAtual.chave !== "medidos"
            ? "Registre o serviço com as fotos do local; depois vem o orçamento e a aprovação."
            : undefined}
        </Vazio>
      ) : (
        <ul className="lista lista-servicos">
          {servicos.map((s) => (
            <li key={s.id}>
              <Link href={`/servicos/${s.id}`} className="linha">
                <span>
                  <span className="linha-titulo">
                    nº {s.numero} · {s.titulo}
                  </span>
                  <span className="linha-sub">{s.local}</span>
                </span>
                {ehAdmin && s.valorFinal != null ? (
                  <span className="linha-valor">
                    <Valor centavos={s.valorFinal} />
                  </span>
                ) : (
                  <span />
                )}
                <span className="linha-marcas">
                  <EtiquetaStatus status={s.status} />
                  {s.custosPendentes > 0 && (
                    <Etiqueta cor="atrasado">
                      {s.custosPendentes} {s.custosPendentes === 1 ? "custo a aprovar" : "custos a aprovar"}
                    </Etiqueta>
                  )}
                  {s.medicao?.status === "ABERTA" && (
                    <Etiqueta cor="andamento">Na medição de {nomeReferencia(s.medicao.referencia)}</Etiqueta>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Secao>
  );

  return (
    <>
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: contrato.nome }]}
        titulo={
          <>
            {contrato.nome} {!contrato.ativo && <Etiqueta cor="neutro">Encerrado</Etiqueta>}
          </>
        }
        meta={meta}
        acoes={
          <>
            {podeRegistrar && (
              <Link href={`/contratos/${id}/servicos/novo`} className="botao botao-primario">
                Novo serviço
              </Link>
            )}
            {pode(ator.papel, "contratos.criar") && (
              <Link href={`/contratos/${id}/editar`} className="botao botao-secundario">
                Editar
              </Link>
            )}
          </>
        }
      />

      <AbasContrato id={id} papel={ator.papel} atual="servicos" />

      {contrato.financeiro && (
        <section className="secao" aria-label="Saldo do contrato">
          <Regua
            limite={contrato.financeiro.limite}
            cobrado={contrato.financeiro.faturado}
            emMontagem={contrato.financeiro.emMedicao}
            saldo={contrato.financeiro.saldo}
            grande
            comSaldoEmDestaque
          />
          <p className="secao-nota">O saldo só diminui quando uma medição é fechada.</p>
        </section>
      )}

      {ehAdmin ? (
        <div className="colunas">
          {listaServicos}
          <aside className="colunas-lado">
            <Secao titulo="Medições">
              {medicaoAberta ? (
                <p className="aviso aviso-info" style={{ margin: "0.75rem 0" }}>
                  <span>
                    A medição de <Link href={`/medicoes/${medicaoAberta.id}`}>{nomeReferencia(medicaoAberta.referencia)}</Link>{" "}
                    está em montagem.
                  </span>
                </p>
              ) : (
                contrato.ativo && (
                  <div style={{ margin: "0.75rem 0" }}>
                    <Formulario acao={novaMedicao} botao="Abrir medição" variante="linha" enviando="Abrindo…">
                      <input type="hidden" name="contratoId" value={id} />
                      <label>
                        Mês <input name="referencia" type="month" defaultValue={mesAtualManaus()} required />
                      </label>
                    </Formulario>
                  </div>
                )
              )}
              {medicoes.length === 0 ? (
                <Vazio titulo="Nenhuma medição ainda.">
                  Abra a medição do mês e inclua os serviços autorizados pela fiscal.
                </Vazio>
              ) : (
                <ul className="lista">
                  {medicoes.map((m) => (
                    <li key={m.id}>
                      <Link href={`/medicoes/${m.id}`} className="linha">
                        <span>
                          <span className="linha-titulo">{nomeReferencia(m.referencia)}</span>
                          <span className="linha-sub">
                            {m.qtdServicos} {m.qtdServicos === 1 ? "serviço" : "serviços"}
                            {m.fechadaEm && <span>fechada em {formatarData(m.fechadaEm)}</span>}
                          </span>
                        </span>
                        <span className="linha-valor">
                          <Valor centavos={m.total} />
                        </span>
                        <span className="linha-marcas">
                          {m.status === "ABERTA" ? (
                            <Etiqueta cor="andamento">Em montagem</Etiqueta>
                          ) : (
                            m.etapaCobranca && (
                              <Etiqueta cor={m.etapaCobranca === "RECEBIDA" ? "pago" : "vencendo"}>
                                {NOMES_ETAPA_COBRANCA[m.etapaCobranca]}
                              </Etiqueta>
                            )
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Secao>
          </aside>
        </div>
      ) : (
        listaServicos
      )}
    </>
  );
}
