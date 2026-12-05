import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { exigirPagina } from "@/lib/sessao-next";
import { obterContrato } from "@/nucleo/contratos";
import { ouNaoEncontrado } from "@/lib/paginas";
import { salvarContrato } from "../../actions";
import { CamposContrato } from "../../CamposContrato";

export default async function EditarContrato({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ator = await exigirPagina("contratos.criar");
  const contrato = await ouNaoEncontrado(obterContrato(ator, id));

  return (
    <>
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${id}`}>{contrato.nome}</Link> / Editar
      </p>
      <h1>Editar contrato</h1>
      <section className="cartao">
        <Formulario acao={salvarContrato} botao="Salvar">
          <input type="hidden" name="id" value={id} />
          <CamposContrato contrato={contrato} />
          <label className="linha">
            <input type="checkbox" name="ativo" defaultChecked={contrato.ativo} /> Contrato ativo
          </label>
        </Formulario>
      </section>
    </>
  );
}
