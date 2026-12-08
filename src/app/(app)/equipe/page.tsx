import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { CampoDinheiro, Etiqueta, Valor } from "@/componentes/ui";
import { NOMES_REGRA } from "@/dominio/calendario";
import { COR_SITUACAO, NOMES_SITUACAO } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import { pode } from "@/dominio/permissoes";
import { formatarData, mesAtualManaus } from "@/lib/datas";
import { exigirPagina } from "@/lib/sessao-next";
import { listarContratos } from "@/nucleo/contratos";
import { listarEquipe, type FixoDTO } from "@/nucleo/equipe";
import { listarUsuarios } from "@/nucleo/usuarios";
import { novoPagamentoFixo, salvarPagamentoFixo } from "./actions";

function dataCurta(texto: string) {
  return formatarData(new Date(`${texto}T00:00:00Z`), true);
}

function SelecaoUsuario({ usuarios, valor }: { usuarios: { id: string; nome: string }[]; valor?: string }) {
  return (
    <label>
      Usuário do sistema (para a pessoa receber o próprio aviso)
      <select name="usuarioId" defaultValue={valor ?? ""}>
        <option value="">— Nenhum —</option>
        {usuarios.map((u) => (
          <option key={u.id} value={u.id}>
            {u.nome}
          </option>
        ))}
      </select>
    </label>
  );
}

export default async function Equipe() {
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
      <h1>Pagamentos da equipe</h1>
      <p className="suave">
        As contas de cada mês são criadas sozinhas. <strong>5º dia útil</strong>: conta o sábado (regra da CLT) e
        pula domingos e feriados; se cair num sábado, o pagamento fica para a sexta. <strong>Dia 20</strong>: se cair
        em fim de semana ou feriado, passa para o próximo dia útil. Feriados nacionais, do Amazonas e de Manaus são
        considerados.
      </p>

      {gerencia && (
        <details className="cartao detalhes" open={fixos.length === 0}>
          <summary>Novo pagamento fixo</summary>
          {ativosContratos.length === 0 ? (
            <p className="suave">Cadastre um contrato primeiro.</p>
          ) : (
            <Formulario acao={novoPagamentoFixo} botao="Criar pagamento fixo" limparAoSalvar>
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
              <SelecaoUsuario usuarios={usuarios} />
              <label>
                Quando
                <select name="regra" defaultValue="QUINTO_DIA_UTIL">
                  <option value="QUINTO_DIA_UTIL">Todo mês no 5º dia útil</option>
                  <option value="DIA_20">Todo mês no dia 20</option>
                </select>
              </label>
              <CampoDinheiro nome="valor" rotulo="Valor (R$)" />
              <label>
                A partir de
                <input name="inicio" type="month" defaultValue={mesAtualManaus()} required />
              </label>
            </Formulario>
          )}
          <p className="suave">Quem recebe duas vezes no mês (ex.: Bruno no 5º dia útil e no dia 20) tem dois pagamentos fixos.</p>
        </details>
      )}

      {fixos.length === 0 && <p className="suave">Nenhum pagamento fixo cadastrado.</p>}

      {[...porContrato.entries()].map(([contratoId, grupo]) => (
        <section key={contratoId} className="cartao">
          <h2>
            {grupo.nome}
            {gerencia && (
              <>
                {" "}
                <Link href={`/contratos/${contratoId}/contas?categoria=EQUIPE`} className="suave">
                  ver em Contas a pagar
                </Link>
              </>
            )}
          </h2>
          <ul className="lista-custos">
            {grupo.fixos.map((f) => (
              <li key={f.id} className={f.ativo ? "" : "inativo"}>
                <div className="custo-linha">
                  <span>
                    <strong>{f.pessoa}</strong>
                    <span className="suave">
                      {" "}
                      · {NOMES_REGRA[f.regra]}
                      {f.usuario ? ` · avisa ${f.usuario.nome}` : ""}
                      {!f.ativo ? " · desativado" : ""}
                    </span>
                  </span>
                  <strong>
                    <Valor centavos={f.valor} />
                  </strong>
                </div>
                {f.pagamentos.length > 0 && (
                  <table className="tabela">
                    <tbody>
                      {f.pagamentos.map((p) => (
                        <tr key={p.id}>
                          <td>{nomeReferencia(p.competencia)}</td>
                          <td>{dataCurta(p.vencimento)}</td>
                          <td className="direita">
                            <Valor centavos={p.valor} />
                            {p.ajustadoManualmente && <span className="suave"> (ajustado)</span>}
                          </td>
                          <td className="direita">
                            <Etiqueta cor={COR_SITUACAO[p.situacao]}>
                              {p.pagoEm ? `Pago em ${dataCurta(p.pagoEm)}` : NOMES_SITUACAO[p.situacao]}
                            </Etiqueta>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {gerencia && (
                  <details className="detalhes">
                    <summary>Alterar</summary>
                    <Formulario acao={salvarPagamentoFixo} botao="Salvar">
                      <input type="hidden" name="id" value={f.id} />
                      <label>
                        Quem recebe
                        <input name="pessoa" defaultValue={f.pessoa} required />
                      </label>
                      <SelecaoUsuario usuarios={usuarios} valor={f.usuario?.id} />
                      <CampoDinheiro nome="valor" rotulo="Valor (R$) — vale para os meses ainda não pagos" valor={f.valor} />
                      <label className="linha">
                        <input type="checkbox" name="ativo" defaultChecked={f.ativo} /> Ativo
                      </label>
                    </Formulario>
                    <p className="suave">Para mudar só um mês, use "Ajustar só este mês" em Contas a pagar.</p>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
