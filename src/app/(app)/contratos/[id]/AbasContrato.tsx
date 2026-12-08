import Link from "next/link";
import { pode, type Papel } from "@/dominio/permissoes";

// Navegação dentro do contrato. Financeiro e painel só para o ADMIN.
export function AbasContrato({ id, papel, atual }: { id: string; papel: Papel; atual: "servicos" | "contas" | "painel" }) {
  if (!pode(papel, "financeiro.gerenciar")) return null;
  const abas = [
    { chave: "servicos", nome: "Serviços e medições", href: `/contratos/${id}` },
    { chave: "contas", nome: "Contas a pagar", href: `/contratos/${id}/contas` },
    { chave: "painel", nome: "Painel financeiro", href: `/contratos/${id}/painel` },
  ] as const;
  return (
    <nav className="abas abas-contrato">
      {abas.map((a) => (
        <Link key={a.chave} href={a.href} className={a.chave === atual ? "aba ativa" : "aba"}>
          {a.nome}
        </Link>
      ))}
    </nav>
  );
}
