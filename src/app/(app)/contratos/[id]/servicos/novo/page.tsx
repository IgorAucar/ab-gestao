import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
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
      <p className="trilha">
        <Link href="/">Início</Link> / <Link href={`/contratos/${id}`}>{contrato.nome}</Link> / Novo serviço
      </p>
      <h1>Novo serviço · {contrato.nome}</h1>
      <section className="cartao">
        <Formulario acao={novoServico} botao="Registrar serviço">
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
          <label>
            Fotos do local (opcional)
            <input name="fotos" type="file" accept="image/*" multiple />
          </label>
        </Formulario>
        <p className="suave">Cotações das lojas e mão de obra você lança na ficha do serviço, logo depois.</p>
      </section>
    </>
  );
}
