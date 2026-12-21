// Gera o PDF do painel financeiro (A4), sem navegador: pdf-lib + Helvetica.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import type { PainelFinanceiro } from "@/nucleo/painel-financeiro";
import { formatarDataHora } from "./datas";
import { formatarCentavos } from "./dinheiro";

const A4: [number, number] = [595.28, 841.89];
const MARGEM = 40;
const LARGURA = A4[0] - MARGEM * 2;

const COR = {
  texto: rgb(0.06, 0.09, 0.16),
  suave: rgb(0.28, 0.33, 0.41),
  azul: rgb(0.12, 0.23, 0.54),
  linha: rgb(0.89, 0.91, 0.94),
  fundo: rgb(0.94, 0.96, 1),
  verde: rgb(0.09, 0.4, 0.2),
  vermelho: rgb(0.6, 0.11, 0.11),
};

/** A fonte padrão do PDF só tem os caracteres do Windows-1252: troca o resto. */
export function textoSeguro(texto: string): string {
  return texto
    .replace(/ /g, " ")
    .replace(/→/g, "->")
    .replace(/−/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”•…€]/g, "?");
}

class Folha {
  page!: PDFPage;
  y = 0;
  paginas: PDFPage[] = [];

  constructor(
    private doc: PDFDocument,
    private normal: PDFFont,
    private negrito: PDFFont,
  ) {
    this.novaPagina();
  }

  novaPagina() {
    this.page = this.doc.addPage(A4);
    this.paginas.push(this.page);
    this.y = A4[1] - MARGEM;
  }

  garantir(altura: number) {
    if (this.y - altura < MARGEM + 20) this.novaPagina();
  }

  escrever(texto: string, x: number, opcoes: { tamanho?: number; negrito?: boolean; cor?: RGB; direita?: number } = {}) {
    const tamanho = opcoes.tamanho ?? 10;
    const fonte = opcoes.negrito ? this.negrito : this.normal;
    const t = textoSeguro(texto);
    const posX = opcoes.direita !== undefined ? opcoes.direita - fonte.widthOfTextAtSize(t, tamanho) : x;
    this.page.drawText(t, { x: posX, y: this.y, size: tamanho, font: fonte, color: opcoes.cor ?? COR.texto });
  }

  /** Corta o texto para caber na largura (com reticências). */
  caber(texto: string, largura: number, tamanho = 10, negrito = false): string {
    const fonte = negrito ? this.negrito : this.normal;
    let t = textoSeguro(texto);
    if (fonte.widthOfTextAtSize(t, tamanho) <= largura) return t;
    while (t.length > 1 && fonte.widthOfTextAtSize(`${t}…`, tamanho) > largura) t = t.slice(0, -1);
    return `${t}…`;
  }

  titulo(texto: string) {
    this.garantir(30);
    this.escrever(texto, MARGEM, { tamanho: 18, negrito: true, cor: COR.azul });
    this.y -= 22;
  }

  linhaSuave(texto: string) {
    this.garantir(16);
    this.escrever(texto, MARGEM, { tamanho: 9, cor: COR.suave });
    this.y -= 14;
  }

  secao(texto: string) {
    this.garantir(40);
    this.y -= 10;
    this.escrever(texto, MARGEM, { tamanho: 12, negrito: true, cor: COR.azul });
    this.y -= 6;
    this.page.drawLine({
      start: { x: MARGEM, y: this.y },
      end: { x: MARGEM + LARGURA, y: this.y },
      thickness: 1,
      color: COR.linha,
    });
    this.y -= 14;
  }

  valor(rotulo: string, valor: string, opcoes: { negrito?: boolean; cor?: RGB } = {}) {
    this.garantir(16);
    this.escrever(rotulo, MARGEM, { negrito: opcoes.negrito });
    this.escrever(valor, 0, { negrito: true, cor: opcoes.cor, direita: MARGEM + LARGURA });
    this.y -= 15;
  }

  destaque(rotulo: string, valor: string, explicacao: string, cor: RGB) {
    const altura = 62;
    this.garantir(altura + 10);
    this.page.drawRectangle({ x: MARGEM, y: this.y - altura + 12, width: LARGURA, height: altura, color: COR.fundo });
    this.escrever(rotulo, MARGEM + 14, { tamanho: 10, cor: COR.suave });
    this.y -= 24;
    this.escrever(valor, MARGEM + 14, { tamanho: 22, negrito: true, cor });
    this.y -= 16;
    this.escrever(explicacao, MARGEM + 14, { tamanho: 8, cor: COR.suave });
    this.y -= 26;
  }

