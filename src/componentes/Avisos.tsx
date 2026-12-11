"use client";

// Aviso de "salvo" fixo no canto da tela. Os formulários disparam o evento
// "ab-aviso" quando a ação dá certo; assim a confirmação aparece mesmo quando
// o item some da lista (ex.: conta paga sai de "a pagar").
import { useEffect, useState } from "react";

type Aviso = { id: number; texto: string };

export function avisar(texto: string) {
  window.dispatchEvent(new CustomEvent("ab-aviso", { detail: texto }));
}

export function Avisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);

  useEffect(() => {
    let proximo = 0;
    const ouvir = (e: Event) => {
      const texto = (e as CustomEvent<string>).detail;
      const id = ++proximo;
      setAvisos((lista) => [...lista.slice(-2), { id, texto }]);
      // Texto longo fica mais tempo na tela.
      setTimeout(() => setAvisos((lista) => lista.filter((a) => a.id !== id)), 4000 + texto.length * 50);
    };
    window.addEventListener("ab-aviso", ouvir);
    return () => window.removeEventListener("ab-aviso", ouvir);
  }, []);

  return (
    <div className="avisos-fixos" role="status" aria-live="polite">
      {avisos.map((a) => (
        <p key={a.id} className="aviso-fixo">
          <span aria-hidden="true">✓</span>
          {a.texto}
          <button
            type="button"
            className="aviso-fechar"
            aria-label="Fechar aviso"
            onClick={() => setAvisos((lista) => lista.filter((x) => x.id !== a.id))}
          >
            ×
          </button>
        </p>
      ))}
    </div>
  );
}
