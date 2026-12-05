import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { exigirPagina } from "@/lib/sessao-next";
import { novoContrato } from "../actions";
import { CamposContrato } from "../CamposContrato";

export default async function NovoContrato() {
  await exigirPagina("contratos.criar");
  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / Novo contrato
      </p>
      <h1>Novo contrato</h1>
      <section className="cartao">
        <Formulario acao={novoContrato} botao="Criar contrato">
          <CamposContrato />
        </Formulario>
      </section>
    </>
  );
}
