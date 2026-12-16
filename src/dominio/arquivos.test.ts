import { describe, expect, it } from "vitest";
import { juntarArquivos } from "./arquivos";

const MB = 1024 * 1024;
const foto = (name: string, mb = 1, lastModified = 1) => ({ name, size: mb * MB, lastModified });

describe("juntarArquivos", () => {
  it("soma as novas escolhas às anteriores, na ordem", () => {
    const { lista, avisos } = juntarArquivos([foto("a.jpg")], [foto("b.jpg"), foto("c.jpg")]);
    expect(lista.map((f) => f.name)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(avisos).toEqual([]);
  });

  it("não repete o mesmo arquivo, mas aceita fotos diferentes com o mesmo nome (câmera do celular)", () => {
    const { lista } = juntarArquivos([foto("image.jpg", 1, 1)], [foto("image.jpg", 1, 1), foto("image.jpg", 1, 2)]);
    expect(lista).toHaveLength(2);
  });

  it("escolha cancelada (nenhum novo) mantém o que já estava", () => {
    expect(juntarArquivos([foto("a.jpg")], []).lista).toHaveLength(1);
  });

  it("deixa de fora o que passa de 15 MB e avisa, sem perder os outros", () => {
    const { lista, avisos } = juntarArquivos([], [foto("grande.jpg", 16), foto("limite.jpg", 15)]);
    expect(lista.map((f) => f.name)).toEqual(["limite.jpg"]);
    expect(avisos[0]).toMatch(/grande\.jpg.*15 MB/);
  });

  it("respeita o total de 45 MB por envio", () => {
    const { lista, avisos } = juntarArquivos([foto("1", 15), foto("2", 15)], [foto("3", 15), foto("4", 1)]);
    expect(lista).toHaveLength(3);
    expect(avisos[0]).toMatch(/45 MB/);
  });
});
