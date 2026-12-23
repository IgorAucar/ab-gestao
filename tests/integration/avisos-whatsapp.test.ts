// Avisos no WhatsApp: 7 dias e 1 dia antes, sem repetir, param quando paga,
// nova tentativa em caso de erro. O canal é falso (registra o que "enviaria").
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { somarDias } from "@/dominio/calendario";
import type { Ator } from "@/dominio/permissoes";
import { ErroPermissao } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import type { CanalWhatsapp, Envio, ResultadoEnvio } from "@/lib/whatsapp";
import { contarAvisosParaConferir, enviarTesteWhatsapp, executarAvisosWhatsapp, listarAvisos, MAX_TENTATIVAS, statusWhatsapp } from "@/nucleo/avisos-whatsapp";
import { criarContrato } from "@/nucleo/contratos";
import { criarDespesa, editarDespesa, pagarDespesa } from "@/nucleo/despesas";
import { alterarUsuario } from "@/nucleo/usuarios";
import { criarUsuarioTeste, limparTudo, temBanco } from "./apoio";

const HOJE = "2027-03-01"; // dia fixo: o teste não depende da data em que roda

function canalFalso(falhar = false): CanalWhatsapp & { envios: Envio[] } {
  const envios: Envio[] = [];
  return {
    simulado: false,
    envios,
    async enviar(e): Promise<ResultadoEnvio> {
      envios.push(e);
      return falhar ? { ok: false, erro: "Template name does not exist" } : { ok: true, simulado: false, mensagemId: `wamid.${envios.length}` };
    },
  };
}

