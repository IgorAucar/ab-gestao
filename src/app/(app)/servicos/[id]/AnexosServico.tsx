import { Paperclip } from "lucide-react";
import { CampoArquivos } from "@/componentes/CampoArquivos";
import { Formulario } from "@/componentes/Formulario";
import { Secao, Vazio } from "@/componentes/ui";
import { agruparAnexos } from "@/dominio/anexos";
import { pode, type Ator } from "@/dominio/permissoes";
import { quandoFoi } from "@/lib/datas";
import { NOMES_TIPO_ANEXO } from "@/nucleo/anexos";
import type { ServicoDTO } from "@/nucleo/servicos";
import { apagarAnexo, enviarAnexos } from "../actions";
import { VisorFotos } from "./VisorFotos";

export const FORMATOS_SERVICO = "image/*,application/pdf,.doc,.docx,.xls,.xlsx";

function tamanho(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

// HEIC (iPhone) não abre em todo navegador: aparece como documento.
const apareceComoFoto = (mime: string) => mime.startsWith("image/") && !/hei[cf]/.test(mime);

export function AnexosServico({ servico: s, ator }: { servico: ServicoDTO; ator: Ator }) {
  const podeAnexar = pode(ator.papel, "servicos.anexar") && s.status !== "CANCELADO";
  const podeApagar = (a: { enviadoPorId: string }) => a.enviadoPorId === ator.id || s.verFinanceiro;
  const sid = <input type="hidden" name="servicoId" value={s.id} />;
  return (
    <Secao titulo="Fotos e documentos" icone={<Paperclip aria-hidden="true" />}>
      {s.anexos.length === 0 ? (
        <Vazio titulo="Nenhuma foto ou documento.">{podeAnexar ? "Envie as fotos do local, cotações e documentos." : undefined}</Vazio>
      ) : (
        <div className="assuntos">
          {agruparAnexos(s.anexos).map((g) => (
            <section key={g.titulo} className="assunto">
              <h3>
                {g.titulo} <span className="assunto-total">{g.total}</span>
              </h3>
              {g.envios.map((e) => {
                const fotos = e.itens.filter((a) => apareceComoFoto(a.mime));
                const documentos = e.itens.filter((a) => !apareceComoFoto(a.mime));
                const autoria = `${e.enviadoPor}, ${quandoFoi(e.quando)}`;
                return (
                  <div key={e.itens[0].id} className="envio">
                    <p className="envio-autoria">{autoria}</p>
                    {fotos.length > 0 && (
                      <VisorFotos
                        servicoId={s.id}
                        assunto={g.titulo}
                        fotos={fotos.map((a) => ({
                          id: a.id,
                          nome: a.nomeOriginal,
                          legenda: `${a.enviadoPor}, ${quandoFoi(a.criadoEm)}`,
                          podeApagar: podeApagar(a),
                        }))}
                      />
                    )}
                    {documentos.length > 0 && (
                      <ul className="documentos">
                        {documentos.map((a) => (
                          <li key={a.id}>
                            <a href={`/api/anexos/${a.id}`} target="_blank" rel="noopener" className="documento">
                              <span className="documento-tipo">{a.nomeOriginal.split(".").pop()?.slice(0, 4).toUpperCase()}</span>
                              <span>
                                <span className="nome-anexo">{a.nomeOriginal}</span>
                                <span className="suave">{tamanho(a.tamanho)}</span>
                              </span>
                            </a>
                            {podeApagar(a) && (
                              <Formulario
                                acao={apagarAnexo}
                                botao="Apagar"
                                enviando="Apagando…"
                                variante="linha"
                                estiloBotao="secundario"
                                confirmar={`Apagar o arquivo "${a.nomeOriginal}"? Não dá para desfazer.`}
                              >
                                {sid}
                                <input type="hidden" name="anexoId" value={a.id} />
                              </Formulario>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
      {podeAnexar && (
        <details className="abrir abrir-painel esp-acima-4">
          <summary>Enviar fotos ou documentos</summary>
          <Formulario acao={enviarAnexos} botao="Enviar arquivos" enviando="Enviando…">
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
