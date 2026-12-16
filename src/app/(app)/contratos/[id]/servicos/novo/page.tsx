import { CampoArquivos } from "@/componentes/CampoArquivos";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho } from "@/componentes/ui";
import { ouNaoEncontrado } from "@/lib/paginas";
import { exigirPagina } from "@/lib/sessao-next";
import { obterContrato } from "@/nucleo/contratos";
import { novoServico } from "../../../../servicos/actions";

// Pensado para o celular, na obra: poucos campos e fotos direto da câmera.
export default async function NovoServico({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ator = await exigirPagina("servicos.registrar");
  const contrato = await ouNaoEncontrado(obterContrato(ator, id));

  return (
    <>
      <Cabecalho
        trilha={[{ nome: "Início", href: "/" }, { nome: contrato.nome, href: `/contratos/${id}` }, { nome: "Novo serviço" }]}
        titulo="Novo serviço"
        meta="Cotações das lojas e mão de obra você lança na ficha do serviço, logo depois."
      />
      <div className="folha folha-corpo folha-form">
        <Formulario acao={novoServico} botao="Registrar serviço" enviando="Registrando…">
          <input type="hidden" name="contratoId" value={id} />
          <label>
            O que é o serviço
            <input name="titulo" placeholder="Ex.: troca de telhas do bloco B" required />
          </label>
          <label>
            Local
            <input name="local" placeholder="Ex.: Posto PRF km 12" required />
          </label>
          <label>
            Detalhes (opcional)
            <textarea name="descricao" rows={3} />
          </label>
          <CampoArquivos
            nome="fotos"
            rotulo="Fotos do local (opcional)"
            accept="image/*"
            soFotos
            dica="Pode mandar várias. No celular, dá para tirar a foto na hora e depois adicionar mais."
          />
        </Formulario>
      </div>
    </>
  );
}
