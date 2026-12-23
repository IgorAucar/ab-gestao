import { describe, expect, it } from "vitest";
import { agruparAnexos } from "./anexos";

const anexo = (tipo: string, enviadoPor: string, hora: string) => ({
  tipo,
  enviadoPor,
  enviadoPorId: enviadoPor,
  criadoEm: new Date(`2026-12-23T${hora}:00Z`),
});

describe("fotos e documentos por assunto", () => {
  it("separa por assunto, sempre na mesma ordem, sem grupo vazio", () => {
    const grupos = agruparAnexos([
      anexo("CALCULO", "Carol", "12:49"),
      anexo("PROPOSTA", "Bruno", "12:48"),
      anexo("COTACAO", "Bruno", "12:48"),
      anexo("NOTA_FISCAL", "Neto", "12:47"),
      anexo("FOTO", "Bruno", "12:40"),
    ]);
    expect(grupos.map((g) => [g.titulo, g.total])).toEqual([
      ["Fotos do local", 1],
      ["Cotações e propostas", 2],
      ["Cálculo do orçamento", 1],
      ["Outros documentos", 1],
    ]);
  });

  it("junta o que a mesma pessoa mandou de uma vez e separa pessoas e horários", () => {
    const [fotos] = agruparAnexos([
      anexo("FOTO", "Neto", "15:01"),
      anexo("FOTO", "Bruno", "15:00"),
      anexo("FOTO", "Bruno", "12:09"),
      anexo("FOTO", "Bruno", "12:00"),
    ]);
    expect(fotos.envios.map((e) => [e.enviadoPor, e.itens.length])).toEqual([["Neto", 1], ["Bruno", 1], ["Bruno", 2]]);
  });
});
