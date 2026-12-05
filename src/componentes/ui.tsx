// Peças visuais simples, sem estado (server components).
import { COR_STATUS, NOMES_STATUS, type StatusServico } from "@/dominio/servico";
import { formatarCentavos } from "@/lib/dinheiro";

export function EtiquetaStatus({ status }: { status: StatusServico }) {
  return <span className={`etiqueta etiqueta-${COR_STATUS[status]}`}>{NOMES_STATUS[status]}</span>;
}

export function Etiqueta({ cor, children }: { cor: "andamento" | "vencendo" | "pago" | "atrasado" | "neutro"; children: React.ReactNode }) {
  return <span className={`etiqueta etiqueta-${cor}`}>{children}</span>;
}

export function Valor({ centavos }: { centavos: number | null | undefined }) {
  return <>{centavos == null ? "—" : formatarCentavos(centavos)}</>;
}

export function Numero({ titulo, centavos, destaque, alerta }: { titulo: string; centavos: number; destaque?: boolean; alerta?: boolean }) {
  return (
    <div className={`numero ${destaque ? "numero-destaque" : ""} ${alerta ? "numero-alerta" : ""}`}>
      <span className="numero-titulo">{titulo}</span>
      <strong>{formatarCentavos(centavos)}</strong>
    </div>
  );
}

/** Campo de dinheiro: teclado numérico no celular, formato 1.234,56. */
export function CampoDinheiro({ nome, rotulo, valor, obrigatorio = true }: { nome: string; rotulo: string; valor?: number | null; obrigatorio?: boolean }) {
  return (
    <label>
      {rotulo}
      <input
        name={nome}
        inputMode="decimal"
        placeholder="0,00"
        defaultValue={valor == null ? undefined : formatarCentavos(valor).replace("R$ ", "")}
        required={obrigatorio}
        autoComplete="off"
      />
    </label>
  );
}
