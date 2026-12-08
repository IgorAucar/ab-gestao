import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { Etiqueta, EtiquetaStatus, Numero, Valor } from "@/componentes/ui";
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

const FILTROS: { chave: string; nome: string; status?: StatusServico[] }[] = [
  { chave: "andamento", nome: "Em andamento", status: ["REGISTRADO", "ORCADO", "APROVADO", "AUTORIZADO"] },
  { chave: "medidos", nome: "Cobrados", status: ["MEDIDO"] },
  { chave: "cancelados", nome: "Cancelados", status: ["CANCELADO"] },
  { chave: "todos", nome: "Todos" },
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

  const [servicos, medicoes] = await Promise.all([
    listarServicos(ator, id, { status: filtroAtual.status }),
    ehAdmin ? listarMedicoes(ator, id) : Promise.resolve([]),
  ]);
  const medicaoAberta = medicoes.find((m) => m.status === "ABERTA");

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / {contrato.nome}
      </p>
      <div className="titulo-com-acao">
        <h1>
          {contrato.nome} {!contrato.ativo && <Etiqueta cor="neutro">Encerrado</Etiqueta>}
        </h1>
        <div className="acoes">
          {pode(ator.papel, "servicos.registrar") && contrato.ativo && (
            <Link href={`/contratos/${id}/servicos/novo`} className="botao botao-primario">
              Novo serviço
            </Link>
          )}
          {pode(ator.papel, "contratos.criar") && (
            <Link href={`/contratos/${id}/editar`} className="botao botao-secundario">
              Editar
            </Link>
          )}
        </div>
      </div>
      <p className="suave">
        {contrato.orgao ? `${contrato.orgao} · ` : ""}
        {contrato.prazoMeses} meses
        {contrato.dataInicio ? ` · início em ${formatarData(contrato.dataInicio, true)}` : ""}
      </p>

      <AbasContrato id={id} papel={ator.papel} atual="servicos" />

      {contrato.financeiro && (
        <section className="numeros">
          <Numero titulo="Saldo do contrato" centavos={contrato.financeiro.saldo} destaque />
          <Numero titulo="Limite" centavos={contrato.financeiro.limite} />
          <Numero titulo="Já cobrado (medições fechadas)" centavos={contrato.financeiro.faturado} />
          <Numero titulo="Na medição em montagem" centavos={contrato.financeiro.emMedicao} />
        </section>
      )}

      {ehAdmin && (
        <section className="cartao">
          <h2>Medições</h2>
          {medicoes.length > 0 && (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Mês</th>
                  <th>Situação</th>
                  <th>Serviços</th>
                  <th className="direita">Total</th>
                </tr>
              </thead>
              <tbody>
                {medicoes.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <Link href={`/medicoes/${m.id}`}>{nomeReferencia(m.referencia)}</Link>
                    </td>
                    <td>
                      {m.status === "ABERTA" ? (
                        <Etiqueta cor="andamento">Em montagem</Etiqueta>
                      ) : (
                        <>
                          <Etiqueta cor="neutro">Fechada em {m.fechadaEm ? formatarData(m.fechadaEm) : ""}</Etiqueta>{" "}
                          {m.etapaCobranca && (
                            <Etiqueta cor={m.etapaCobranca === "RECEBIDA" ? "pago" : "vencendo"}>
                              {NOMES_ETAPA_COBRANCA[m.etapaCobranca]}
                            </Etiqueta>
                          )}
                        </>
                      )}
                    </td>
                    <td>{m.qtdServicos}</td>
                    <td className="direita">
                      <Valor centavos={m.total} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!medicaoAberta && contrato.ativo && (
            <Formulario acao={novaMedicao} botao="Abrir medição" variante="linha">
              <input type="hidden" name="contratoId" value={id} />
              <label>
                Mês de referência <input name="referencia" type="month" defaultValue={mesAtualManaus()} required />
              </label>
            </Formulario>
          )}
        </section>
      )}

      <section className="cartao">
        <h2>Serviços</h2>
        <nav className="abas">
          {FILTROS.map((f) => (
            <Link key={f.chave} href={`/contratos/${id}?filtro=${f.chave}`} className={f.chave === filtroAtual.chave ? "aba ativa" : "aba"}>
              {f.nome}
            </Link>
          ))}
        </nav>
        {servicos.length === 0 ? (
          <p className="suave">Nenhum serviço aqui.</p>
        ) : (
          <ul className="lista-servicos">
            {servicos.map((s) => (
              <li key={s.id}>
                <Link href={`/servicos/${s.id}`} className="item-servico">
                  <span className="item-titulo">
                    nº {s.numero} · {s.titulo}
                  </span>
                  <span className="suave">{s.local}</span>
                  <span className="item-rodape">
                    <EtiquetaStatus status={s.status} />
                    {s.custosPendentes > 0 && <Etiqueta cor="atrasado">{s.custosPendentes} custo(s) a aprovar</Etiqueta>}
                    {s.medicao?.status === "ABERTA" && <Etiqueta cor="andamento">Na medição {s.medicao.referencia}</Etiqueta>}
                    {ehAdmin && s.valorFinal != null && (
                      <span className="item-valor">
                        <Valor centavos={s.valorFinal} />
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
