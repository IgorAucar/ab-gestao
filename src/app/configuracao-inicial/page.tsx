import { redirect } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { TelaAcesso } from "@/componentes/TelaAcesso";
import { SENHA_MINIMA } from "@/lib/senha";
import { existeAlgumUsuario } from "@/nucleo/auth";
import { configurarPrimeiroAdmin } from "../login/actions";

export const dynamic = "force-dynamic";

// Aparece uma única vez: quando o banco ainda não tem nenhum usuário.
export default async function ConfiguracaoInicial() {
  if (await existeAlgumUsuario()) redirect("/login");

  return (
    <TelaAcesso>
      <div>
        <h1>Configuração inicial</h1>
        <p className="suave" style={{ marginTop: "0.35rem" }}>
          Crie o acesso do administrador. Os outros usuários são cadastrados depois, por ele.
        </p>
      </div>
      <Formulario acao={configurarPrimeiroAdmin} botao="Criar administrador" enviando="Criando…">
        <label>
          Nome
          <input name="nome" autoComplete="name" required />
        </label>
        <label>
          E-mail
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Senha (mínimo {SENHA_MINIMA} caracteres)
          <input name="senha" type="password" autoComplete="new-password" minLength={SENHA_MINIMA} required />
        </label>
        <label>
          Repita a senha
          <input name="confirmacao" type="password" autoComplete="new-password" required />
        </label>
      </Formulario>
    </TelaAcesso>
  );
}
