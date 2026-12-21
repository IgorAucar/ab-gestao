"use client";

import Link from "next/link";

// Erro inesperado numa tela: explica e oferece tentar de novo, sem perder o menu.
export default function ErroTela({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="tela-erro" role="alert">
      <h1>Não foi possível abrir esta tela</h1>
      <p className="suave">
        Pode ter sido uma falha de conexão ou do servidor. Tente de novo; se continuar, avise o suporte com o horário em
        que aconteceu.
      </p>
      <div className="cabecalho-acoes">
        <button type="button" className="botao botao-primario" onClick={reset}>
          Tentar de novo
        </button>
        <Link href="/" className="botao botao-secundario">
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
