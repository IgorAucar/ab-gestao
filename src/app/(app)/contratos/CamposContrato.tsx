import { CampoDinheiro } from "@/componentes/ui";
import type { ContratoDTO } from "@/nucleo/contratos";

export function CamposContrato({ contrato }: { contrato?: ContratoDTO }) {
  return (
    <>
      <div className="campos-2">
        <label>
          Nome do contrato
          <input name="nome" defaultValue={contrato?.nome} placeholder="Ex.: DNIT" required />
        </label>
        <label>
          Órgão / cliente
          <input name="orgao" defaultValue={contrato?.orgao ?? ""} />
        </label>
      </div>
      <CampoDinheiro nome="limite" rotulo="Limite do contrato (R$)" valor={contrato?.financeiro?.limite} />
      <div className="campos-2">
        <label>
          Prazo (meses)
          <input name="prazoMeses" type="number" inputMode="numeric" min={1} max={240} defaultValue={contrato?.prazoMeses} required />
        </label>
        <label>
          Início (opcional)
          <input
            name="dataInicio"
            type="date"
            defaultValue={contrato?.dataInicio ? contrato.dataInicio.toISOString().slice(0, 10) : undefined}
          />
        </label>
      </div>
    </>
  );
}
