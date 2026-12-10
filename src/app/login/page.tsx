import { redirect } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { TelaAcesso } from "@/componentes/TelaAcesso";
import { obterUsuarioAtual } from "@/lib/sessao-next";
import { existeAlgumUsuario } from "@/nucleo/auth";
import { entrar } from "./actions";

export const dynamic = "force-dynamic";

export default async function Login() {
  if (await obterUsuarioAtual()) redirect("/");
  if (!(await existeAlgumUsuario())) redirect("/configuracao-inicial");

  return (
    <TelaAcesso>
      <div>
        <h1>Entrar</h1>
        <p className="suave" style={{ marginTop: "0.35rem" }}>
          Use o e-mail e a senha cadastrados pelo administrador.
        </p>
      </div>
      <Formulario acao={entrar} botao="Entrar" enviando="Entrando…">
        <label>
          E-mail
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Senha
          <input name="senha" type="password" autoComplete="current-password" required />
        </label>
      </Formulario>
      <p className="suave pequeno">Esqueceu a senha? Peça ao administrador para criar uma nova em Usuários.</p>
    </TelaAcesso>
  );
}
