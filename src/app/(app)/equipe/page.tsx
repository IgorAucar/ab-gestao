import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { Cabecalho, CampoDinheiro, Etiqueta, Secao, Valor, Vazio, dataCurta } from "@/componentes/ui";
import { NOMES_REGRA } from "@/dominio/calendario";
import { COR_SITUACAO, NOMES_SITUACAO } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import { pode } from "@/dominio/permissoes";
import { mesAtualManaus } from "@/lib/datas";
import { exigirPagina } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { listarEquipe, type FixoDTO } from "@/nucleo/equipe";
import { listarUsuarios } from "@/nucleo/usuarios";
import { novoPagamentoFixo, salvarPagamentoFixo } from "./actions";

function SelecaoUsuario({ usuarios, valor }: { usuarios: { id: string; nome: string }[]; valor?: string }) {
  return (
    <label>
      Usuário do sistema (opcional)
      <select name="usuarioId" defaultValue={valor ?? ""}>
        <option value="">— Nenhum —</option>
        {usuarios.map((u) => (
          <option key={u.id} value={u.id}>
            {u.nome}
          </option>
        ))}
      </select>
      <span className="dica">A pessoa escolhida vê o aviso do próprio pagamento nos lembretes.</span>
    </label>
  );
}

export default async function Equipe({ searchParams }: { searchParams: Promise<{ novo?: string }> }) {
  const { novo } = await searchParams;
  const ator = await exigirPagina("equipe.ver");
  const gerencia = pode(ator.papel, "equipe.gerenciar");
  const [fixos, contratos, usuarios] = await Promise.all([
    listarEquipe(ator),
    gerencia ? listarContratos(ator) : Promise.resolve([]),
    gerencia ? listarUsuarios(ator) : Promise.resolve([]),
  ]);
  const ativosContratos = contratos.filter((c) => c.ativo);

  const porContrato = new Map<string, { nome: string; fixos: FixoDTO[] }>();
  for (const f of fixos) {
    const grupo = porContrato.get(f.contrato.id) ?? { nome: f.contrato.nome, fixos: [] };
    grupo.fixos.push(f);
    porContrato.set(f.contrato.id, grupo);
  }

  return (
    <>
      <Cabecalho
        titulo="Pagamentos da equipe"
        acoes={
          gerencia &&
          ativosContratos.length > 0 && (
            <a href="/equipe?novo=1#novo-fixo" className="botao botao-primario">
              Novo pagamento fixo
            </a>
          )
        }
      />
      <details className="abrir esp-abaixo-6 largura-texto">
        <summary>Como as datas são calculadas</summary>
        <p className="suave">
          As contas de cada mês são criadas sozinhas. <strong>5º dia útil</strong>: conta o sábado (regra da CLT) e pula
          domingos e feriados; se cair num sábado, o pagamento fica para a sexta. <strong>Dia 20</strong>: se cair em fim
          de semana ou feriado, passa para o próximo dia útil. Feriados nacionais, do Amazonas e de Manaus são
          considerados.
        </p>
      </details>

      {gerencia && (
        <details id="novo-fixo" className="abrir abrir-painel esp-abaixo-8" open={fixos.length === 0 || Boolean(novo)}>
          <summary>Novo pagamento fixo</summary>
          {ativosContratos.length === 0 ? (
            <p className="suave">Cadastre um contrato primeiro.</p>
          ) : (
            <Formulario acao={novoPagamentoFixo} botao="Criar pagamento fixo" limparAoSalvar>
              <div className="campos-2">
                <label>
                  Contrato
                  <select name="contratoId" defaultValue={ativosContratos[0].id}>
                    {ativosContratos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Quem recebe
                  <input name="pessoa" placeholder="Ex.: Bruno" required />
                </label>
              </div>
              <SelecaoUsuario usuarios={usuarios} />
              <div className="campos-2">
                <label>
                  Quando
                  <select name="regra" defaultValue="QUINTO_DIA_UTIL">
                    <option value="QUINTO_DIA_UTIL">Todo mês no 5º dia útil</option>
                    <option value="DIA_20">Todo mês no dia 20</option>
                  </select>
                </label>
                <CampoDinheiro nome="valor" rotulo="Valor (R$)" />
              </div>
              <label>
                A partir de
                <input name="inicio" type="month" defaultValue={mesAtualManaus()} required />
              </label>
              <p className="dica">Quem recebe duas vezes no mês (ex.: Bruno no 5º dia útil e no dia 20) tem dois pagamentos fixos.</p>
            </Formulario>
          )}
        </details>
      )}

      {fixos.length === 0 && (
        <Vazio titulo="Nenhum pagamento fixo cadastrado.">
          {gerencia ? "Cadastre os salários acima. As contas de cada mês são criadas sozinhas em Contas a pagar." : undefined}
        </Vazio>
      )}

      {[...porContrato.entries()].map(([contratoId, grupo]) => (
        <Secao
          key={contratoId}
          titulo={grupo.nome}
          extra={
            gerencia && (
              <Link href={`/contratos/${contratoId}/contas?categoria=EQUIPE`} className="pequeno">
                Ver em Contas a pagar
              </Link>
            )
          }
        >
          <ul className="lista lista-custos">
            {grupo.fixos.map((f) => (
              <li key={f.id} className={f.ativo ? "" : "inativo"}>
                <div className="linha">
                  <span>
                    <span className="linha-titulo">{f.pessoa}</span>
                    <span className="linha-sub">
                      <span>{NOMES_REGRA[f.regra]}</span>
                      {f.usuario && <span>{f.usuario.nome} vê este aviso</span>}
                      {!f.ativo && <span>desativado</span>}
                    </span>
                  </span>
                  <span className="linha-valor">
                    <Valor centavos={f.valor} />
                    <small>por mês</small>
                  </span>
                </div>
                {f.pagamentos.length > 0 && (
                  <div className="rolagem esp-abaixo-2">
                    <table className="tabela">
                      <tbody>
                        {f.pagamentos.map((p) => (
                          <tr key={p.id}>
                            <td data-rotulo="Mês">{nomeReferencia(p.competencia)}</td>
                            <td data-rotulo="" className="suave">vence {dataCurta(p.vencimento)}</td>
                            <td data-rotulo="Valor" className="direita">
                              <Valor centavos={p.valor} />
                              {p.ajustadoManualmente && <span className="suave"> (ajustado)</span>}
                            </td>
                            <td data-rotulo="Situação" className="direita">
                              <Etiqueta cor={COR_SITUACAO[p.situacao]}>
                                {p.pagoEm ? `Pago em ${dataCurta(p.pagoEm)}` : NOMES_SITUACAO[p.situacao]}
                              </Etiqueta>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {gerencia && (
                  <div className="acoes-linha">
                    <details className="abrir">
                      <summary>Alterar</summary>
                      <Formulario acao={salvarPagamentoFixo} botao="Salvar alterações">
                        <input type="hidden" name="id" value={f.id} />
                        <label>
                          Quem recebe
                          <input name="pessoa" defaultValue={f.pessoa} required />
                        </label>
                        <SelecaoUsuario usuarios={usuarios} valor={f.usuario?.id} />
                        <CampoDinheiro
                          nome="valor"
                          rotulo="Valor (R$)"
                          valor={f.valor}
                          dica="Vale para os meses ainda não pagos. Para mudar só um mês, use “Ajustar só este mês” em Contas a pagar."
                        />
                        <label className="opcao">
                          <input type="checkbox" name="ativo" defaultChecked={f.ativo} /> Ativo
                        </label>
                      </Formulario>
                    </details>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Secao>
      ))}
    </>
  );
}
