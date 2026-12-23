import Link from "next/link";
import { ReceiptText, Wallet } from "lucide-react";
import { Formulario } from "@/componentes/Formulario";
import { CampoDinheiro, Etiqueta, Secao, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { COR_SITUACAO, NOMES_SITUACAO } from "@/dominio/financeiro";
import { podeNoStatus } from "@/dominio/servico";
import type { ServicoDTO } from "@/nucleo/servicos";
import { ajustarValorFinal } from "../actions";

export function ContasServico({ servico: s }: { servico: ServicoDTO }) {
  if (!s.verFinanceiro) return null;
  return (
    <Secao titulo="Contas a pagar deste serviço" icone={<ReceiptText aria-hidden="true" />}>
      {s.contas.length === 0 ? (
        <Vazio titulo="Nenhuma conta a pagar ainda.">
          Toque em &ldquo;Gerar conta a pagar&rdquo; num custo aprovado ou lance a conta em{" "}
          <Link href={`/contratos/${s.contrato.id}/contas`}>Contas a pagar</Link>.
        </Vazio>
      ) : (
        <div className="rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th>Conta</th>
                <th>Vencimento</th>
                <th className="direita">Valor</th>
                <th className="direita">Situação</th>
              </tr>
            </thead>
            <tbody>
              {s.contas.map((c) => (
                <tr key={c.id}>
                  <td data-rotulo="Conta">{c.descricao}</td>
                  <td data-rotulo="Vencimento">{dataCurta(c.vencimento)}</td>
                  <td data-rotulo="Valor" className="direita">
                    <Valor centavos={c.valor} />
                  </td>
                  <td data-rotulo="Situação" className="direita">
                    <Etiqueta cor={COR_SITUACAO[c.situacao]}>{NOMES_SITUACAO[c.situacao]}</Etiqueta>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Secao>
  );
}

export function ValoresServico({ servico: s }: { servico: ServicoDTO }) {
  return (
    <Secao titulo="Valores" icone={<Wallet aria-hidden="true" />}>
      <dl className="pares valores-servico">
        <dt>Orçamento inicial</dt>
        <dd>
          <Valor centavos={s.valorOrcado} />
        </dd>
        <dt>Custos aprovados</dt>
        <dd>
          <Valor centavos={s.totais.custosAprovados} />
        </dd>
        {s.totais.custosPendentes > 0 && (
          <>
            <dt>Custos para aprovar</dt>
            <dd className="negativo">
              <Valor centavos={s.totais.custosPendentes} />
            </dd>
          </>
        )}
        {s.verFinanceiro && s.totais.custoReal > 0 && (
          <>
            <dt>Gasto em contas a pagar</dt>
            <dd>
              <Valor centavos={s.totais.custoReal} />
            </dd>
          </>
        )}
        {s.verFinanceiro && s.valorFinal != null && (
          <>
            <dt className="total">Valor final</dt>
            <dd className="total" data-valor="final">
              <Valor centavos={s.valorFinal} />
            </dd>
          </>
        )}
        {s.verFinanceiro && s.totais.lucro != null && (
          <>
            <dt className="total">Lucro</dt>
            <dd className={`total ${s.totais.lucro < 0 ? "negativo" : "positivo"}`} data-valor="lucro">
              <Valor centavos={s.totais.lucro} />
            </dd>
          </>
        )}
      </dl>
      {s.verFinanceiro && s.totais.custoEstimado > 0 && (
        <p className="secao-nota">
          O lucro ainda é uma estimativa: <Valor centavos={s.totais.custoEstimado} /> em custos aprovados não viraram
          conta a pagar.
        </p>
      )}
      {s.verFinanceiro && podeNoStatus(s.status, "definirValorFinal") && (
        <details className="abrir esp-acima-3">
          <summary>Ajustar valor final</summary>
          <Formulario acao={ajustarValorFinal} botao="Salvar valor final">
            <input type="hidden" name="servicoId" value={s.id} />
            <CampoDinheiro nome="valorFinal" rotulo="Valor final a cobrar (R$)" valor={s.valorFinal} />
          </Formulario>
        </details>
      )}
    </Secao>
  );
}
