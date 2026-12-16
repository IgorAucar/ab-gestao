"use client";

// Campo de fotos e arquivos: aceita vários, soma a cada escolha e mostra o que
// vai ser enviado. O <input> de verdade fica por cima do botão (transparente),
// então vale clicar, usar o teclado ou arrastar arquivos para ele.
import { FileText, ImagePlus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { juntarArquivos } from "@/dominio/arquivos";

type Props = {
  nome: string;
  rotulo: string;
  accept: string;
  obrigatorio?: boolean;
  dica?: string;
  /** Só fotos: muda o texto do botão. */
  soFotos?: boolean;
};

function tamanho(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function Miniatura({ arquivo }: { arquivo: File }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!arquivo.type.startsWith("image/")) return;
    const nova = URL.createObjectURL(arquivo);
    setUrl(nova);
    return () => URL.revokeObjectURL(nova);
  }, [arquivo]);
  // HEIC (iPhone) não abre em todo navegador: cai no ícone.
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" onError={() => setUrl(undefined)} />
  ) : (
    <span className="arquivos-icone">
      <FileText aria-hidden="true" />
    </span>
  );
}

export function CampoArquivos({ nome, rotulo, accept, obrigatorio, dica, soFotos }: Props) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [lista, setLista] = useState<File[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);

  // O formulário limpa os campos depois de salvar: a lista acompanha.
  useEffect(() => {
    const form = entrada.current?.form;
    const limpar = () => {
      setLista([]);
      setAvisos([]);
    };
    form?.addEventListener("reset", limpar);
    return () => form?.removeEventListener("reset", limpar);
  }, []);

  function guardar(arquivos: File[]) {
    const dt = new DataTransfer();
    for (const a of arquivos) dt.items.add(a);
    if (entrada.current) entrada.current.files = dt.files;
    setLista(arquivos);
  }

  const oQue = soFotos ? "fotos" : "fotos ou arquivos";
  return (
    <div className="campo-arquivos">
      <span className="campo-arquivos-rotulo" id={`${id}-rotulo`}>
        {rotulo}
      </span>
      <div className="arquivos-escolher">
        <input
          ref={entrada}
          name={nome}
          type="file"
          accept={accept}
          multiple
          required={obrigatorio}
          aria-labelledby={`${id}-rotulo`}
          aria-describedby={`${id}-dica`}
          onChange={(e) => {
            const r = juntarArquivos(lista, Array.from(e.target.files ?? []));
            guardar(r.lista);
            setAvisos(r.avisos);
          }}
        />
        <span className="arquivos-botao" aria-hidden="true">
          <ImagePlus />
          {lista.length ? "Adicionar mais" : `Escolher ${oQue}`}
        </span>
      </div>
      <span className="dica" id={`${id}-dica`}>
        {dica ?? "Pode escolher mais de um, até 15 MB cada."}
      </span>
      {avisos.length > 0 && (
        <div className="aviso aviso-atencao" role="alert">
          {avisos.map((a) => (
            <p key={a}>{a}</p>
          ))}
        </div>
      )}
      {lista.length > 0 && (
        <>
          <p className="arquivos-total" role="status">
            {lista.length === 1 ? "1 arquivo escolhido" : `${lista.length} arquivos escolhidos`}
          </p>
          <ul className="arquivos-lista">
            {lista.map((a, i) => (
              <li key={`${a.name}-${a.size}-${a.lastModified}`}>
                <Miniatura arquivo={a} />
                <span className="arquivos-nome">
                  <span>{a.name}</span>
                  <small>{tamanho(a.size)}</small>
                </span>
                <button
                  type="button"
                  className="botao-icone"
                  aria-label={`Tirar ${a.name}`}
                  title="Tirar"
                  onClick={() => {
                    guardar(lista.filter((_, j) => j !== i));
                    setAvisos([]);
                  }}
                >
                  <X aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
