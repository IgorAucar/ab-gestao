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
        titulo="Lembretes"
        meta="O que está atrasado e o que vence nos próximos 7 dias."
      />
      <div className="largura-texto">
        <ListaLembretes grupos={grupos} comLinks={pode(usuario.papel, "financeiro.gerenciar")} />
      </div>
    </>
  );
}
