import { ListaLembretes } from "@/componentes/ListaLembretes";
import { Cabecalho } from "@/componentes/ui";
import { pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { lembretes } from "@/nucleo/lembretes";

export default async function Lembretes() {
  const usuario = await exigirUsuario();
  const grupos = await lembretes(usuario);
  return (
    <>
      <Cabecalho
        titulo="Lembretes de vencimento"
        meta="Avisos 7 dias antes, 1 dia antes, no dia e quando atrasa. Somem quando a conta é paga."
      />
      <div style={{ maxWidth: "48rem" }}>
        <ListaLembretes grupos={grupos} comLinks={pode(usuario.papel, "financeiro.gerenciar")} />
      </div>
    </>
  );
}
