import { Formulario } from "@/componentes/Formulario";
import { Cabecalho } from "@/componentes/ui";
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
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: contrato.nome, href: `/contratos/${id}` }, { nome: "Editar" }]}
        titulo="Editar contrato"
      />
      <div className="folha folha-corpo folha-form">
        <Formulario acao={salvarContrato} botao="Salvar alterações">
          <input type="hidden" name="id" value={id} />
          <CamposContrato contrato={contrato} />
          <label className="opcao">
            <input type="checkbox" name="ativo" defaultChecked={contrato.ativo} />
            <span>
              Contrato ativo
              <span className="dica" style={{ display: "block" }}>
                Desmarque quando o contrato terminar: ele sai do menu e não recebe serviços novos.
              </span>
            </span>
          </label>
        </Formulario>
      </div>
    </>
  );
}
