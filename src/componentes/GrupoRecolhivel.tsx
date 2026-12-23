"use client";

// Grupo de uma lista. No computador fica sempre aberto. No celular vira uma linha
// de resumo ("5 Em atraso, R$ 9.650,00") que abre a lista ao tocar.
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useState } from "react";

export function GrupoRecolhivel({
  titulo,
  resumo,
  abertoNoInicio,
  chave,
  children,
}: {
  titulo: React.ReactNode;
  resumo?: string;
  abertoNoInicio: boolean;
  /** Lembra se estava aberto ao voltar de um item da lista. */
  chave: string;
  children: React.ReactNode;
}) {
  const [aberto, setAberto] = useState(abertoNoInicio);
  const id = useId();
  const guardar = `grupo:${chave}`;

  useEffect(() => {
    const salvo = sessionStorage.getItem(guardar);
    if (salvo) setAberto(salvo === "1");
  }, [guardar]);

  return (
    <div className="grupo grupo-recolhivel">
      <h3 className="grupo-titulo">
        <span className="grupo-fixo">{titulo}</span>
        <button
          type="button"
          className="grupo-abrir"
          aria-expanded={aberto}
          aria-controls={id}
          onClick={() => {
            sessionStorage.setItem(guardar, aberto ? "0" : "1");
            setAberto(!aberto);
          }}
        >
          {titulo}
          {resumo && <span className="grupo-resumo cifra">{resumo}</span>}
          <ChevronDown aria-hidden="true" />
        </button>
      </h3>
      <div id={id} className={aberto ? undefined : "grupo-fechado"}>
        {children}
      </div>
    </div>
  );
}
