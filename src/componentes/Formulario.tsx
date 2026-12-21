"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { EstadoForm } from "@/lib/acoes";
import { avisar } from "./Avisos";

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
  /** Texto do botão enquanto envia (padrão: "Salvando…"). */
  enviando?: string;
};

function BotaoEnviar({ texto, estilo, pequeno, enviando }: { texto: string; estilo: string; pequeno: boolean; enviando: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={`botao botao-${estilo} ${pequeno ? "botao-pequeno" : ""}`}
      disabled={pending}
      aria-busy={pending}
    >
      {pending && <span className="girando" aria-hidden="true" />}
      {pending ? enviando : texto}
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
  enviando = "Salvando…",
}: Props) {
  // A confirmação vai para o aviso fixo: o formulário pode sumir da tela depois
  // de salvar (conta paga, custo aprovado...), e o aviso continua visível.
  const [estado, enviar] = useActionState(async (anterior: EstadoForm, form: FormData) => {
    const resultado = await acao(anterior, form);
    if (resultado?.ok) avisar(resultado.ok);
    return resultado;
  }, null);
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
      <BotaoEnviar texto={botao} estilo={estiloBotao} pequeno={variante === "linha"} enviando={enviando} />
      {estado?.erro && <p className="aviso aviso-erro" role="alert">{estado.erro}</p>}
    </form>
  );
}
