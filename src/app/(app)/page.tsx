// Início: o que importa hoje, por perfil.
// Ordem: números do dia (clicáveis) → o que depende de você → vencimentos →
// contratos. Preço final, saldo e contas só aparecem para o ADMIN.
import Link from "next/link";
import {
  CalendarClock,
  ChartColumn,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  ClipboardList,
  ListChecks,
  Plus,
  ReceiptText,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { ListaLembretes } from "@/componentes/ListaLembretes";
import { Contagem, Etiqueta, MedidorContrato, Vazio } from "@/componentes/ui";
import { pode } from "@/dominio/permissoes";
import { formatarCentavos } from "@/lib/dinheiro";
import { exigirUsuario } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { contarAvisosParaConferir } from "@/nucleo/avisos-whatsapp";
import { lembretes } from "@/nucleo/lembretes";
import { pendencias } from "@/nucleo/painel";

function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`;
}

/** "a, b e c" */
function emFrase(partes: string[]) {
  return new Intl.ListFormat("pt-BR").format(partes);
}

function hojePorExtenso() {
  const texto = new Date().toLocaleDateString("pt-BR", {
    timeZone: "America/Manaus",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

type Numero = {
  rotulo: string;
  valor: string;
  nota?: string;
  icone: LucideIcon;
  href: string;
  tom?: "alerta" | "atencao" | "ok";
};

function NumerosDoDia({ itens }: { itens: Numero[] }) {
  return (
    <section className="inicio-numeros" aria-label="Resumo do dia" style={{ "--n": itens.length } as React.CSSProperties}>
      {itens.map((n) => (
        <Link key={n.rotulo} href={n.href} className={`cartao numero-dia ${n.tom ? `numero-${n.tom}` : ""}`}>
          <span className="numero-icone">
            <n.icone aria-hidden="true" />
          </span>
          <span className="numero-rotulo">{n.rotulo}</span>
          <strong className="numero-valor">{n.valor}</strong>
          {n.nota && <span className="numero-nota">{n.nota}</span>}
        </Link>
      ))}
    </section>
  );
}

export default async function Inicio() {
  const usuario = await exigirUsuario();
  const primeiroNome = usuario.nome.split(" ")[0];
  const avisos = await lembretes(usuario);
  const ehFinanceiro = pode(usuario.papel, "financeiro.gerenciar");
  const ehRH = pode(usuario.papel, "equipe.ver") && !ehFinanceiro;
  // Quem não cuida das contas vê só o próprio pagamento (ou os da equipe, no RH).
  const vencimentosTitulo = ehFinanceiro ? "Vencimentos" : ehRH ? "Pagamentos da equipe" : "Seu pagamento";
  const palavra = ehFinanceiro
    ? { atrasada: ["conta atrasada", "contas atrasadas"], vencendo: ["conta para vencer", "contas para vencer"] }
    : ehRH
      ? {
          atrasada: ["pagamento atrasado", "pagamentos atrasados"],
          vencendo: ["pagamento previsto", "pagamentos previstos"],
        }
      : {
          atrasada: ["pagamento atrasado", "pagamentos atrasados"],
          vencendo: ["pagamento previsto", "pagamentos previstos"],
        };
  const itensAtrasados = avisos.find((g) => g.situacao === "ATRASADA")?.itens ?? [];
  const itensVencendo = avisos.filter((g) => g.situacao !== "ATRASADA").flatMap((g) => g.itens);
  const atrasadas = itensAtrasados.length;
  const vencendo = itensVencendo.length;
  const soma = (lista: { valor: number }[]) => lista.reduce((s, i) => s + i.valor, 0);

  const saudacao = (resumo: string, acao?: React.ReactNode) => (
    <header className="cabecalho inicio-cabecalho">
      <div className="cabecalho-texto">
        <p className="inicio-data">{hojePorExtenso()}</p>
        <h1>Olá, {primeiroNome}</h1>
        <p className="cabecalho-meta">{resumo}</p>
      </div>
      {acao && <div className="cabecalho-acoes">{acao}</div>}
    </header>
  );

  const cartaoVencimentos = (comLinks: boolean, mostrarContrato: boolean) => (
    <section className="cartao">
      <div className="cartao-topo">
        <h2>
          <CalendarClock aria-hidden="true" />
          {vencimentosTitulo}
        </h2>
        <Link href="/lembretes" className="pequeno">
          Ver todos
        </Link>
      </div>
      <ListaLembretes grupos={avisos} comLinks={comLinks} mostrarContrato={mostrarContrato} />
    </section>
  );

  // Uma frase com o que importa hoje.
  const partes: string[] = [];
  if (atrasadas) partes.push(plural(atrasadas, palavra.atrasada[0], palavra.atrasada[1]));
  if (vencendo) partes.push(plural(vencendo, palavra.vencendo[0], palavra.vencendo[1]));

  // RH (e quem não vê contratos): só os pagamentos.
  if (!pode(usuario.papel, "contratos.ver")) {
    return (
      <>
        {saudacao(
          partes.length ? `A equipe tem ${emFrase(partes)}.` : "Nenhum pagamento da equipe vence nos próximos 7 dias.",
          pode(usuario.papel, "equipe.ver") && (
            <Link href="/equipe" className="botao botao-secundario">
              Ver pagamentos da equipe
            </Link>
          ),
        )}
        <div className="inicio-estreito">{cartaoVencimentos(false, true)}</div>
      </>
    );
  }

  const [contratos, grupos, avisosParaConferir] = await Promise.all([
    listarContratos(usuario),
    pendencias(usuario),
    pode(usuario.papel, "usuarios.gerenciar") ? contarAvisosParaConferir(usuario) : 0,
  ]);
  const podeCriar = pode(usuario.papel, "contratos.criar");
  const podeRegistrar = pode(usuario.papel, "servicos.registrar");
  const ativos = contratos.filter((c) => c.ativo);
  const totalPendencias = grupos.reduce((s, g) => s + g.itens.length, 0);
  const unico = ativos.length === 1 ? ativos[0] : undefined;

  if (totalPendencias) partes.push(plural(totalPendencias, "serviço para dar andamento", "serviços para dar andamento"));
  const resumo = partes.length ? `Você tem ${emFrase(partes)}.` : "Tudo em dia. Nada depende de você agora.";

  // Números do dia: cada um leva para onde se resolve.
  const numeros: Numero[] = [
    {
      rotulo: "Esperando você",
      valor: String(totalPendencias),
      nota: totalPendencias ? "para dar andamento" : "tudo em dia",
      icone: ListChecks,
      href: "#precisa-de-voce",
      tom: totalPendencias ? "atencao" : "ok",
    },
  ];
  if (ehFinanceiro) {
    numeros.push(
      {
        rotulo: "Contas atrasadas",
        valor: String(atrasadas),
        nota: atrasadas ? formatarCentavos(soma(itensAtrasados)) : "nenhuma",
        icone: CircleAlert,
        href: "/lembretes",
        tom: atrasadas ? "alerta" : "ok",
      },
      {
        rotulo: "Vencem em 7 dias",
        valor: String(vencendo),
        nota: vencendo ? formatarCentavos(soma(itensVencendo)) : "nenhuma",
        icone: CalendarClock,
        href: "/lembretes",
      },
    );
    // O saldo já aparece no bloco do contrato; aqui vai a medição em montagem.
    if (unico?.financeiro) {
      numeros.push({
        rotulo: "Medição em montagem",
        valor: formatarCentavos(unico.financeiro.emMedicao),
        nota: unico.financeiro.emMedicao ? "ainda não desconta do saldo" : "nenhuma aberta",
        icone: Wallet,
        href: `/contratos/${unico.id}`,
      });
    }
  } else if (atrasadas + vencendo > 0) {
    numeros.push({
      rotulo: vencimentosTitulo,
      valor: String(atrasadas + vencendo),
      nota: atrasadas ? `${atrasadas} em atraso` : "nos próximos 7 dias",
      icone: CalendarClock,
      href: "/lembretes",
      tom: atrasadas ? "alerta" : undefined,
    });
  }

  return (
    <>
      {saudacao(
        resumo,
        podeRegistrar && unico && (
          <Link href={`/contratos/${unico.id}/servicos/novo`} className="botao botao-primario">
            <Plus aria-hidden="true" />
            Novo serviço
          </Link>
        ),
      )}

      {avisosParaConferir > 0 && (
        <div className="avisos-topo">
          <p className="aviso aviso-atencao" role="status">
            <span>
              {avisosParaConferir === 1
                ? "1 aviso de vencimento pode não ter chegado no WhatsApp."
                : `${avisosParaConferir} avisos de vencimento podem não ter chegado no WhatsApp.`}{" "}
              <Link href="/whatsapp">Ver quais são</Link>
            </span>
          </p>
        </div>
      )}

      <NumerosDoDia itens={numeros} />

      <div className="inicio-grade">
        <section className="cartao" id="precisa-de-voce">
          <div className="cartao-topo">
            <h2>
              <ListChecks aria-hidden="true" />
              Precisa de você
            </h2>
          </div>
          {grupos.length === 0 ? (
            <Vazio titulo="Tudo em dia." icone={<CircleCheck aria-hidden="true" />}>
              Quando um serviço depender de você, ele aparece aqui.
            </Vazio>
          ) : (
            grupos.map((g) => (
              <div key={g.titulo} className="grupo">
                <h3 className="grupo-titulo">
                  <Contagem cor={g.cor} n={g.itens.length} /> {g.titulo}
                </h3>
                <ul className="lista">
                  {g.itens.map((s) => (
                    <li key={s.id}>
                      <Link href={`/servicos/${s.id}`} className="linha linha-servico">
                        <span className="numero-servico">nº {s.numero}</span>
                        <span>
                          <span className="linha-titulo">{s.titulo}</span>
                          <span className="linha-sub">
                            <span>{s.local}</span>
                            {contratos.length > 1 && <span>{s.contrato}</span>}
                          </span>
                        </span>
                        <ChevronRight aria-hidden="true" className="seta" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>

        {(avisos.length > 0 || ehFinanceiro) && cartaoVencimentos(ehFinanceiro, contratos.length > 1)}

      <section className="inicio-contratos" aria-labelledby="titulo-contratos">
        <h2 id="titulo-contratos" className="so-leitor">
          Contratos
        </h2>
        {contratos.length === 0 ? (
          <div className="cartao">
            <Vazio
              titulo={podeCriar ? "Nenhum contrato cadastrado." : "Nenhum contrato ativo."}
              icone={<ClipboardList aria-hidden="true" />}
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
          </div>
        ) : (
          <div className="contratos-grade">
            {contratos.map((c) =>
              c.financeiro ? (
                <article key={c.id} className={`cartao cartao-contrato ${c.ativo ? "" : "inativo"}`}>
                    <div>
                      <h3>
                        {c.nome} {!c.ativo && <Etiqueta cor="neutro">Encerrado</Etiqueta>}
                      </h3>
                      <span className="contrato-orgao">
                        {c.orgao && c.orgao !== c.nome ? `${c.orgao} · ` : ""}
                        {c.prazoMeses} meses
                      </span>
                    </div>
                  <MedidorContrato
                    limite={c.financeiro.limite}
                    cobrado={c.financeiro.faturado}
                    emMontagem={c.financeiro.emMedicao}
                    saldo={c.financeiro.saldo}
                  />
                  <div className="contrato-atalhos">
                    <Link href={`/contratos/${c.id}`}>
                      <ClipboardList aria-hidden="true" />
                      Serviços e medições
                    </Link>
                    <Link href={`/contratos/${c.id}/contas`}>
                      <ReceiptText aria-hidden="true" />
                      Contas a pagar
                    </Link>
                    <Link href={`/contratos/${c.id}/painel`}>
                      <ChartColumn aria-hidden="true" />
                      Painel financeiro
                    </Link>
                  </div>
                </article>
              ) : (
                <Link key={c.id} href={`/contratos/${c.id}`} className={`cartao contrato-simples ${c.ativo ? "" : "inativo"}`}>
                  <span className="contrato-icone">
                    <ClipboardList aria-hidden="true" />
                  </span>
                  <span>
                    <strong>{c.nome}</strong>
                    <span className="linha-sub">
                      {c.orgao && c.orgao !== c.nome ? `${c.orgao} · ` : ""}
                      {c.prazoMeses} meses
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="seta" />
                </Link>
              ),
            )}
          </div>
        )}
        {podeCriar && (
          <Link href="/contratos/novo" className="botao botao-secundario inicio-novo-contrato">
            <Plus aria-hidden="true" />
            Novo contrato
          </Link>
        )}
      </section>
      </div>
    </>
  );
}
