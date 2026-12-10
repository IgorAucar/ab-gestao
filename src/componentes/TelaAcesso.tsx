// Moldura das telas sem login (entrar e configuração inicial).
export function TelaAcesso({ children }: { children: React.ReactNode }) {
  return (
    <main className="tela-acesso">
      <section className="acesso-lado">
        <div className="marca-ab">
          <span className="selo" aria-hidden="true">
            AB
          </span>
          <span>
            AB Gestão
            <small>Manutenções e Reformas</small>
          </span>
        </div>
        <h2>Serviços, medições e contas de cada contrato, num lugar só.</h2>
        <div className="acesso-regua regua" aria-hidden="true">
          <div className="regua-barra">
            <span className="regua-cobrado" style={{ width: "46%" }} />
            <span className="regua-montagem" style={{ width: "12%" }} />
          </div>
          <dl className="regua-legenda">
            <div>
              <dt>Cobrado</dt>
            </div>
            <div>
              <dt>Em montagem</dt>
            </div>
            <div>
              <dt>Saldo</dt>
            </div>
          </dl>
        </div>
      </section>
      <div className="acesso-form">{children}</div>
    </main>
  );
}
