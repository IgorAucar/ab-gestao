import Link from "next/link";
import { ListaLembretes } from "@/componentes/ListaLembretes";
import { Etiqueta, Numero } from "@/componentes/ui";
import { pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { lembretes } from "@/nucleo/lembretes";
import { pendencias } from "@/nucleo/painel";

export default async function Inicio() {
  const usuario = await exigirUsuario();

  const avisos = await lembretes(usuario);
  const ehFinanceiro = pode(usuario.papel, "financeiro.gerenciar");
  const blocoLembretes = (avisos.length > 0 || ehFinanceiro || pode(usuario.papel, "equipe.ver")) && (
    <section className="cartao">
      <h2>Lembretes de vencimento</h2>
      <ListaLembretes grupos={avisos} comLinks={ehFinanceiro} />
    </section>
  );

  if (!pode(usuario.papel, "contratos.ver")) {
    return (
      <>
        <h1>Olá, {usuario.nome.split(" ")[0]}</h1>
        {blocoLembretes || <p className="suave">Nenhum aviso para você agora.</p>}
        {pode(usuario.papel, "equipe.ver") && (
          <p>
            <Link href="/equipe" className="botao botao-secundario">
              Ver pagamentos da equipe
            </Link>
          </p>
        )}
      </>
    );
  }

  const [contratos, grupos] = await Promise.all([listarContratos(usuario), pendencias(usuario)]);
  const podeCriar = pode(usuario.papel, "contratos.criar");

  return (
    <>
      <h1>Olá, {usuario.nome.split(" ")[0]}</h1>

      {blocoLembretes}

      <section className="cartao">
        <h2>Precisa de atenção</h2>
        {grupos.length === 0 ? (
          <p className="suave">Nada pendente com você agora.</p>
        ) : (
          grupos.map((g) => (
            <div key={g.titulo} className="grupo-pendencia">
              <h3>
                <Etiqueta cor={g.cor}>{g.itens.length}</Etiqueta> {g.titulo}
              </h3>
              <ul className="lista-simples">
                {g.itens.map((s) => (
                  <li key={s.id}>
                    <Link href={`/servicos/${s.id}`}>
                      nº {s.numero} · {s.titulo}
                    </Link>{" "}
                    <span className="suave">({s.contrato})</span>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <div className="titulo-com-acao">
        <h2>Contratos</h2>
        {podeCriar && (
          <Link href="/contratos/novo" className="botao botao-primario">
            Novo contrato
          </Link>
        )}
      </div>

      {contratos.length === 0 && (
        <p className="suave">{podeCriar ? "Cadastre o primeiro contrato (ex.: DNIT)." : "Nenhum contrato ativo."}</p>
      )}

      <div className="grade-contratos">
        {contratos.map((c) => (
          <Link key={c.id} href={`/contratos/${c.id}`} className={`cartao cartao-link ${c.ativo ? "" : "inativo"}`}>
            <h3>{c.nome}</h3>
            {c.orgao && c.orgao !== c.nome && <p className="suave">{c.orgao}</p>}
            {c.financeiro && (
              <div className="numeros">
                <Numero titulo="Saldo" centavos={c.financeiro.saldo} destaque />
                <Numero titulo="Limite" centavos={c.financeiro.limite} />
              </div>
            )}
            {!c.ativo && <Etiqueta cor="neutro">Encerrado</Etiqueta>}
          </Link>
        ))}
      </div>
    </>
  );
}
