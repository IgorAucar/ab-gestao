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
        <textarea name="descricao" rows={2} defaultValue={conta?.descricao} placeholder="Ex.: boleto da loja X" required />
      </label>
      <label>
        Para quem
        <input name="favorecido" defaultValue={conta?.favorecido ?? ""} placeholder="Loja, prestador, pessoa" />
      </label>
      <div className="campos-2">
        <CampoDinheiro nome="valor" rotulo="Valor (R$)" valor={conta?.valor} />
        <label>
          Vencimento
          <input name="vencimento" type="date" defaultValue={conta?.vencimento ?? vencimentoPadrao} required />
        </label>
      </div>
      {!daEquipe && (
        <label>
          Serviço (opcional)
          <select name="servicoId" defaultValue={conta?.servico?.id ?? ""}>
            <option value="">— Despesa geral do contrato —</option>
            {servicos.map((s) => (
              <option key={s.id} value={s.id}>
                nº {s.numero} · {s.titulo}
              </option>
            ))}
          </select>
          <span className="dica">Ligar a conta a um serviço mostra quanto cada serviço custou.</span>
        </label>
      )}
      {conta?.itemCustoId && <input type="hidden" name="itemCustoId" value={conta.itemCustoId} />}
      <label>
        Observação (opcional)
        <input name="observacao" defaultValue={conta?.observacao ?? ""} />
      </label>
    </>
  );
}
