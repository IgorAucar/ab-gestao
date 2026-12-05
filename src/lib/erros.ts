// Erros com mensagem pronta para mostrar à pessoa que usa o sistema.

/** Uma regra de negócio impediu a ação (ex.: cobrar acima do limite). */
export class ErroRegra extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroRegra";
  }
}

/** O perfil da pessoa não permite a ação. */
export class ErroPermissao extends ErroRegra {
  constructor(mensagem = "Você não tem permissão para fazer isso.") {
    super(mensagem);
    this.name = "ErroPermissao";
  }
}

export class ErroNaoEncontrado extends ErroRegra {
  constructor(oQue: string) {
    super(`${oQue} não encontrado.`);
    this.name = "ErroNaoEncontrado";
  }
}

/** Converte qualquer erro em texto seguro para a tela (sem detalhes internos). */
export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof ErroRegra) return erro.message;
  console.error(erro);
  return "Algo deu errado. Tente de novo; se continuar, avise o suporte.";
}
