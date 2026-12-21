import Link from "next/link";
import { Avisos } from "@/componentes/Avisos";
import { MenuMovel, Navegacao, type GrupoNav } from "@/componentes/Navegacao";
import { NOMES_PAPEIS, pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { contarLembretes } from "@/nucleo/lembretes";
import { sair } from "./actions";

export const dynamic = "force-dynamic";

function Marca() {
  return (
    <Link href="/" className="marca-ab">
      <span className="selo" aria-hidden="true">
        AB
      </span>
      <span>
        AB Gestão
        <small>Manutenções e Reformas</small>
      </span>
    </Link>
  );
}

// Tudo dentro de (app) exige login.
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const [avisos, contratos] = await Promise.all([
    contarLembretes(usuario),
    pode(usuario.papel, "contratos.ver") ? listarContratos(usuario) : Promise.resolve([]),
  ]);
  const ehAdmin = pode(usuario.papel, "financeiro.gerenciar");

  const grupos: GrupoNav[] = [
    {
      itens: [
        { nome: "Início", href: "/" },
        { nome: "Lembretes", href: "/lembretes", contador: { total: avisos.total, alerta: avisos.atrasadas > 0 } },
      ],
    },
  ];
  const ativos = contratos.filter((c) => c.ativo || ehAdmin);
  if (ativos.length > 0) {
    grupos.push({
      titulo: "Contratos",
      itens: ativos.flatMap((c) => [
        { nome: c.ativo ? c.nome : `${c.nome} (encerrado)`, href: `/contratos/${c.id}`, prefixo: false },
        ...(ehAdmin
          ? [
              { nome: "Contas a pagar", href: `/contratos/${c.id}/contas`, sub: true },
              { nome: "Painel financeiro", href: `/contratos/${c.id}/painel`, sub: true },
            ]
          : []),
      ]),
    });
  }
  const gestao = [
    ...(pode(usuario.papel, "equipe.ver") ? [{ nome: "Equipe", href: "/equipe" }] : []),
    ...(pode(usuario.papel, "usuarios.gerenciar")
      ? [
          { nome: "WhatsApp", href: "/whatsapp" },
          { nome: "Usuários", href: "/usuarios" },
        ]
      : []),
  ];
  if (gestao.length) grupos.push({ titulo: "Gestão", itens: gestao });

  const rodape = (
    <div className="lateral-rodape">
      <strong>{usuario.nome}</strong>
      <span>{NOMES_PAPEIS[usuario.papel]}</span>
      <form action={sair}>
        <button type="submit" className="botao-texto">
          Sair
        </button>
      </form>
    </div>
  );

  return (
    <div className="app">
      <aside className="lateral">
        <Marca />
        <Navegacao grupos={grupos} />
        {rodape}
      </aside>

      <header className="barra-movel">
        <Marca />
        <Link
          href="/lembretes"
          className="barra-movel-lembretes"
          aria-label={`Lembretes: ${avisos.total} vencimento(s) nos próximos 7 dias`}
        >
          Lembretes
          {avisos.total > 0 && (
            <span className={`contador ${avisos.atrasadas > 0 ? "contador-alerta" : ""}`}>{avisos.total}</span>
          )}
        </Link>
        <MenuMovel>
          <Navegacao grupos={grupos} />
          {rodape}
        </MenuMovel>
      </header>

      <main className="conteudo" id="conteudo">
        {children}
      </main>
      <Avisos />
    </div>
  );
}
