import Link from "next/link";
import { ChartColumn, ClipboardList, ReceiptText } from "lucide-react";
import { pode, type Papel } from "@/dominio/permissoes";

// Navegação dentro do contrato. Contas e painel só para o ADMIN.
export function AbasContrato({ id, papel, atual }: { id: string; papel: Papel; atual: "servicos" | "contas" | "painel" }) {
  if (!pode(papel, "financeiro.gerenciar")) return null;
  const abas = [
    { chave: "servicos", nome: "Serviços e medições", href: `/contratos/${id}`, Icone: ClipboardList },
    { chave: "contas", nome: "Contas a pagar", href: `/contratos/${id}/contas`, Icone: ReceiptText },
    { chave: "painel", nome: "Painel financeiro", href: `/contratos/${id}/painel`, Icone: ChartColumn },
  ] as const;
  return (
    <nav className="abas" aria-label="Partes do contrato">
      {abas.map((a) => (
        <Link key={a.chave} href={a.href} aria-current={a.chave === atual ? "page" : undefined}>
          <a.Icone aria-hidden="true" />
          {a.nome}
        </Link>
      ))}
    </nav>
  );
}
