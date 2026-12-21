import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <div className="tela-erro">
      <h1>Página não encontrada</h1>
      <p className="suave">
        O endereço pode estar errado, o item pode ter sido excluído ou o seu perfil não tem acesso a ele.
      </p>
      <Link href="/" className="botao botao-primario">
        Voltar ao início
      </Link>
    </div>
  );
}
