import { ListaLembretes } from "@/componentes/ListaLembretes";
import { pode } from "@/dominio/permissoes";
import { exigirUsuario } from "@/lib/sessao-next";
import { lembretes } from "@/nucleo/lembretes";

export default async function Lembretes() {
  const usuario = await exigirUsuario();
  const grupos = await lembretes(usuario);
  return (
    <>
      <h1>Lembretes de vencimento</h1>
      <p className="suave">Avisos 7 dias antes, 1 dia antes, no dia e quando atrasa. Somem quando a conta é paga.</p>
      <section className="cartao">
        <ListaLembretes grupos={grupos} comLinks={pode(usuario.papel, "financeiro.gerenciar")} />
      </section>
    </>
  );
}
