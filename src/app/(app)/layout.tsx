import Link from "next/link";
import { NOMES_PAPEIS, pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { contarLembretes } from "@/nucleo/lembretes";
import { sair } from "./actions";

export const dynamic = "force-dynamic";

// Tudo dentro de (app) exige login.
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();
  const avisos = await contarLembretes(usuario);

  return (
    <>
      <header className="topo">
        <Link href="/" className="topo-marca">
          <span className="marca">AB</span>
          <span>Gestão por Contratos</span>
        </Link>
        <nav className="topo-nav">
          <Link href="/lembretes" className="topo-lembretes" title="Vencimentos nos próximos 7 dias">
            Lembretes
            {avisos.total > 0 && (
              <span className={`contador ${avisos.atrasadas > 0 ? "contador-alerta" : ""}`}>{avisos.total}</span>
            )}
          </Link>
          {pode(usuario.papel, "equipe.ver") && <Link href="/equipe">Equipe</Link>}
          {pode(usuario.papel, "usuarios.gerenciar") && <Link href="/whatsapp">WhatsApp</Link>}
          {pode(usuario.papel, "usuarios.gerenciar") && <Link href="/usuarios">Usuários</Link>}
          <span className="topo-usuario" title={NOMES_PAPEIS[usuario.papel]}>
            {usuario.nome}
          </span>
          <form action={sair}>
            <button type="submit" className="botao-link">Sair</button>
          </form>
        </nav>
      </header>
      <main className="conteudo">{children}</main>
    </>
  );
}
