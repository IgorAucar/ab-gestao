// Moldura das telas sem login (entrar e configuração inicial).
export function TelaAcesso({ children }: { children: React.ReactNode }) {
  return (
    <main className="tela-acesso">
      <section className="acesso-lado">
        <div className="acesso-marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo-completa-branca.png" alt="A B Manutenção e Reforma" className="acesso-logo" width={621} height={539} />
          <p className="acesso-sistema">AB Gestão</p>
        </div>
        <h2>Serviços, medições e contas de cada contrato, num lugar só.</h2>
        <div className="acesso-regua regua" aria-hidden="true">
          <div className="regua-barra">
            <span className="regua-cobrado regua-demo-cobrado" />
            <span className="regua-montagem regua-demo-montagem" />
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
