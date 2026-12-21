import Link from "next/link";
import { Avisos } from "@/componentes/Avisos";
import { AbasMovel, Navegacao, type GrupoNav, type ItemNav } from "@/componentes/Navegacao";
import { LogOut } from "lucide-react";
import { NOMES_PAPEIS, pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { contarLembretes } from "@/nucleo/lembretes";
import { sair } from "./actions";

export const dynamic = "force-dynamic";

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

function Marca() {
  return (
    <Link href="/" className="marca-ab">
      <span className="selo" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/capacete-branco.png" alt="" width={26} height={27} />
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
        { nome: "Início", href: "/", icone: "inicio" },
        {
          nome: "Lembretes",
          href: "/lembretes",
          icone: "lembretes",
          contador: { total: avisos.total, alerta: avisos.atrasadas > 0 },
        },
      ],
    },
  ];
  const ativos = contratos.filter((c) => c.ativo || ehAdmin);
  if (ativos.length > 0) {
    grupos.push({
      titulo: "Contratos",
      itens: ativos.flatMap((c) => [
        {
          nome: c.ativo ? c.nome : `${c.nome} (encerrado)`,
          href: `/contratos/${c.id}`,
          icone: "contrato" as const,
          prefixo: false,
        },
        ...(ehAdmin
          ? [
              { nome: "Contas a pagar", href: `/contratos/${c.id}/contas`, icone: "contas" as const, sub: true },
              { nome: "Painel financeiro", href: `/contratos/${c.id}/painel`, icone: "painel" as const, sub: true },
            ]
          : []),
      ]),
    });
  }
  const gestao: ItemNav[] = [
    ...(pode(usuario.papel, "equipe.ver") ? [{ nome: "Equipe", href: "/equipe", icone: "equipe" as const }] : []),
    ...(pode(usuario.papel, "usuarios.gerenciar")
      ? [
          { nome: "WhatsApp", href: "/whatsapp", icone: "whatsapp" as const },
          { nome: "Usuários", href: "/usuarios", icone: "usuarios" as const },
        ]
      : []),
  ];
  if (gestao.length) grupos.push({ titulo: "Gestão", itens: gestao });

  // Abas do celular: o que mais se usa, até 4; o resto fica em "Mais".
  const principal = ativos.find((c) => c.ativo);
  const abas: ItemNav[] = [
    { nome: "Início", href: "/", icone: "inicio" },
    ...(principal ? [{ nome: "Serviços", href: `/contratos/${principal.id}`, icone: "contrato" as const }] : []),
    ...(principal && ehAdmin
      ? [{ nome: "Contas", href: `/contratos/${principal.id}/contas`, icone: "contas" as const }]
      : pode(usuario.papel, "equipe.ver")
        ? [{ nome: "Equipe", href: "/equipe", icone: "equipe" as const }]
        : []),
    {
      nome: "Lembretes",
      curto: "Avisos",
      href: "/lembretes",
      icone: "lembretes",
      contador: { total: avisos.total, alerta: avisos.atrasadas > 0 },
    },
  ];

  const rodape = (
    <div className="lateral-rodape">
      <span className="iniciais" aria-hidden="true">
        {iniciais(usuario.nome)}
      </span>
      <span className="rodape-nome">
        <strong>{usuario.nome}</strong>
        <span>{NOMES_PAPEIS[usuario.papel]}</span>
      </span>
      <form action={sair}>
        <button type="submit" className="botao-icone" title="Sair" aria-label="Sair">
          <LogOut aria-hidden="true" />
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
        <form action={sair}>
          <button type="submit" className="botao-icone" title="Sair" aria-label="Sair">
            <LogOut aria-hidden="true" />
          </button>
        </form>
      </header>

      <main className="conteudo" id="conteudo">
        {children}
      </main>
      <AbasMovel abas={abas}>
        <Navegacao grupos={grupos} />
        {rodape}
      </AbasMovel>
      <Avisos />
    </div>
  );
}
