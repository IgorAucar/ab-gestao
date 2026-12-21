"use client";

// Menu do sistema: lateral no computador; no celular, abas fixas embaixo
// (ao alcance do polegar) e "Mais" com o resto. Marca a tela atual
// (aria-current) e fecha o "Mais" ao trocar de tela.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  Bell,
  ChartColumn,
  ClipboardList,
  Ellipsis,
  House,
  MessageCircle,
  ReceiptText,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";

const ICONES = {
  inicio: House,
  lembretes: Bell,
  contrato: ClipboardList,
  contas: ReceiptText,
  painel: ChartColumn,
  equipe: Users,
  whatsapp: MessageCircle,
  usuarios: UserCog,
} satisfies Record<string, LucideIcon>;

export type NomeIcone = keyof typeof ICONES;

export type ItemNav = {
  nome: string;
  /** Nome curto para a aba do celular. */
  curto?: string;
  href: string;
  icone?: NomeIcone;
  /** Também fica marcado nas telas que começam com este caminho. */
  prefixo?: boolean;
  sub?: boolean;
  contador?: { total: number; alerta: boolean };
};

export type GrupoNav = { titulo?: string; itens: ItemNav[] };

function ativo(caminho: string, item: ItemNav) {
  if (caminho === item.href) return true;
  return Boolean(item.prefixo && caminho.startsWith(`${item.href}/`));
}

function Contador({ c }: { c?: ItemNav["contador"] }) {
  if (!c || c.total <= 0) return null;
  return <span className={`contador ${c.alerta ? "contador-alerta" : ""}`}>{c.total}</span>;
}

export function Navegacao({ grupos }: { grupos: GrupoNav[] }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Menu principal">
      {grupos.map((g, i) => (
        <div key={g.titulo ?? i} className="nav">
          {g.titulo && <p className="nav-titulo">{g.titulo}</p>}
          {g.itens.map((item) => {
            const Icone = item.icone ? ICONES[item.icone] : null;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={item.sub ? "nav-sub" : undefined}
                aria-current={ativo(caminho, item) ? "page" : undefined}
              >
                {Icone ? <Icone aria-hidden="true" className="nav-icone" /> : <span className="nav-icone" />}
                <span className="nav-nome">{item.nome}</span>
                <Contador c={item.contador} />
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Abas fixas no rodapé do celular; a última ("Mais") abre o menu completo. */
export function AbasMovel({ abas, children }: { abas: ItemNav[]; children: React.ReactNode }) {
  const caminho = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [caminho]);
  return (
    <nav className="abas-movel" aria-label="Atalhos">
      {abas.map((item) => {
        const Icone = item.icone ? ICONES[item.icone] : House;
        return (
          <Link key={item.href} href={item.href} aria-current={ativo(caminho, item) ? "page" : undefined}>
            <span className="aba-icone">
              <Icone aria-hidden="true" />
              <Contador c={item.contador} />
            </span>
            {item.curto ?? item.nome}
          </Link>
        );
      })}
      <details ref={ref} className="abas-mais">
        <summary>
          <span className="aba-icone">
            <Ellipsis aria-hidden="true" />
          </span>
          Mais
        </summary>
        <div className="abas-mais-painel">{children}</div>
      </details>
    </nav>
  );
}
