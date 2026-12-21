// Painel financeiro do contrato (só o ADMIN).
// Destaque: LUCRO NO CAIXA = o que entrou (recebido) − o que saiu (pago) no período.
// Também: lucro previsto (cobrado − custo dos serviços cobrados), gastos por
// categoria, mês a mês, serviços com mais lucro e com prejuízo, alertas.
import type { CategoriaDespesa } from "@prisma/client";
import { somarMeses } from "@/dominio/calendario";
import { custoDoServico, CATEGORIAS, etapaCobranca, NOMES_CATEGORIA, situacaoDaConta } from "@/dominio/financeiro";
import { nomeReferencia } from "@/dominio/medicao";
import {
  dataDoBanco,
  dataManaus,
  lerChavePeriodo,
  montarPeriodo,
  noPeriodo,
  type Periodo,
} from "@/dominio/periodo";
import { exigir, type Ator } from "@/dominio/permissoes";
import { centavosOuNulo, decimalParaCentavos } from "@/lib/dinheiro";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";
import { ErroNaoEncontrado } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import { financeiroDoContrato } from "./contratos";
import { garantirPagamentosFixos } from "./equipe";
import { STATUS_CUSTO_SOLTO } from "./painel";

export type ServicoLucro = {
  id: string;
  numero: number;
  titulo: string;
  valorFinal: number;
  custo: number;
  lucro: number;
  /** true se parte do custo ainda é estimativa (custo aprovado sem conta). */
  temEstimativa: boolean;
};

export type MesPainel = { mes: string; nome: string; cobrado: number; recebido: number; pago: number; lucroCaixa: number };

export type PainelFinanceiro = {
  contrato: { id: string; nome: string; orgao: string | null; prazoMeses: number };
  periodo: Periodo;
  geradoEm: Date;
  numerosContrato: {
    limite: number;
    faturado: number;
    saldo: number;
    emMedicao: number;
    /** % do limite já cobrado (0–100+) */
    consumoLimite: number;
    mesesDecorridos: number;
    /** % do prazo já passado (0–100) */
    prazoUsado: number;
  };
  entradas: {
    cobrado: number;
    recebido: number;
    /** Retido/descontado: cobrado e recebido com valor menor (medições recebidas no período). */
    diferencaRecebimento: number;
    aReceber: number;
    aguardandoEnvio: { qtd: number; valor: number };
    aguardandoNota: { qtd: number; valor: number };
    aguardandoRecebimento: { qtd: number; valor: number };
  };
  gastos: {
    pago: number;
    aPagar: number;
    atrasado: number;
    porCategoria: { categoria: CategoriaDespesa; nome: string; pago: number; aPagar: number }[];
  };
  lucro: {
    caixa: number;
    previsto: number;
    custoServicosCobrados: number;
    /** Pago no período sem ligação a serviço (equipe, gasolina, alimentação...). */
    despesasGerais: number;
  };
  meses: MesPainel[];
  servicos: { melhores: ServicoLucro[]; prejuizo: ServicoLucro[] };
  alertas: {
    atrasadas: { qtd: number; valor: number };
    vencendo7: { qtd: number; valor: number };
    servicosAguardandoAprovacao: number;
    custosPendentes: number;
  };
};

function mesesEntre(inicio: string, fim: string): number {
  const [a1, m1, d1] = inicio.split("-").map(Number);
  const [a2, m2, d2] = fim.split("-").map(Number);
  let meses = (a2 - a1) * 12 + (m2 - m1);
  if (d2 < d1) meses -= 1;
  return Math.max(0, meses);
}

const pct = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 1000) / 10 : 0);