  /** larguras em fração da largura útil; colunas numéricas alinhadas à direita. */
  tabela(cabecalho: string[], linhas: string[][], larguras: number[], direita: boolean[]) {
    const xs: number[] = [];
    let x = MARGEM;
    for (const l of larguras) {
      xs.push(x);
      x += l * LARGURA;
    }
    const desenharLinha = (celulas: string[], negrito: boolean, cor?: RGB) => {
      this.garantir(16);
      celulas.forEach((c, i) => {
        const w = larguras[i] * LARGURA - 6;
        const t = this.caber(c, w, 9, negrito);
        if (direita[i]) this.escrever(t, 0, { tamanho: 9, negrito, cor, direita: xs[i] + larguras[i] * LARGURA });
        else this.escrever(t, xs[i], { tamanho: 9, negrito, cor });
      });
      this.y -= 5;
      this.page.drawLine({ start: { x: MARGEM, y: this.y }, end: { x: MARGEM + LARGURA, y: this.y }, thickness: 0.5, color: COR.linha });
      this.y -= 10;
    };
    desenharLinha(cabecalho, true, COR.suave);
    for (const l of linhas) {
      if (this.y - 16 < MARGEM + 20) {
        this.novaPagina();
        desenharLinha(cabecalho, true, COR.suave);
      }
      desenharLinha(l, false);
    }
  }

  rodape(texto: string) {
    const total = this.paginas.length;
    this.paginas.forEach((p, i) => {
      const t = textoSeguro(`${texto} · página ${i + 1} de ${total}`);
      p.drawText(t, { x: MARGEM, y: MARGEM - 10, size: 8, font: this.normal, color: COR.suave });
    });
  }
}

const R = formatarCentavos;
const corDoSinal = (v: number) => (v < 0 ? COR.vermelho : COR.verde);

