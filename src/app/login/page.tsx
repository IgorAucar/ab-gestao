import { redirect } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { obterUsuarioAtual } from "@/lib/sessao-next";
import { existeAlgumUsuario } from "@/nucleo/auth";
import { entrar } from "./actions";

export const dynamic = "force-dynamic";

export default async function Login() {
  if (await obterUsuarioAtual()) redirect("/");
  if (!(await existeAlgumUsuario())) redirect("/configuracao-inicial");

  return (
    <main className="tela-acesso">
      <div className="cartao">
        <p className="marca-grande">AB</p>
        <h1>Gestão por Contratos</h1>
        <Formulario acao={entrar} botao="Entrar">
          <label>
            E-mail
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Senha
            <input name="senha" type="password" autoComplete="current-password" required />
          </label>
        </Formulario>
      </div>
    </main>
  );
}
