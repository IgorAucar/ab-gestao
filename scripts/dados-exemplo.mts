// Dados de exemplo para conhecer o sistema (contrato DNIT, serviços, contas, equipe).
// Uso: npm run dados:exemplo  — só roda com o banco VAZIO (sem nenhum usuário).
import { prisma } from "@/lib/prisma";
import { criarPrimeiroAdmin } from "@/nucleo/auth";
import { criarUsuario, alterarUsuario } from "@/nucleo/usuarios";
import { criarContrato } from "@/nucleo/contratos";
import { criarServico, adicionarCusto, registrarOrcamento, aprovarServico, registrarAutorizacao, obterServico } from "@/nucleo/servicos";
import { abrirMedicao, incluirNaMedicao, fecharMedicao } from "@/nucleo/medicoes";
import { registrarEnvioDoValor, registrarNota, registrarRecebimento } from "@/nucleo/cobranca";
import { criarDespesa, pagarDespesa, gerarContaDoCusto } from "@/nucleo/despesas";
import { criarPagamentoFixo } from "@/nucleo/equipe";
import { somarDias, somarMeses } from "@/dominio/calendario";
import { hojeManaus, mesAtualManaus } from "@/lib/datas";

if ((await prisma.usuario.count()) > 0) {
  console.error("O banco já tem usuários: os dados de exemplo só entram num banco vazio.");
  process.exit(1);
}
const HOJE = hojeManaus(); const MES = mesAtualManaus();
const neto0 = await criarPrimeiroAdmin({ nome: "Neto", email: "neto@ab.com", senha: "senha-do-neto" });
const neto = { id: neto0.id, papel: "ADMIN" as const };
await alterarUsuario(neto, neto.id, { whatsapp: "(92) 99123-4567", avisosWhatsapp: true });
const b = await criarUsuario(neto, { nome: "Bruno", email: "bruno@ab.com", papel: "OPERACIONAL", senha: "senha-do-bruno" });
const c = await criarUsuario(neto, { nome: "Carol", email: "carol@ab.com", papel: "ORCAMENTO", senha: "senha-da-carol" });
await criarUsuario(neto, { nome: "Josy", email: "josy@ab.com", papel: "RH", senha: "senha-da-josy" });
const bruno = { id: b.id, papel: "OPERACIONAL" as const }; const carol = { id: c.id, papel: "ORCAMENTO" as const };
const contrato = await criarContrato(neto, { nome: "DNIT", orgao: "DNIT – Superintendência no Amazonas", limiteCentavos: 90000000, prazoMeses: 20, dataInicio: `${somarMeses(MES, -2)}-01` });

async function servico(titulo: string, local: string, custos: [string, string, number][], orc: number, final: number | null, autorizar: boolean) {
  const s = await criarServico(bruno, contrato.id, { titulo, local });
  for (const [tipo, desc, v] of custos) await adicionarCusto(bruno, s.id, { tipo, descricao: desc, fornecedor: tipo === "MATERIAL" ? "Casa do Construtor" : undefined, valorCentavos: v });
  if (orc) await registrarOrcamento(carol, s.id, orc);
  if (final) await aprovarServico(neto, s.id, final);
  if (autorizar) await registrarAutorizacao(bruno, s.id, { data: somarDias(HOJE, -2), referencia: "Ofício DNIT" });
  return s;
}
const s1 = await servico("Troca do telhado do bloco B", "Posto PRF km 12", [["MATERIAL", "Telhas fibrocimento", 1850000], ["MAO_DE_OBRA", "Equipe 5 dias", 900000]], 3500000, 4800000, true);
const s2 = await servico("Pintura da fachada", "Sede Manaus", [["MATERIAL", "Tinta acrílica 18L x10", 420000], ["MAO_DE_OBRA", "Pintores 4 dias", 600000]], 1500000, 2200000, true);
const s3 = await servico("Reforma dos banheiros", "Posto PRF km 45", [["MATERIAL", "Louças e metais", 1200000], ["TERCEIRIZADO", "Hidráulica", 800000]], 2800000, 3900000, true);
const s4 = await servico("Troca de lâmpadas LED", "Galpão", [["MATERIAL", "Lâmpadas LED x40", 180000]], 350000, 520000, true);
const s5 = await servico("Conserto do portão", "Sede Manaus", [["TERCEIRIZADO", "Serralheiro", 250000]], 380000, null, false);
await servico("Limpeza de calhas", "Posto PRF km 12", [], 0, null, false);
const s7 = await servico("Impermeabilização da laje", "Sede Manaus", [["MATERIAL", "Manta asfáltica", 950000]], 1600000, 2400000, false);