export async function obterPainelFinanceiro(ator: Ator, contratoId: string, chavePeriodo?: string): Promise<PainelFinanceiro> {
  exigir(ator, "financeiro.gerenciar");
  const contrato = await prisma.contrato.findUnique({ where: { id: contratoId } });
  if (!contrato) throw new ErroNaoEncontrado("Contrato");
  await garantirPagamentosFixos();

  const hoje = hojeManaus();
  const [numeros, medicoes, despesas, servicos, aguardandoAprovacao, custosPendentes] = await Promise.all([
    financeiroDoContrato(prisma, contratoId),
    prisma.medicao.findMany({ where: { contratoId, status: "FECHADA" }, include: { servicos: { select: { id: true } } } }),
    prisma.despesa.findMany({ where: { contratoId } }),
    prisma.servico.findMany({
      where: { contratoId, status: { not: "CANCELADO" }, valorFinal: { not: null } },
      include: {
        itens: { where: { ativo: true, aprovado: true }, select: { id: true, valor: true } },
        despesas: { select: { valor: true, valorPago: true, pagoEm: true, itemCustoId: true } },
      },
    }),
    prisma.servico.count({ where: { contratoId, status: "ORCADO" } }),
    prisma.itemCusto.count({ where: { ativo: true, aprovado: false, servico: { contratoId, status: { in: STATUS_CUSTO_SOLTO } } } }),
  ]);

  // ---------- período ----------
  const inicioContrato = dataDoBanco(contrato.dataInicio) ?? dataManaus(contrato.criadoEm);
  const datasMovimento = [
    inicioContrato,
    ...medicoes.map((m) => (m.fechadaEm ? dataManaus(m.fechadaEm) : null)),
    ...despesas.map((d) => dataDoBanco(d.pagoEm)),
  ].filter((d): d is string => Boolean(d));
  const primeiroMes = datasMovimento.length ? datasMovimento.sort()[0].slice(0, 7) : null;
  const periodo = montarPeriodo(lerChavePeriodo(chavePeriodo), mesAtualManaus(), primeiroMes);

  // ---------- custo e lucro por serviço ----------
  const lucroPorServico = new Map<string, ServicoLucro>();
  for (const s of servicos) {
    const custo = custoDoServico({
      // Conta paga vale pelo que foi pago; em aberto, pelo valor previsto.
      contasLigadas: s.despesas.map((d) => ({
        valor: d.pagoEm && d.valorPago ? decimalParaCentavos(d.valorPago) : decimalParaCentavos(d.valor),
        itemCustoId: d.itemCustoId,
      })),
      custosAprovados: s.itens.map((i) => ({ id: i.id, valor: decimalParaCentavos(i.valor) })),
    });
    const valorFinal = centavosOuNulo(s.valorFinal) ?? 0;
    lucroPorServico.set(s.id, {
      id: s.id,
      numero: s.numero,
      titulo: s.titulo,
      valorFinal,
      custo: custo.total,
      lucro: valorFinal - custo.total,
      temEstimativa: custo.estimado > 0,
    });
  }

  // ---------- entradas ----------
  const fechadaNoPeriodo = medicoes.filter((m) => m.fechadaEm && noPeriodo(dataManaus(m.fechadaEm), periodo));
  const total = (m: (typeof medicoes)[number]) => centavosOuNulo(m.valorTotal) ?? 0;
  const cobrado = fechadaNoPeriodo.reduce((s, m) => s + total(m), 0);
  const recebidasNoPeriodo = medicoes.filter((m) => noPeriodo(dataDoBanco(m.recebidoEm), periodo));
  const recebido = recebidasNoPeriodo.reduce((s, m) => s + (centavosOuNulo(m.valorRecebido) ?? 0), 0);
  const diferencaRecebimento = recebidasNoPeriodo.reduce(
    (s, m) => s + total(m) - (centavosOuNulo(m.valorRecebido) ?? 0),
    0,
  );
  const grupo = (etapa: ReturnType<typeof etapaCobranca>) => {
    const lista = medicoes.filter((m) => etapaCobranca(m) === etapa);
    return { qtd: lista.length, valor: lista.reduce((s, m) => s + total(m), 0) };
  };
  const aguardandoEnvio = grupo("ENVIAR_VALOR");
  const aguardandoNota = grupo("AGUARDANDO_NOTA");
  const aguardandoRecebimento = grupo("AGUARDANDO_RECEBIMENTO");

  // ---------- gastos ----------
  const contas = despesas.map((d) => {
    const vencimento = dataDoBanco(d.vencimento)!;
    const pagoEm = dataDoBanco(d.pagoEm);
    return {
      categoria: d.categoria,
      servicoId: d.servicoId,
      valor: decimalParaCentavos(d.valor),
      valorPago: centavosOuNulo(d.valorPago) ?? 0,
      pagoEm,
      situacao: situacaoDaConta({ vencimento, pagoEm }, hoje),
    };
  });
  const pagasNoPeriodo = contas.filter((c) => noPeriodo(c.pagoEm, periodo));
  const abertas = contas.filter((c) => !c.pagoEm);
  const somaPago = (l: typeof contas) => l.reduce((s, c) => s + c.valorPago, 0);
  const somaValor = (l: typeof contas) => l.reduce((s, c) => s + c.valor, 0);
  const pago = somaPago(pagasNoPeriodo);
  const atrasadas = abertas.filter((c) => c.situacao === "ATRASADA");
  const vencendo = abertas.filter((c) => ["VENCE_HOJE", "VENCE_AMANHA", "VENCE_7_DIAS"].includes(c.situacao));

  const porCategoria = CATEGORIAS.map((categoria) => ({
    categoria,
    nome: NOMES_CATEGORIA[categoria],
    pago: somaPago(pagasNoPeriodo.filter((c) => c.categoria === categoria)),
    aPagar: somaValor(abertas.filter((c) => c.categoria === categoria)),
  })).filter((c) => c.pago > 0 || c.aPagar > 0);

  // ---------- lucro ----------
  const servicosCobrados = new Set(fechadaNoPeriodo.flatMap((m) => m.servicos.map((s) => s.id)));
  const custoServicosCobrados = [...servicosCobrados].reduce((s, id) => s + (lucroPorServico.get(id)?.custo ?? 0), 0);

  // ---------- mês a mês ----------
  const meses: MesPainel[] = periodo.meses.map((mes) => {
    const doMes = { inicio: `${mes}-01`, fim: `${somarMeses(mes, 1)}-01` };
    const c = medicoes.filter((m) => m.fechadaEm && noPeriodo(dataManaus(m.fechadaEm), doMes)).reduce((s, m) => s + total(m), 0);
    const r = medicoes
      .filter((m) => noPeriodo(dataDoBanco(m.recebidoEm), doMes))
      .reduce((s, m) => s + (centavosOuNulo(m.valorRecebido) ?? 0), 0);
    const p = somaPago(contas.filter((x) => noPeriodo(x.pagoEm, doMes)));
    return { mes, nome: nomeReferencia(mes), cobrado: c, recebido: r, pago: p, lucroCaixa: r - p };
  });

  // ---------- serviços ----------
  const candidatos =
    periodo.chave === "tudo"
      ? [...lucroPorServico.values()]
      : [...servicosCobrados].map((id) => lucroPorServico.get(id)).filter((s): s is ServicoLucro => Boolean(s));
  const melhores = candidatos.filter((s) => s.lucro > 0).sort((a, b) => b.lucro - a.lucro).slice(0, 5);
  const prejuizo = candidatos.filter((s) => s.lucro < 0).sort((a, b) => a.lucro - b.lucro);

  const mesesDecorridos = mesesEntre(inicioContrato, hoje);

  return {
    contrato: { id: contrato.id, nome: contrato.nome, orgao: contrato.orgao, prazoMeses: contrato.prazoMeses },
    periodo,
    geradoEm: new Date(),
    numerosContrato: {
      ...numeros,
      consumoLimite: pct(numeros.faturado, numeros.limite),
      mesesDecorridos,
      prazoUsado: Math.min(100, pct(mesesDecorridos, contrato.prazoMeses)),
    },
    entradas: {
      cobrado,
      recebido,
      diferencaRecebimento,
      aReceber: aguardandoEnvio.valor + aguardandoNota.valor + aguardandoRecebimento.valor,
      aguardandoEnvio,
      aguardandoNota,
      aguardandoRecebimento,
    },
    gastos: { pago, aPagar: somaValor(abertas), atrasado: somaValor(atrasadas), porCategoria },
    lucro: {
      caixa: recebido - pago,
      previsto: cobrado - custoServicosCobrados,
      custoServicosCobrados,
      despesasGerais: somaPago(pagasNoPeriodo.filter((c) => !c.servicoId)),
    },
    meses,
    servicos: { melhores, prejuizo },
    alertas: {
      atrasadas: { qtd: atrasadas.length, valor: somaValor(atrasadas) },
      vencendo7: { qtd: vencendo.length, valor: somaValor(vencendo) },
      servicosAguardandoAprovacao: aguardandoAprovacao,
      custosPendentes,
    },
  };
}
