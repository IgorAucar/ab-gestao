import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ErroPermissao, ErroRegra } from "@/lib/erros";
import { prisma } from "@/lib/prisma";
import {
  autenticar,
  criarPrimeiroAdmin,
  criarSessao,
  encerrarSessao,
  existeAlgumUsuario,
  usuarioDaSessao,
} from "@/nucleo/auth";
import { alterarUsuario, criarUsuario, listarUsuarios } from "@/nucleo/usuarios";
import { limparTudo, temBanco } from "./apoio";

describe.skipIf(!temBanco)("acesso (integração)", () => {
  let neto: { id: string; papel: "ADMIN" };

  beforeAll(limparTudo);
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("configuração inicial cria o primeiro ADMIN só uma vez", async () => {
    expect(await existeAlgumUsuario()).toBe(false);
    const admin = await criarPrimeiroAdmin({ nome: "Neto", email: " Neto@AB.com ", senha: "senha-forte-1" });
    expect(admin.papel).toBe("ADMIN");
    expect(admin.email).toBe("neto@ab.com");
    expect(admin.senhaHash).not.toContain("senha-forte-1");
    neto = { id: admin.id, papel: "ADMIN" };

    await expect(
      criarPrimeiroAdmin({ nome: "Intruso", email: "x@x.com", senha: "senha-forte-1" }),
    ).rejects.toThrow(ErroRegra);
  });

  it("autentica com e-mail em qualquer caixa e recusa senha errada", async () => {
    expect(await autenticar("NETO@ab.com", "senha-forte-1")).toMatchObject({ nome: "Neto", papel: "ADMIN" });
    expect(await autenticar("neto@ab.com", "errada")).toBeNull();
    expect(await autenticar("ninguem@ab.com", "senha-forte-1")).toBeNull();
  });

  it("sessão: cria, identifica o usuário e encerra", async () => {
    const { token } = await criarSessao(neto.id);
    expect((await usuarioDaSessao(token))?.id).toBe(neto.id);

    const guardada = await prisma.sessao.findFirstOrThrow({ where: { usuarioId: neto.id } });
    expect(guardada.tokenHash).not.toBe(token);

    await encerrarSessao(token);
    expect(await usuarioDaSessao(token)).toBeNull();
    expect(await usuarioDaSessao("token-inventado")).toBeNull();
    expect(await usuarioDaSessao(undefined)).toBeNull();
  });

  it("sessão vencida não vale e é apagada", async () => {
    const { token } = await criarSessao(neto.id);
    await prisma.sessao.updateMany({ where: { usuarioId: neto.id }, data: { expiraEm: new Date(Date.now() - 1000) } });
    expect(await usuarioDaSessao(token)).toBeNull();
    expect(await prisma.sessao.count({ where: { usuarioId: neto.id } })).toBe(0);
  });

  it("ADMIN cadastra usuários; e-mail repetido é recusado", async () => {
    const bruno = await criarUsuario(neto, { nome: "Bruno", email: "bruno@ab.com", papel: "OPERACIONAL", senha: "senha-bruno" });
    expect(bruno).not.toHaveProperty("senhaHash");
    await expect(
      criarUsuario(neto, { nome: "Bruno 2", email: "BRUNO@ab.com", papel: "OPERACIONAL", senha: "senha-bruno" }),
    ).rejects.toThrow(/Já existe/);
    await expect(
      criarUsuario(neto, { nome: "Carol", email: "carol@ab.com", papel: "CHEFE", senha: "senha-carol" }),
    ).rejects.toThrow(/Perfil inválido/);
    await expect(
      criarUsuario(neto, { nome: "Carol", email: "carol@ab.com", papel: "ORCAMENTO", senha: "curta" }),
    ).rejects.toThrow(/pelo menos/);
  });

  it("quem não é ADMIN não gerencia usuários", async () => {
    const bruno = await prisma.usuario.findUniqueOrThrow({ where: { email: "bruno@ab.com" } });
    const ator = { id: bruno.id, papel: bruno.papel };
    await expect(listarUsuarios(ator)).rejects.toThrow(ErroPermissao);
    await expect(
      criarUsuario(ator, { nome: "X", email: "x@ab.com", papel: "ADMIN", senha: "senha-forte-1" }),
    ).rejects.toThrow(ErroPermissao);
  });

  it("desativar ou trocar a senha derruba as sessões; usuário inativo não entra", async () => {
    const bruno = await prisma.usuario.findUniqueOrThrow({ where: { email: "bruno@ab.com" } });
    const { token } = await criarSessao(bruno.id);

    await alterarUsuario(neto, bruno.id, { novaSenha: "nova-senha-bruno" });
    expect(await usuarioDaSessao(token)).toBeNull();
    expect(await autenticar("bruno@ab.com", "nova-senha-bruno")).not.toBeNull();

    await alterarUsuario(neto, bruno.id, { ativo: false });
    expect(await autenticar("bruno@ab.com", "nova-senha-bruno")).toBeNull();
  });

  it("ADMIN não pode se desativar nem perder o próprio perfil", async () => {
    await expect(alterarUsuario(neto, neto.id, { ativo: false })).rejects.toThrow(/si mesmo/);
    await expect(alterarUsuario(neto, neto.id, { papel: "RH" })).rejects.toThrow(/si mesmo/);
  });
});
