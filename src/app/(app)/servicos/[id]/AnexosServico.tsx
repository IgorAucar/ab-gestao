import { Paperclip } from "lucide-react";
import { CampoArquivos } from "@/componentes/CampoArquivos";
import { Formulario } from "@/componentes/Formulario";
import { Secao, Vazio } from "@/componentes/ui";
import { pode, type Ator } from "@/dominio/permissoes";
import { formatarDataHora } from "@/lib/datas";
import { NOMES_TIPO_ANEXO } from "@/nucleo/anexos";
import type { ServicoDTO } from "@/nucleo/servicos";
import { apagarAnexo, enviarAnexos } from "../actions";

export const FORMATOS_SERVICO = "image/*,application/pdf,.doc,.docx,.xls,.xlsx";

function tamanho(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

export function AnexosServico({ servico: s, ator }: { servico: ServicoDTO; ator: Ator }) {
  const podeAnexar = pode(ator.papel, "servicos.anexar") && s.status !== "CANCELADO";
  const sid = <input type="hidden" name="servicoId" value={s.id} />;
  return (
    <Secao titulo="Fotos e documentos" icone={<Paperclip aria-hidden="true" />}>
      {s.anexos.length === 0 ? (
        <Vazio titulo="Nenhuma foto ou documento.">{podeAnexar ? "Envie as fotos do local, cotações e documentos." : undefined}</Vazio>
      ) : (
        <ul className="lista-anexos">
          {s.anexos.map((a) => (
            <li key={a.id}>
              <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" tabIndex={-1} aria-hidden="true">
                {a.mime.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/anexos/${a.id}`} alt="" className="miniatura" loading="lazy" />
                ) : (
                  <span className="icone-arquivo">{a.nomeOriginal.split(".").pop()?.toUpperCase()}</span>
                )}
              </a>
              <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" className="nome-anexo">
                {a.nomeOriginal}
              </a>
              <span className="suave">
                {NOMES_TIPO_ANEXO[a.tipo as keyof typeof NOMES_TIPO_ANEXO] ?? a.tipo}, {tamanho(a.tamanho)}
                <br />
                {a.enviadoPor}, {formatarDataHora(a.criadoEm)}
              </span>
              {(a.enviadoPorId === ator.id || s.verFinanceiro) && (
                <Formulario
                  acao={apagarAnexo}
                  botao="Apagar"
                  variante="linha"
                  estiloBotao="secundario"
                  confirmar={`Apagar o anexo "${a.nomeOriginal}"?`}
                >
                  {sid}
                  <input type="hidden" name="anexoId" value={a.id} />
                </Formulario>
              )}
            </li>
          ))}
        </ul>
      )}
      {podeAnexar && (
        <details className="abrir abrir-painel esp-acima-4">
          <summary>Enviar fotos ou documentos</summary>
          <Formulario acao={enviarAnexos} botao="Enviar arquivos" limparAoSalvar enviando="Enviando…">
            {sid}
            <label>
              Tipo
              <select name="tipo" defaultValue="FOTO">
                {Object.entries(NOMES_TIPO_ANEXO).map(([tipo, nome]) => (
                  <option key={tipo} value={tipo}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <CampoArquivos
              nome="arquivos"
              rotulo="Arquivos"
              accept={FORMATOS_SERVICO}
              obrigatorio
              dica="Pode mandar vários de uma vez: fotos, PDF, Word ou Excel, até 15 MB cada."
            />
          </Formulario>
        </details>
      )}
    </Secao>
  );
}
