import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, Etiqueta, Secao } from "@/componentes/ui";
import { NOMES_PAPEIS, type Papel } from "@/dominio/permissoes";
import { formatarTelefone } from "@/dominio/whatsapp";
import { SENHA_MINIMA } from "@/lib/senha";
import { exigirPagina } from "@/lib/sessao-next";
import { listarUsuarios } from "@/nucleo/usuarios";
import { editarUsuario, novoUsuario } from "./actions";

const PAPEIS = Object.entries(NOMES_PAPEIS) as [Papel, string][];

function CamposWhatsapp({ whatsapp, avisos }: { whatsapp?: string | null; avisos?: boolean }) {
  return (
    <>
      <label>
        WhatsApp (opcional)
        <input name="whatsapp" inputMode="tel" placeholder="(92) 99123-4567" defaultValue={whatsapp ? formatarTelefone(whatsapp) : ""} />
      </label>
      <label className="opcao">
        <input type="checkbox" name="avisosWhatsapp" defaultChecked={avisos} />
        <span>
          Receber avisos de vencimento no WhatsApp
          <span className="dica" style={{ display: "block" }}>Só vale para administradores.</span>
        </span>
      </label>
    </>
  );
}

function SelecaoPapel({ valor }: { valor?: Papel }) {
  return (
    <select name="papel" defaultValue={valor ?? "OPERACIONAL"}>
      {PAPEIS.map(([papel, nome]) => (
        <option key={papel} value={papel}>
          {nome}
        </option>
      ))}
    </select>
  );
}

export default async function Usuarios() {
  const ator = await exigirPagina("usuarios.gerenciar");
  const usuarios = await listarUsuarios(ator);

  return (
    <>
      <Cabecalho
        titulo="Usuários"
        meta="Quem entra no sistema e o que cada um pode ver."
        acoes={
          <a href="#novo-usuario" className="botao botao-primario">
            Cadastrar pessoa
          </a>
        }
      />

      <div className="colunas">
        <Secao titulo="Pessoas" extra={<span className="suave pequeno">{usuarios.length} cadastradas</span>}>
          <ul className="lista">
            {usuarios.map((u) => (
              <li key={u.id}>
                <section className={`usuario ${u.ativo ? "" : "inativo"}`} aria-labelledby={`u-${u.id}`}>
                  <div className="linha">
                    <span>
                      <h3 id={`u-${u.id}`} className="linha-titulo">
                        {u.nome}
                      </h3>
                      <span className="linha-sub">
                        <span>{u.email}</span>
                        {u.whatsapp && <span>{formatarTelefone(u.whatsapp)}</span>}
                      </span>
                    </span>
                    <span style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <Etiqueta cor="neutro">{NOMES_PAPEIS[u.papel]}</Etiqueta>
                      {!u.ativo && <Etiqueta cor="atrasado">Sem acesso</Etiqueta>}
                    </span>
                  </div>
                  <div className="acoes-linha">
                    <details className="abrir">
                      <summary>Alterar perfil, senha ou WhatsApp</summary>
                      <Formulario acao={editarUsuario} botao="Salvar">
                        <input type="hidden" name="id" value={u.id} />
                        <label>
                          Perfil
                          <SelecaoPapel valor={u.papel} />
                        </label>
                        <label className="opcao">
                          <input type="checkbox" name="ativo" defaultChecked={u.ativo} /> Ativo (pode entrar no sistema)
                        </label>
                        <CamposWhatsapp whatsapp={u.whatsapp} avisos={u.avisosWhatsapp} />
                        <label>
                          Nova senha (deixe vazio para manter)
                          <input name="novaSenha" type="text" minLength={SENHA_MINIMA} autoComplete="off" />
                        </label>
                      </Formulario>
                    </details>
                  </div>
                </section>
              </li>
            ))}
          </ul>
        </Secao>

        <aside className="colunas-lado">
          <section className="secao folha folha-corpo" aria-labelledby="novo-usuario">
            <h2 id="novo-usuario" style={{ marginBottom: "1rem" }}>
              Novo usuário
            </h2>
            <Formulario acao={novoUsuario} botao="Criar usuário" limparAoSalvar enviando="Criando…">
              <label>
                Nome
                <input name="nome" required />
              </label>
              <label>
                E-mail
                <input name="email" type="email" required />
              </label>
              <label>
                Perfil
                <SelecaoPapel />
              </label>
              <label>
                Senha inicial (mínimo {SENHA_MINIMA})
                <input name="senha" type="text" minLength={SENHA_MINIMA} autoComplete="off" required />
              </label>
              <CamposWhatsapp />
            </Formulario>
          </section>
        </aside>
      </div>
    </>
  );
}
