import { CampoDinheiro } from "@/componentes/ui";
import { NOMES_CATEGORIA } from "@/dominio/financeiro";
import type { DespesaDTO } from "@/nucleo/despesas";

export type OpcaoServico = { id: string; numero: number; titulo: string };

export function CamposConta({
  conta,
  servicos,
  vencimentoPadrao,
}: {
  conta?: DespesaDTO;
  servicos: OpcaoServico[];
  vencimentoPadrao?: string;
}) {
  const daEquipe = Boolean(conta?.pagamentoFixoId);
  return (
    <>
      <label>
        Categoria
        <select name="categoria" defaultValue={conta?.categoria ?? "MATERIAL"} disabled={daEquipe}>
          {Object.entries(NOMES_CATEGORIA).map(([valor, nome]) => (
            <option key={valor} value={valor}>
              {nome}
            </option>
          ))}
        </select>
        {/* select desabilitado não é enviado: manda o valor escondido */}
        {daEquipe && <input type="hidden" name="categoria" value="EQUIPE" />}
      </label>
      <label>
        Descrição
        <input name="descricao" defaultValue={conta?.descricao} placeholder="Ex.: boleto da loja X" required />
      </label>
      <label>
        Para quem
        <input name="favorecido" defaultValue={conta?.favorecido ?? ""} placeholder="Loja, prestador, pessoa" />
      </label>
      <CampoDinheiro nome="valor" rotulo="Valor (R$)" valor={conta?.valor} />
      <label>
        Vencimento
        <input name="vencimento" type="date" defaultValue={conta?.vencimento ?? vencimentoPadrao} required />
      </label>
      {!daEquipe && (
        <label>
          Serviço (opcional — para saber quanto cada serviço custou)
          <select name="servicoId" defaultValue={conta?.servico?.id ?? ""}>
            <option value="">— Despesa geral do contrato —</option>
            {servicos.map((s) => (
              <option key={s.id} value={s.id}>
                nº {s.numero} · {s.titulo}
              </option>
            ))}
          </select>
        </label>
      )}
      {conta?.itemCustoId && <input type="hidden" name="itemCustoId" value={conta.itemCustoId} />}
      <label>
        Observação
        <input name="observacao" defaultValue={conta?.observacao ?? ""} />
      </label>
    </>
  );
}
