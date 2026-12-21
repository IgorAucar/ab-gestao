import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, Etiqueta, Secao, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { NOMES_TIPO_AVISO, formatarTelefone, previaDaMensagem, TEXTO_MODELO } from "@/dominio/whatsapp";
import { formatarDataHora } from "@/lib/datas";
import { exigirPagina } from "@/lib/sessao-next";
import { listarAvisos, statusWhatsapp } from "@/nucleo/avisos-whatsapp";
import Link from "next/link";
import { testarEnvio, verificarAgora } from "./actions";

const COR_STATUS = { ENVIADO: "pago", SIMULADO: "andamento", ENVIANDO: "vencendo", ERRO: "atrasado" } as const;
const NOME_STATUS = { ENVIADO: "Enviado", SIMULADO: "Simulado (modo de teste)", ENVIANDO: "Enviando", ERRO: "Erro" } as const;

export default async function WhatsApp() {
  const ator = await exigirPagina("usuarios.gerenciar");
  const [st, avisos] = await Promise.all([statusWhatsapp(ator), listarAvisos(ator)]);

  return (
    <>
      <Cabecalho
        titulo={
          <>
            Avisos no WhatsApp{" "}
            {st.configurado ? <Etiqueta cor="pago">Conectado</Etiqueta> : <Etiqueta cor="vencendo">Modo de teste</Etiqueta>}
          </>
        }
        meta="Avisa 7 dias antes e 1 dia antes de cada conta a pagar e para quando a conta é paga. Os lembretes dentro do sistema funcionam sempre."
        acoes={<Formulario acao={verificarAgora} botao="Verificar e mandar avisos agora" estiloBotao="secundario" enviando="Verificando…" />}
      />

      {st.configurado ? (
        <p className="aviso aviso-ok" style={{ marginBottom: "2rem" }}>
          <span>
            Enviando pela conta comercial do WhatsApp com o modelo <strong>{st.modelo}</strong> ({st.idioma}).
          </span>
        </p>
      ) : (
        <p className="aviso aviso-atencao" style={{ marginBottom: "2rem" }}>
          <span>
            A conta comercial do WhatsApp ainda não foi ligada ao sistema. Por enquanto os avisos aparecem aqui como
            &ldquo;simulados&rdquo;, sem envio. Falta configurar: {st.faltando.join(", ")}. O passo a passo está em{" "}
            <code>docs/WHATSAPP.md</code>.
          </span>
        </p>
      )}

      <div className="painel-dois">
        <Secao titulo="Quem recebe">
          {st.destinatarios.length === 0 ? (
            <Vazio titulo="Ninguém ainda.">
              Em <Link href="/usuarios">Usuários</Link>, informe o WhatsApp do administrador e marque &ldquo;Receber avisos
              de vencimento no WhatsApp&rdquo;.
            </Vazio>
          ) : (
            <ul className="lista">
              {st.destinatarios.map((d) => (
                <li key={d.id} className="linha">
                  <span>
                    {d.nome} · {formatarTelefone(d.whatsapp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Secao>

        <Secao titulo="Mensagem de teste">
          <p className="suave" style={{ margin: "0.75rem 0" }}>
            Manda a mensagem de exemplo para um número, para conferir se a configuração está certa.
          </p>
          <Formulario acao={testarEnvio} botao="Enviar teste" enviando="Enviando…">
            <label>
              WhatsApp
              <input
                name="telefone"
                inputMode="tel"
                placeholder="(92) 99123-4567"
                defaultValue={st.destinatarios[0] ? formatarTelefone(st.destinatarios[0].whatsapp) : ""}
                required
              />
            </label>
          </Formulario>
          <p className="dica" style={{ margin: "1rem 0 0.4rem" }}>
            Como a mensagem chega:
          </p>
          <blockquote className="previa-whatsapp">
            {previaDaMensagem(["Boleto da loja X", "DNIT", "R$ 3.200,00", "amanhã (11/12/2026)"])}
          </blockquote>
        </Secao>
      </div>

      <Secao titulo="Últimos avisos">
        {avisos.length === 0 ? (
          <Vazio titulo="Nenhum aviso ainda.">Os avisos aparecem aqui quando alguma conta chega perto do vencimento.</Vazio>
        ) : (
          <div className="rolagem">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Conta</th>
                  <th>Aviso</th>
                  <th>Para</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {avisos.map((a) => (
                  <tr key={a.id}>
                    <td>
                      {a.conta}
                      <div className="suave pequeno">
                        {a.contrato}, vence {dataCurta(a.vencimento)}, <Valor centavos={a.valor} />
                      </div>
                    </td>
                    <td>{NOMES_TIPO_AVISO[a.tipo]}</td>
                    <td>{a.para}</td>
                    <td>
                      <Etiqueta cor={COR_STATUS[a.status]}>{NOME_STATUS[a.status]}</Etiqueta>
                      <div className="suave pequeno">
                        {formatarDataHora(a.quando)}
                        {a.status === "ERRO" && ` · tentativa ${a.tentativas}: ${a.erro}`}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      <details className="abrir">
        <summary>Texto do modelo para cadastrar na Meta</summary>
        <p className="suave" style={{ marginBottom: "0.6rem" }}>
          Nome: lembrete_vencimento. Categoria: Utilidade. Idioma: Português (BR).
        </p>
        <blockquote className="previa-whatsapp">{TEXTO_MODELO}</blockquote>
      </details>
    </>
  );
}
