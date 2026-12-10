import { Formulario } from "@/componentes/Formulario";
import { Etiqueta, Valor } from "@/componentes/ui";
import { NOMES_TIPO_AVISO, formatarTelefone, previaDaMensagem, TEXTO_MODELO } from "@/dominio/whatsapp";
import { formatarData, formatarDataHora } from "@/lib/datas";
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
      <h1>Avisos no WhatsApp</h1>
      <p className="suave">
        O sistema avisa no WhatsApp 7 dias antes e 1 dia antes de cada conta a pagar. Quando a conta é paga, os avisos
        param. Os lembretes dentro do sistema continuam funcionando sempre.
      </p>

      <section className={`cartao ${st.configurado ? "" : "alertas"}`}>
        <h2>
          Situação{" "}
          {st.configurado ? <Etiqueta cor="pago">Conectado ao WhatsApp</Etiqueta> : <Etiqueta cor="vencendo">Modo de teste</Etiqueta>}
        </h2>
        {st.configurado ? (
          <p>
            Enviando pela conta comercial do WhatsApp com o modelo <strong>{st.modelo}</strong> ({st.idioma}).
          </p>
        ) : (
          <p>
            A conta comercial do WhatsApp ainda não foi ligada ao sistema. Por enquanto os avisos aparecem aqui como
            &ldquo;simulados&rdquo;, sem envio. Falta configurar: {st.faltando.join(", ")}. O passo a passo está no
            arquivo <code>docs/WHATSAPP.md</code> do projeto.
          </p>
        )}
        <h3>Quem recebe</h3>
        {st.destinatarios.length === 0 ? (
          <p className="suave">
            Ninguém ainda. Em <Link href="/usuarios">Usuários</Link>, informe o WhatsApp do administrador e marque
            &ldquo;Receber avisos de vencimento no WhatsApp&rdquo;.
          </p>
        ) : (
          <ul className="lista-simples">
            {st.destinatarios.map((d) => (
              <li key={d.id}>
                {d.nome} · {formatarTelefone(d.whatsapp)}
              </li>
            ))}
          </ul>
        )}
        <Formulario acao={verificarAgora} botao="Verificar e mandar avisos agora" variante="padrao" estiloBotao="secundario" />
      </section>

      <section className="cartao">
        <h2>Mensagem de teste</h2>
        <p className="suave">Manda a mensagem de exemplo para um número, para conferir se a configuração está certa.</p>
        <Formulario acao={testarEnvio} botao="Enviar teste">
          <label>
            WhatsApp
            <input name="telefone" inputMode="tel" placeholder="(92) 99123-4567" defaultValue={st.destinatarios[0] ? formatarTelefone(st.destinatarios[0].whatsapp) : ""} required />
          </label>
        </Formulario>
        <p className="suave">Prévia:</p>
        <blockquote className="previa-whatsapp">
          {previaDaMensagem(["Boleto da loja X", "DNIT", "R$ 3.200,00", "amanhã (11/12/2026)"])}
        </blockquote>
      </section>

      <section className="cartao">
        <h2>Últimos avisos</h2>
        {avisos.length === 0 ? (
          <p className="suave">Nenhum aviso ainda.</p>
        ) : (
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
                    {a.conta} <span className="suave">· {a.contrato} · vence {formatarData(new Date(`${a.vencimento}T00:00:00Z`), true)} · <Valor centavos={a.valor} /></span>
                  </td>
                  <td>{NOMES_TIPO_AVISO[a.tipo]}</td>
                  <td>{a.para}</td>
                  <td>
                    <Etiqueta cor={COR_STATUS[a.status]}>{NOME_STATUS[a.status]}</Etiqueta>
                    <div className="suave">
                      {formatarDataHora(a.quando)}
                      {a.status === "ERRO" && ` · tentativa ${a.tentativas}: ${a.erro}`}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <details className="cartao detalhes">
        <summary>Texto do modelo para cadastrar na Meta</summary>
        <p className="suave">Nome: lembrete_vencimento · Categoria: Utilidade · Idioma: Português (BR)</p>
        <blockquote className="previa-whatsapp">{TEXTO_MODELO}</blockquote>
      </details>
    </>
  );
}
