"use client";

// Fotos de um envio: miniaturas lado a lado. Tocar abre a foto grande, com quem
// enviou, passar para a próxima e apagar.
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Formulario } from "@/componentes/Formulario";
import { apagarAnexo } from "../actions";

export type Foto = { id: string; nome: string; legenda: string; podeApagar: boolean };

export function VisorFotos({ servicoId, assunto, fotos }: { servicoId: string; assunto: string; fotos: Foto[] }) {
  const [aberta, setAberta] = useState<string | null>(null);
  const janela = useRef<HTMLDialogElement>(null);
  const posicao = fotos.findIndex((f) => f.id === aberta);
  const foto = fotos[posicao];

  // Abre a janela com a foto escolhida; fecha quando a foto foi apagada.
  useEffect(() => {
    if (foto && !janela.current?.open) janela.current?.showModal();
    if (!foto && janela.current?.open) janela.current.close();
  }, [foto]);

  const ir = (passo: number) => {
    const proxima = fotos[posicao + passo];
    if (proxima) setAberta(proxima.id);
  };

  return (
    <>
      <ul className="fotos">
        {fotos.map((f, i) => (
          <li key={f.id}>
            <a
              href={`/api/anexos/${f.id}`}
              target="_blank"
              rel="noopener"
              title={f.nome}
              aria-label={`Abrir ${f.nome}, ${assunto}, ${i + 1} de ${fotos.length}`}
              onClick={(e) => {
                // Ctrl, Shift ou botão do meio continuam abrindo em outra aba.
                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                setAberta(f.id);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/anexos/${f.id}`} alt="" className="miniatura" loading="lazy" />
            </a>
          </li>
        ))}
      </ul>
      <dialog
        ref={janela}
        className="visor"
        aria-label={assunto}
        onClose={() => setAberta(null)}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") ir(-1);
          if (e.key === "ArrowRight") ir(1);
        }}
      >
        {foto && (
          <div className="visor-corpo">
            <div className="visor-topo">
              <p>
                <strong>{assunto}</strong>
                <span>{foto.legenda}</span>
              </p>
              <button type="button" className="botao-icone" aria-label="Fechar" onClick={() => janela.current?.close()}>
                <X aria-hidden="true" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={foto.id} src={`/api/anexos/${foto.id}`} alt={foto.nome} className="visor-foto" />
            <div className="visor-acoes">
              {fotos.length > 1 && (
                <div className="visor-passar">
                  <button type="button" className="botao-icone" aria-label="Foto anterior" disabled={posicao === 0} onClick={() => ir(-1)}>
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <span>
                    {posicao + 1} de {fotos.length}
                  </span>
                  <button
                    type="button"
                    className="botao-icone"
                    aria-label="Próxima foto"
                    disabled={posicao === fotos.length - 1}
                    onClick={() => ir(1)}
                  >
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>
              )}
              {foto.podeApagar && (
                <Formulario
                  key={foto.id}
                  acao={apagarAnexo}
                  botao="Apagar foto"
                  enviando="Apagando…"
                  variante="linha"
                  estiloBotao="perigo"
                  confirmar="Apagar esta foto? Não dá para desfazer."
                >
                  <input type="hidden" name="servicoId" value={servicoId} />
                  <input type="hidden" name="anexoId" value={foto.id} />
                </Formulario>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
