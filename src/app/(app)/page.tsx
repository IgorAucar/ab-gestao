import { exigirUsuario } from "@/lib/sessao-next";

// Início. Na etapa 1.3 mostra contratos e o que precisa de atenção.
export default async function Inicio() {
  const usuario = await exigirUsuario();
  return (
    <section className="cartao">
      <h1>Olá, {usuario.nome.split(" ")[0]}</h1>
      <p className="suave">Contratos e serviços chegam na próxima parte desta etapa.</p>
    </section>
  );
}
