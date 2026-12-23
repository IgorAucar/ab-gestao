"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { EstadoForm } from "@/lib/acoes";
import { avisar } from "./Avisos";

type Props = {
  acao: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
  children?: React.ReactNode;
  botao: string;
  /** Texto de confirmação antes de enviar (ações que não têm volta). */
  confirmar?: string;
  /** "linha": botão pequeno ao lado de um item (aprovar, retirar...). */
  variante?: "padrao" | "linha";
  estiloBotao?: "primario" | "secundario" | "perigo";
  /** Texto do botão enquanto envia (padrão: "Salvando…"). */
  enviando?: string;
};

function BotaoEnviar({ texto, estilo, pequeno, enviando, pending }: {
  texto: string;
  estilo: string;
  pequeno: boolean;
  enviando: string;
  pending: boolean;
}) {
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
  variante = "padrao",
  estiloBotao = "primario",
  enviando = "Salvando…",
}: Props) {
  // A confirmação vai para o aviso fixo: o formulário pode sumir da tela depois
  // de salvar (conta paga, custo aprovado...), e o aviso continua visível.
  const [estado, enviar, pending] = useActionState(async (anterior: EstadoForm, form: FormData) => {
    const resultado = await acao(anterior, form);
    if (resultado?.ok) avisar(resultado.ok);
    return resultado;
  }, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);

  return (
    <form
      ref={ref}
      action={enviar}
      className={variante === "linha" ? "formulario-linha" : "formulario"}
      onSubmit={(e) => {
        // O React limpa o formulário depois de toda ação, até quando dá erro.
        // Enviando por aqui, o que foi digitado só some quando salva.
        e.preventDefault();
        if (confirmar && !window.confirm(confirmar)) return;
        const form = new FormData(e.currentTarget);
        startTransition(() => enviar(form));
      }}
    >
      {children}
      <BotaoEnviar texto={botao} estilo={estiloBotao} pequeno={variante === "linha"} enviando={enviando} pending={pending} />
      {estado?.erro && <p className="aviso aviso-erro" role="alert">{estado.erro}</p>}
    </form>
  );
}