// Medições de 2 meses atrás e do mês passado: fechadas e recebidas
async function medicao(ref: string, servs: string[], recebido: number) {
  const m = await abrirMedicao(neto, contrato.id, ref);
  for (const id of servs) await incluirNaMedicao(neto, m.id, id);
  await fecharMedicao(neto, m.id);
  await registrarEnvioDoValor(neto, m.id, HOJE); await registrarNota(neto, m.id, { numero: `2026/${ref.slice(5)}`, data: HOJE });
  if (recebido) await registrarRecebimento(neto, m.id, { valorCentavos: recebido, data: HOJE });
  return m;
}
const m1 = await medicao(somarMeses(MES, -2), [s1.id, s2.id], 6650000);
const m2 = await medicao(somarMeses(MES, -1), [s3.id], 0);
// datas no passado para o gráfico mês a mês
const fim = (ref: string) => new Date(`${ref}-25T15:00:00Z`);
await prisma.medicao.update({ where: { id: m1.id }, data: { fechadaEm: fim(somarMeses(MES, -2)), valorEnviadoEm: new Date(`${somarMeses(MES,-2)}-26`), notaData: new Date(`${somarMeses(MES,-2)}-28`), recebidoEm: new Date(`${somarMeses(MES,-1)}-08`) } });
await prisma.medicao.update({ where: { id: m2.id }, data: { fechadaEm: fim(somarMeses(MES, -1)), valorEnviadoEm: new Date(`${somarMeses(MES,-1)}-26`), notaData: new Date(`${somarMeses(MES,-1)}-29`) } });

// Contas: custos que viraram contas pagas, despesas gerais, abertas e atrasada
for (const [s, mes] of [[s1, -2], [s2, -2], [s3, -1]] as const) {
  const ficha = await obterServico(neto, s.id);
  for (const item of ficha.custos) {
    const conta = await gerarContaDoCusto(neto, item.id, `${somarMeses(MES, mes)}-15`);
    await pagarDespesa(neto, conta.id, { pagoEm: `${somarMeses(MES, mes)}-15`, valorPagoCentavos: Math.round(item.valor * 1.04) });
  }
}
for (const [mes, v] of [[-2, 68000], [-1, 74000], [0, 41000]] as const) {
  const g = await criarDespesa(neto, contrato.id, { categoria: "GASOLINA", descricao: "Gasolina da equipe", valorCentavos: v, vencimento: `${somarMeses(MES, mes)}-10` });
  await pagarDespesa(neto, g.id, { pagoEm: `${somarMeses(MES, mes)}-10` > HOJE ? HOJE : `${somarMeses(MES, mes)}-10` });
  const a = await criarDespesa(neto, contrato.id, { categoria: "ALIMENTACAO", descricao: "Alimentação da equipe", valorCentavos: v / 2, vencimento: `${somarMeses(MES, mes)}-12` });
  await pagarDespesa(neto, a.id, { pagoEm: `${somarMeses(MES, mes)}-12` > HOJE ? HOJE : `${somarMeses(MES, mes)}-12` });
}
const ficha4 = await obterServico(neto, s4.id);
await gerarContaDoCusto(neto, ficha4.custos[0].id, somarDias(HOJE, 1));
await criarDespesa(neto, contrato.id, { categoria: "BOLETO", descricao: "Boleto aluguel do galpão", favorecido: "Imobiliária", valorCentavos: 250000, vencimento: somarDias(HOJE, 5) });
await criarDespesa(neto, contrato.id, { categoria: "TERCEIRIZADO", descricao: "Caçamba de entulho", favorecido: "Locadora", valorCentavos: 45000, vencimento: somarDias(HOJE, -3) });

// Equipe
for (const [pessoa, u, regra, v] of [["Bruno", bruno.id, "QUINTO_DIA_UTIL", 250000], ["Bruno", bruno.id, "DIA_20", 150000], ["Carol", carol.id, "QUINTO_DIA_UTIL", 300000], ["Josy", undefined, "QUINTO_DIA_UTIL", 220000]] as const) {
  await criarPagamentoFixo(neto, { contratoId: contrato.id, pessoa, usuarioId: u, regra, valorCentavos: v, inicioCompetencia: somarMeses(MES, -1) });
}
const pagas = await prisma.despesa.findMany({ where: { pagamentoFixoId: { not: null }, competencia: somarMeses(MES, -1) } });
for (const p of pagas) await pagarDespesa(neto, p.id, { pagoEm: p.vencimento.toISOString().slice(0, 10) });
void s5; void s7;
console.log("Dados de exemplo criados. Entre com:");
console.log("  Neto (administrador): neto@ab.com / senha-do-neto");
console.log("  Bruno (operacional):  bruno@ab.com / senha-do-bruno");
console.log("  Carol (orçamento):    carol@ab.com / senha-da-carol");
console.log("  Josy (RH):            josy@ab.com / senha-da-josy");
await prisma.$disconnect();
