"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { EstadoForm } from "@/lib/acoes";

type Props = {
  acao: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
  children?: React.ReactNode;
  botao: string;
  /** Texto de confirmação antes de enviar (ações que não têm volta). */
  confirmar?: string;
  limparAoSalvar?: boolean;
  /** "linha": botão pequeno ao lado de um item (aprovar, retirar...). */
  variante?: "padrao" | "linha";
  estiloBotao?: "primario" | "secundario" | "perigo";
};

function BotaoEnviar({ texto, estilo }: { texto: string; estilo: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`botao botao-${estilo}`} disabled={pending}>
      {pending ? "Aguarde…" : texto}
    </button>
  );
}

export function Formulario({
  acao,
  children,
  botao,
  confirmar,
  limparAoSalvar,
  variante = "padrao",
  estiloBotao = "primario",
}: Props) {
  const [estado, enviar] = useActionState(acao, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.ok && limparAoSalvar) ref.current?.reset();
  }, [estado, limparAoSalvar]);

  return (
    <form
      ref={ref}
      action={enviar}
      className={variante === "linha" ? "formulario-linha" : "formulario"}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {children}
      <BotaoEnviar texto={botao} estilo={estiloBotao} />
      {estado?.erro && <p className="aviso aviso-erro" role="alert">{estado.erro}</p>}
      {estado?.ok && variante === "padrao" && <p className="aviso aviso-ok" role="status">{estado.ok}</p>}
    </form>
  );
}