describe.skipIf(!temBanco)("avisos no WhatsApp (integração)", () => {
  let neto: Ator;
  let bruno: Ator;
  let contratoId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await limparTudo();
    const u = await Promise.all([criarUsuarioTeste("ADMIN", "neto"), criarUsuarioTeste("OPERACIONAL", "bruno"), criarUsuarioTeste("ADMIN", "outroadm")]);
    [neto, bruno] = u.map((x) => ({ id: x.id, papel: x.papel }));
    const outroAdm = u[2];
    await alterarUsuario(neto, neto.id, { whatsapp: "(92) 99123-4567", avisosWhatsapp: true });
    await alterarUsuario(neto, bruno.id, { whatsapp: "(92) 98888-7777", avisosWhatsapp: true }); // não é ADMIN: não recebe
    await alterarUsuario(neto, outroAdm.id, { whatsapp: "(92) 97777-6666", avisosWhatsapp: false }); // não pediu

    contratoId = (await criarContrato(neto, { nome: "DNIT", limiteCentavos: 90000000, prazoMeses: 20, dataInicio: "2027-01-01" })).id;
    const conta = async (nome: string, dias: number) => {
      const c = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: nome, valorCentavos: 10000, vencimento: somarDias(HOJE, dias) });
      ids[nome] = c.id;
    };
    await conta("em 8 dias", 8);
    await conta("em 7 dias", 7);
    await conta("em 3 dias", 3);
    await conta("amanhã", 1);
    await conta("hoje", 0);
    await conta("atrasada", -2);
    await conta("paga", 2);
    await pagarDespesa(neto, ids.paga, { pagoEm: "2026-12-01" });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("só o Neto (ADMIN que pediu os avisos) recebe", async () => {
    const st = await statusWhatsapp(neto);
    expect(st.destinatarios.map((d) => d.whatsapp)).toEqual(["5592991234567"]);
    await expect(statusWhatsapp(bruno)).rejects.toThrow(ErroPermissao);
  });

  it("primeira rodada: avisa 7 dias antes e 1 dia antes; não avisa paga, atrasada nem fora da janela", async () => {
    const canal = canalFalso();
    const r = await executarAvisosWhatsapp({ hoje: HOJE, canal });
    expect(r).toEqual({ enviados: 4, simulados: 0, erros: 0, destinatarios: 1 });
    expect(canal.envios.map((e) => e.parametros[0])).toEqual(["hoje", "amanhã", "em 3 dias", "em 7 dias"]);
    expect(canal.envios.every((e) => e.para === "5592991234567")).toBe(true);
    expect(canal.envios[1].parametros).toEqual(["amanhã", "DNIT", "R$ 100,00", "amanhã (02/03/2027)"]);

    const avisos = await prisma.avisoWhatsapp.findMany();
    const porConta = Object.fromEntries(avisos.map((a) => [a.despesaId, a.tipo]));
    expect(porConta[ids["em 7 dias"]]).toBe("SETE_DIAS");
    expect(porConta[ids["em 3 dias"]]).toBe("SETE_DIAS");
    expect(porConta[ids.amanhã]).toBe("UM_DIA");
    expect(porConta[ids.hoje]).toBe("UM_DIA");
    expect(avisos.every((a) => a.status === "ENVIADO" && a.mensagemId)).toBe(true);
  });

  it("rodar de novo no mesmo dia não repete nenhum aviso", async () => {
    const canal = canalFalso();
    expect(await executarAvisosWhatsapp({ hoje: HOJE, canal })).toMatchObject({ enviados: 0 });
    expect(canal.envios).toHaveLength(0);
  });

  it("dias depois: a conta de 7 dias recebe o aviso de 1 dia; a paga para de avisar", async () => {
    await pagarDespesa(neto, ids["em 8 dias"], { pagoEm: "2026-12-01" }); // paga antes do aviso
    const canal = canalFalso();
    const r = await executarAvisosWhatsapp({ hoje: somarDias(HOJE, 6), canal });
    expect(canal.envios.map((e) => e.parametros[0])).toEqual(["em 7 dias"]);
    expect(canal.envios[0].parametros[3]).toBe("amanhã (08/03/2027)");
    expect(r.enviados).toBe(1);
  });

  it("erro no envio fica registrado e é tentado de novo até 3 vezes", async () => {
    const c = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: "com erro", valorCentavos: 500, vencimento: "2027-03-20" });
    const dia = "2027-03-15";
    for (let i = 1; i <= MAX_TENTATIVAS + 1; i++) {
      const canal = canalFalso(true);
      const r = await executarAvisosWhatsapp({ hoje: dia, canal });
      expect(canal.envios.length).toBe(i <= MAX_TENTATIVAS ? 1 : 0);
      expect(r.erros).toBe(i <= MAX_TENTATIVAS ? 1 : 0);
    }
    const aviso = await prisma.avisoWhatsapp.findFirstOrThrow({ where: { despesaId: c.id } });
    expect(aviso).toMatchObject({ status: "ERRO", tentativas: MAX_TENTATIVAS, erro: "Template name does not exist" });

    // Configuração corrigida: uma conta nova sai normalmente.
    const lista = await listarAvisos(neto);
    expect(lista[0]).toMatchObject({ conta: "com erro", status: "ERRO", para: "neto" });
  });

  it("avisa novamente após mudar o vencimento e mantém a data do aviso anterior", async () => {
    const dados = { categoria: "BOLETO", descricao: "Prorrogada", valorCentavos: 10000, vencimento: "2027-05-10" };
    const conta = await criarDespesa(neto, contratoId, dados);
    const canal = canalFalso();
    await executarAvisosWhatsapp({ hoje: "2027-05-03", canal });
    await editarDespesa(neto, conta.id, { ...dados, vencimento: "2027-05-30" });
    await executarAvisosWhatsapp({ hoje: "2027-05-23", canal });
    await executarAvisosWhatsapp({ hoje: "2027-05-23", canal });
    expect(canal.envios).toHaveLength(2);
    expect(canal.envios[1].parametros[3]).toContain("30/05/2027");
    const avisos = (await listarAvisos(neto)).filter((a) => a.conta === dados.descricao);
    expect(avisos.map((a) => a.vencimento).sort()).toEqual(["2027-05-10", "2027-05-30"]);
  });

  it("recupera uma reserva interrompida uma só vez, mesmo com duas rodadas", async () => {
    const conta = await criarDespesa(neto, contratoId, {
      categoria: "BOLETO", descricao: "Interrompida", valorCentavos: 500, vencimento: "2027-06-10",
    });
    const hoje = "2027-06-03";
    const canal = canalFalso();
    // Simula a parada antes de chamar o canal. Depois da chamada o resultado é incerto.
    await prisma.avisoWhatsapp.create({ data: {
      despesaId: conta.id, usuarioId: neto.id, telefone: "5592991234567",
      tipo: "SETE_DIAS", vencimento: conta.vencimento, status: "RESERVADO",
    } });
    await executarAvisosWhatsapp({ hoje, canal });
    expect(canal.envios).toHaveLength(0);
    const where = { despesaId: conta.id };
    await prisma.avisoWhatsapp.updateMany({ where, data: { alteradoEm: new Date(Date.now() - 3600000) } });
    await Promise.all([executarAvisosWhatsapp({ hoje, canal }), executarAvisosWhatsapp({ hoje, canal })]);
    expect(canal.envios).toHaveLength(1);
    expect(await prisma.avisoWhatsapp.findFirst({ where })).toMatchObject({ status: "ENVIADO", tentativas: 2 });
  });

  it("reconfere o pagamento antes de mandar a próxima mensagem", async () => {
    const dados = { categoria: "BOLETO", descricao: "Primeira", valorCentavos: 500, vencimento: "2027-07-01" };
    await criarDespesa(neto, contratoId, dados);
    const segunda = await criarDespesa(neto, contratoId, { ...dados, descricao: "Segunda", vencimento: "2027-07-02" });
    const canal = canalFalso();
    const enviar = canal.enviar.bind(canal);
    canal.enviar = async (envio) => {
      if (envio.parametros[0] === "Primeira") await pagarDespesa(neto, segunda.id, { pagoEm: "2026-12-01" });
      return enviar(envio);
    };
    await executarAvisosWhatsapp({ hoje: dados.vencimento, canal });
    expect(canal.envios.map((e) => e.parametros[0])).toEqual(["Primeira"]);
  });

  it("não repete mensagem aceita quando a confirmação se perde", async () => {
    const hoje = "2027-08-01";
    const conta = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: "Perdida", valorCentavos: 500, vencimento: hoje });
    const canal = canalFalso();
    const falha = { ...canal, async enviar(e: Envio): Promise<never> {
      await canal.enviar(e);
      throw new Error("Confirmação perdida");
    } };
    expect((await executarAvisosWhatsapp({ hoje, canal: falha })).erros).toBe(1);
    const where = { despesaId: conta.id };
    await prisma.avisoWhatsapp.updateMany({ where, data: { alteradoEm: new Date(0) } });
    await executarAvisosWhatsapp({ hoje, canal });
    expect(canal.envios).toHaveLength(1);
    expect((await prisma.avisoWhatsapp.findFirstOrThrow({ where })).status).toBe("CONFERIR");
  });

  it("sem internet o aviso espera, mesmo por muitas rodadas, e sai uma vez quando volta", async () => {
    const hoje = "2027-10-01";
    const conta = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: "Sem internet", valorCentavos: 500, vencimento: hoje });
    const fora: CanalWhatsapp = { simulado: false, async enviar() { return { ok: false, naoSaiu: true, erro: "Sem conexão" }; } };
    const antes = await contarAvisosParaConferir(neto, hoje);
    for (let i = 0; i < MAX_TENTATIVAS + 2; i++) expect((await executarAvisosWhatsapp({ hoje, canal: fora })).erros).toBe(1);
    expect(await contarAvisosParaConferir(neto, hoje)).toBe(antes);
    const canal = canalFalso();
    await executarAvisosWhatsapp({ hoje, canal });
    await executarAvisosWhatsapp({ hoje, canal });
    expect(canal.envios).toHaveLength(1);
    expect((await prisma.avisoWhatsapp.findFirstOrThrow({ where: { despesaId: conta.id } })).status).toBe("ENVIADO");
  });

  it("conta os avisos em dúvida ou recusados três vezes até a conta ser paga ou vencer", async () => {
    const hoje = "2027-11-01";
    const conta = (descricao: string) => criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao, valorCentavos: 500, vencimento: hoje });
    const duvida = await conta("Dúvida");
    await executarAvisosWhatsapp({ hoje, canal: { simulado: false, async enviar() { return { ok: false, semConfirmacao: true, erro: "?" }; } } });
    expect(await contarAvisosParaConferir(neto, hoje)).toBe(1);
    await conta("Recusada");
    await executarAvisosWhatsapp({ hoje, canal: canalFalso(true) });
    expect(await contarAvisosParaConferir(neto, hoje)).toBe(1); // ainda vai tentar de novo
    for (let i = 1; i < MAX_TENTATIVAS; i++) await executarAvisosWhatsapp({ hoje, canal: canalFalso(true) });
    expect(await contarAvisosParaConferir(neto, hoje)).toBe(2);
    expect(await contarAvisosParaConferir(neto, somarDias(hoje, 1))).toBe(0);
    await pagarDespesa(neto, duvida.id, { pagoEm: "2026-12-01" });
    expect(await contarAvisosParaConferir(neto, hoje)).toBe(1);
    await expect(contarAvisosParaConferir(bruno, hoje)).rejects.toThrow(ErroPermissao);
  });

  it("o modo de teste não consome o aviso real nem apaga a simulação", async () => {
    const hoje = "2027-09-01";
    const conta = await criarDespesa(neto, contratoId, { categoria: "BOLETO", descricao: "Transição", valorCentavos: 500, vencimento: hoje });
    const simulado: CanalWhatsapp = { simulado: true, async enviar() { return { ok: true, simulado: true, mensagemId: null }; } };
    await executarAvisosWhatsapp({ hoje, canal: simulado });
    const canal = canalFalso();
    await executarAvisosWhatsapp({ hoje, canal });
    await executarAvisosWhatsapp({ hoje, canal });
    expect(canal.envios).toHaveLength(1);
    const registros = await prisma.avisoWhatsapp.findMany({ where: { despesaId: conta.id } });
    expect(registros.map((a) => a.status).sort()).toEqual(["ENVIADO", "SIMULADO"]);
  });

  it("sem ninguém para receber, a rotina não faz nada", async () => {
    await alterarUsuario(neto, neto.id, { avisosWhatsapp: false });
    const canal = canalFalso();
    expect(await executarAvisosWhatsapp({ hoje: HOJE, canal })).toEqual({ enviados: 0, simulados: 0, erros: 0, destinatarios: 0 });
    await alterarUsuario(neto, neto.id, { avisosWhatsapp: true });
  });

  it("mensagem de teste usa o mesmo modelo e valida o telefone", async () => {
    const canal = canalFalso();
    const { resultado, previa } = await enviarTesteWhatsapp(neto, "92 99123-4567", canal);
    expect(resultado.ok).toBe(true);
    expect(canal.envios[0].para).toBe("5592991234567");
    expect(previa).toContain("TESTE do sistema");
    await expect(enviarTesteWhatsapp(neto, "123", canal)).rejects.toThrow(/Telefone inválido/);
  });

  it("telefone inválido no cadastro é recusado", async () => {
    await expect(alterarUsuario(neto, bruno.id, { whatsapp: "99" })).rejects.toThrow(/Telefone inválido/);
    await alterarUsuario(neto, bruno.id, { whatsapp: "" });
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: bruno.id } })).whatsapp).toBeNull();
  });
});
