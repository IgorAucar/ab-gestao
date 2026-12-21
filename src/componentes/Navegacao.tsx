"use client";

// Menu do sistema: lateral no computador, gaveta no celular.
// Marca a tela atual (aria-current) e fecha a gaveta ao trocar de tela.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export type ItemNav = {
  nome: string;
  href: string;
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

export function Navegacao({ grupos }: { grupos: GrupoNav[] }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Menu principal">
      {grupos.map((g, i) => (
        <div key={g.titulo ?? i} className="nav">
          {g.titulo && <p className="nav-titulo">{g.titulo}</p>}
          {g.itens.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={item.sub ? "nav-sub" : undefined}
              aria-current={ativo(caminho, item) ? "page" : undefined}
            >
              <span>{item.nome}</span>
              {item.contador && item.contador.total > 0 && (
                <span className={`contador ${item.contador.alerta ? "contador-alerta" : ""}`}>
                  {item.contador.total}
                </span>
              )}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function MenuMovel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const caminho = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [caminho]);
  return (
    <details ref={ref} className="menu-movel">
      <summary>
        <i aria-hidden="true">
          <span />
          <span />
          <span />
        </i>
        Menu
      </summary>
      <div className="menu-movel-painel">{children}</div>
    </details>
  );
}
