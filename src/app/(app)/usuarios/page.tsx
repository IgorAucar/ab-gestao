import { Formulario } from "@/componentes/Formulario";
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
      <label className="linha">
        <input type="checkbox" name="avisosWhatsapp" defaultChecked={avisos} /> Receber avisos de vencimento no WhatsApp
        (administradores)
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
      <h1>Usuários</h1>

      <section className="cartao">
        <h2>Novo usuário</h2>
        <Formulario acao={novoUsuario} botao="Criar usuário" limparAoSalvar>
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

      {usuarios.map((u) => (
        <section key={u.id} className={`cartao ${u.ativo ? "" : "inativo"}`}>
          <h2>
            {u.nome} <span className="suave">· {u.email}</span>
          </h2>
          <Formulario acao={editarUsuario} botao="Salvar">
            <input type="hidden" name="id" value={u.id} />
            <label>
              Perfil
              <SelecaoPapel valor={u.papel} />
            </label>
            <label className="linha">
              <input type="checkbox" name="ativo" defaultChecked={u.ativo} /> Ativo (pode entrar no sistema)
            </label>
            <CamposWhatsapp whatsapp={u.whatsapp} avisos={u.avisosWhatsapp} />
            <label>
              Nova senha (deixe vazio para manter)
              <input name="novaSenha" type="text" minLength={SENHA_MINIMA} autoComplete="off" />
            </label>
          </Formulario>
        </section>
      ))}
    </>
  );
}
