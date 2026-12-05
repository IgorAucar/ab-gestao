import Link from "next/link";
import { NOMES_PAPEIS, pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { sair } from "./actions";

export const dynamic = "force-dynamic";

// Tudo dentro de (app) exige login.
export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const usuario = await exigirUsuario();

  return (
    <>
      <header className="topo">
        <Link href="/" className="topo-marca">
          <span className="marca">AB</span>
          <span>Gestão por Contratos</span>
        </Link>
        <nav className="topo-nav">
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