export async function gerarPdfPainel(p: PainelFinanceiro): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(textoSeguro(`Painel financeiro – ${p.contrato.nome} – ${p.periodo.nome}`));
  doc.setAuthor("AB Gestão por Contratos");
  doc.setCreator("AB Gestão");
  const f = new Folha(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));

  f.titulo(`Painel financeiro – ${p.contrato.nome}`);
  f.linhaSuave(`${p.contrato.orgao ? `${p.contrato.orgao} · ` : ""}Período: ${p.periodo.nome}`);
  f.linhaSuave(`Gerado em ${formatarDataHora(p.geradoEm)} (horário de Manaus)`);
  f.y -= 8;

  f.destaque(
    "LUCRO NO CAIXA",
    R(p.lucro.caixa),
    `Recebido ${R(p.entradas.recebido)} − pago ${R(p.gastos.pago)} no período.`,
    corDoSinal(p.lucro.caixa),
  );

  const a = p.alertas;
  const alertas = [
    a.atrasadas.qtd > 0 && `${a.atrasadas.qtd} conta(s) atrasada(s): ${R(a.atrasadas.valor)}`,
    a.vencendo7.qtd > 0 && `${a.vencendo7.qtd} conta(s) vencendo em até 7 dias: ${R(a.vencendo7.valor)}`,
    p.entradas.aguardandoEnvio.qtd > 0 && `${p.entradas.aguardandoEnvio.qtd} medição(ões) com valor a enviar para a nota`,
    p.entradas.aguardandoNota.qtd > 0 && `${p.entradas.aguardandoNota.qtd} medição(ões) esperando a nota`,
    p.entradas.aguardandoRecebimento.qtd > 0 && `${p.entradas.aguardandoRecebimento.qtd} medição(ões) esperando o pagamento`,
    a.servicosAguardandoAprovacao > 0 && `${a.servicosAguardandoAprovacao} serviço(s) esperando aprovação`,
    a.custosPendentes > 0 && `${a.custosPendentes} custo(s) esperando aprovação`,
  ].filter((x): x is string => Boolean(x));
  if (alertas.length) {
    f.secao("Precisa de atenção");
    for (const t of alertas) {
      f.garantir(15);
      f.escrever(`• ${t}`, MARGEM);
      f.y -= 14;
    }
  }

  const n = p.numerosContrato;
  f.secao("Contrato");
  f.valor("Limite do contrato", R(n.limite));
  f.valor(`Já cobrado (medições fechadas) — ${n.consumoLimite.toLocaleString("pt-BR")}% do limite`, R(n.faturado));
  f.valor("Saldo do contrato", R(n.saldo), { negrito: true });
  f.valor("Na medição em montagem", R(n.emMedicao));
  f.valor("Prazo", `${n.mesesDecorridos} de ${p.contrato.prazoMeses} meses (${n.prazoUsado.toLocaleString("pt-BR")}%)`);

  const e = p.entradas;
  f.secao("Entradas");
  f.valor("Cobrado no período", R(e.cobrado));
  f.valor("Recebido no período", R(e.recebido), { negrito: true });
  if (e.diferencaRecebimento > 0) f.valor("Diferença entre cobrado e recebido (retenções)", R(e.diferencaRecebimento));
  f.valor("Total a receber", R(e.aReceber));
  f.valor(`   Valor a enviar para a nota (${e.aguardandoEnvio.qtd})`, R(e.aguardandoEnvio.valor));
  f.valor(`   Esperando a nota (${e.aguardandoNota.qtd})`, R(e.aguardandoNota.valor));
  f.valor(`   Esperando o pagamento (${e.aguardandoRecebimento.qtd})`, R(e.aguardandoRecebimento.valor));

  const g = p.gastos;
  f.secao("Gastos");
  f.valor("Pago no período", R(g.pago), { negrito: true });
  f.valor("Total a pagar (todas em aberto)", R(g.aPagar));
  f.valor("Atrasado", R(g.atrasado), { cor: g.atrasado > 0 ? COR.vermelho : undefined });
  if (g.porCategoria.length) {
    f.y -= 4;
    f.tabela(
      ["Categoria", "Pago no período", "A pagar"],
      g.porCategoria.map((c) => [c.nome, R(c.pago), R(c.aPagar)]),
      [0.5, 0.25, 0.25],
      [false, true, true],
    );
  }

  f.secao("Lucro");
  f.valor("Lucro no caixa (recebido − pago)", R(p.lucro.caixa), { negrito: true, cor: corDoSinal(p.lucro.caixa) });
  f.valor("Lucro previsto (cobrado − custo dos serviços cobrados)", R(p.lucro.previsto), { cor: corDoSinal(p.lucro.previsto) });
  f.valor("Custo dos serviços cobrados", R(p.lucro.custoServicosCobrados));
  f.valor("Despesas gerais pagas (sem serviço: equipe, gasolina...)", R(p.lucro.despesasGerais));

  if (p.meses.length) {
    f.secao("Mês a mês");
    f.tabela(
      ["Mês", "Cobrado", "Recebido", "Pago", "Lucro no caixa"],
      p.meses.map((m) => [m.nome, R(m.cobrado), R(m.recebido), R(m.pago), R(m.lucroCaixa)]),
      [0.2, 0.2, 0.2, 0.2, 0.2],
      [false, true, true, true, true],
    );
  }

  const linhasServico = (lista: PainelFinanceiro["servicos"]["melhores"]) =>
    lista.map((s) => [`nº ${s.numero} · ${s.titulo}${s.temEstimativa ? " *" : ""}`, R(s.valorFinal), R(s.custo), R(s.lucro)]);
  if (p.servicos.melhores.length) {
    f.secao("Serviços com mais lucro");
    f.tabela(["Serviço", "Valor final", "Custo", "Lucro"], linhasServico(p.servicos.melhores), [0.46, 0.18, 0.18, 0.18], [false, true, true, true]);
  }
  if (p.servicos.prejuizo.length) {
    f.secao("Serviços com prejuízo");
    f.tabela(["Serviço", "Valor final", "Custo", "Lucro"], linhasServico(p.servicos.prejuizo), [0.46, 0.18, 0.18, 0.18], [false, true, true, true]);
  }
  if ([...p.servicos.melhores, ...p.servicos.prejuizo].some((s) => s.temEstimativa)) {
    f.linhaSuave("* parte do custo ainda é estimativa (custo aprovado que não virou conta a pagar).");
  }

  f.rodape(`AB Gestão · ${p.contrato.nome} · ${p.periodo.nome}`);
  return doc.save();
}
