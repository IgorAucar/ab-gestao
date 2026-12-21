import Link from "next/link";
import { ListaLembretes } from "@/componentes/ListaLembretes";
import { Contagem, Etiqueta, Regua, Secao, Vazio } from "@/componentes/ui";
import { pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { lembretes } from "@/nucleo/lembretes";
import { pendencias } from "@/nucleo/painel";

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

export default async function Inicio() {
  const usuario = await exigirUsuario();
  const primeiroNome = usuario.nome.split(" ")[0];
  const avisos = await lembretes(usuario);
  const ehFinanceiro = pode(usuario.papel, "financeiro.gerenciar");
  // Quem não cuida das contas vê só o próprio pagamento (ou os da equipe, no RH):
  // "conta atrasada" confundia o Bruno, que via o salário dele.
  const vencimentosTitulo = ehFinanceiro
    ? "Vencimentos"
    : pode(usuario.papel, "equipe.ver")
      ? "Pagamentos da equipe"
      : "Seu pagamento";
  const palavra = ehFinanceiro
    ? { atrasada: ["conta atrasada", "contas atrasadas"], vencendo: ["conta vencendo", "contas vencendo"] }
    : pode(usuario.papel, "equipe.ver")
      ? {
          atrasada: ["pagamento da equipe atrasado", "pagamentos da equipe atrasados"],
          vencendo: ["pagamento da equipe vencendo", "pagamentos da equipe vencendo"],
        }
      : {
          atrasada: ["pagamento seu atrasado", "pagamentos seus atrasados"],
          vencendo: ["pagamento seu vencendo", "pagamentos seus vencendo"],
        };
  const atrasadas = avisos.find((g) => g.situacao === "ATRASADA")?.itens.length ?? 0;
  const vencendo = avisos.filter((g) => g.situacao !== "ATRASADA").reduce((s, g) => s + g.itens.length, 0);

  // RH (e quem não vê contratos): só os vencimentos.
  if (!pode(usuario.papel, "contratos.ver")) {
    return (
      <>
        <div className="inicio-saudacao">
          <h1>Olá, {primeiroNome}</h1>
          <p>{avisos.length ? "Estes são os pagamentos que vencem nos próximos dias." : "Nenhum pagamento vencendo agora."}</p>
        </div>
        <Secao
          titulo="Vencimentos"
          extra={
            pode(usuario.papel, "equipe.ver") && (
              <Link href="/equipe" className="pequeno">
                Ver pagamentos da equipe
              </Link>
            )
          }
        >
          <ListaLembretes grupos={avisos} comLinks={false} />
        </Secao>
      </>
    );
  }

  const [contratos, grupos] = await Promise.all([listarContratos(usuario), pendencias(usuario)]);
  const podeCriar = pode(usuario.papel, "contratos.criar");
  const podeRegistrar = pode(usuario.papel, "servicos.registrar");
  const ativos = contratos.filter((c) => c.ativo);
  const totalPendencias = grupos.reduce((s, g) => s + g.itens.length, 0);

  // Uma frase com o que importa hoje.
  const partes: string[] = [];
  if (atrasadas) partes.push(plural(atrasadas, palavra.atrasada[0], palavra.atrasada[1]));
  if (vencendo) partes.push(plural(vencendo, palavra.vencendo[0], palavra.vencendo[1]));
  if (totalPendencias) partes.push(plural(totalPendencias, "serviço esperando você", "serviços esperando você"));
  const resumo = partes.length ? `Hoje: ${partes.join(", ")}.` : "Nada pendente com você agora.";

  return (
    <>
      <header className="cabecalho">
        <div className="inicio-saudacao" style={{ margin: 0 }}>
          <h1>Olá, {primeiroNome}</h1>
          <p>{resumo}</p>
        </div>
        {podeRegistrar && ativos.length === 1 && (
          <div className="cabecalho-acoes">
            <Link href={`/contratos/${ativos[0].id}/servicos/novo`} className="botao botao-primario">
              Registrar serviço
            </Link>
          </div>
        )}
      </header>

      <div className="colunas">
        <div>
          <Secao titulo="Precisa de você">
            {grupos.length === 0 ? (
              <Vazio titulo="Tudo em dia.">Quando um serviço depender de você, ele aparece aqui.</Vazio>
            ) : (
              grupos.map((g) => (
                <div key={g.titulo} className="grupo">
                  <h3 className="grupo-titulo">
                    <Contagem cor={g.cor} n={g.itens.length} /> {g.titulo}
                  </h3>
                  <ul className="lista">
                    {g.itens.map((s) => (
                      <li key={s.id}>
                        <Link href={`/servicos/${s.id}`} className="linha">
                          <span>
                            <span className="linha-titulo">
                              nº {s.numero} · {s.titulo}
                            </span>
                            {contratos.length > 1 && <span className="linha-sub">{s.contrato}</span>}
                          </span>
                          <span className="seta" aria-hidden="true">›</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </Secao>

          <Secao
            titulo="Contratos"
            extra={
              podeCriar && (
                <Link href="/contratos/novo" className="botao botao-secundario botao-pequeno">
                  Novo contrato
                </Link>
              )
            }
          >
            {contratos.length === 0 ? (
              <Vazio
                titulo={podeCriar ? "Nenhum contrato cadastrado." : "Nenhum contrato ativo."}
                acao={
                  podeCriar && (
                    <Link href="/contratos/novo" className="botao botao-primario">
                      Cadastrar o primeiro contrato
                    </Link>
                  )
                }
              >
                {podeCriar ? "Cada contrato tem seus serviços, medições, contas e painel (ex.: DNIT)." : undefined}
              </Vazio>
            ) : (
              contratos.map((c) => (
                <Link key={c.id} href={`/contratos/${c.id}`} className={`contrato-linha ${c.ativo ? "" : "inativo"}`}>
                  <div className="contrato-linha-topo">
                    <h3>
                      {c.nome} {!c.ativo && <Etiqueta cor="neutro">Encerrado</Etiqueta>}
                    </h3>
                    <span className="suave pequeno">
                      {c.orgao && c.orgao !== c.nome ? `${c.orgao}, ` : ""}
                      {c.prazoMeses} meses
                    </span>
                  </div>
                  {c.financeiro && (
                    <Regua
                      limite={c.financeiro.limite}
                      cobrado={c.financeiro.faturado}
                      emMontagem={c.financeiro.emMedicao}
                      saldo={c.financeiro.saldo}
                    />
                  )}
                </Link>
              ))
            )}
          </Secao>
        </div>

        <aside className="colunas-lado">
          {(avisos.length > 0 || ehFinanceiro) && (
            <Secao
              titulo={vencimentosTitulo}
              extra={
                <Link href="/lembretes" className="pequeno">
                  Ver todos
                </Link>
              }
            >
              <ListaLembretes grupos={avisos} comLinks={ehFinanceiro} mostrarContrato={contratos.length > 1} />
            </Secao>
          )}
        </aside>
      </div>
    </>
  );
}
