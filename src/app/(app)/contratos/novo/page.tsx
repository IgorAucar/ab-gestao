import { Formulario } from "@/componentes/Formulario";
import { Cabecalho } from "@/componentes/ui";
import { exigirPagina } from "@/lib/sessao-next";
import { novoContrato } from "../actions";
import { CamposContrato } from "../CamposContrato";

export default async function NovoContrato() {
  await exigirPagina("contratos.criar");
  return (
    <>
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: "Novo contrato" }]}
        titulo="Novo contrato"
        meta="Cada contrato tem seus serviços, medições, contas a pagar e painel."
      />
      <div className="folha folha-corpo folha-form">
        <Formulario acao={novoContrato} botao="Criar contrato" enviando="Criando…">
          <CamposContrato />
        </Formulario>
      </div>
    </>
  );
}
