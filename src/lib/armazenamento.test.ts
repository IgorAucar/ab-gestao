import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { arquivos } from "./acoes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apagarArquivo, lerArquivo, salvarArquivo, TAMANHO_MAXIMO, validarArquivo } from "./armazenamento";

let pasta: string;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "ab-uploads-"));
  process.env.UPLOAD_DIR = pasta;
});

afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
});

describe("armazenamento de anexos", () => {
  it("recusa texto apresentado como foto mesmo ao salvar diretamente", async () => {
    await expect(salvarArquivo(Buffer.from("texto comum"), "image/jpeg")).rejects.toThrow(/conteúdo/i);
  });

  it("recusa 48 MB em campos diferentes antes de ler qualquer arquivo", async () => {
    const form = new FormData();
    const foto = new File([new Uint8Array(12 * 1024 * 1024)], "foto.png", { type: "image/png" });
    for (const campo of ["fotos", "fotos", "documento", "documento"]) form.append(campo, foto);
    await expect(arquivos(form, "fotos").then((lista) => lista.length)).rejects.toThrow(/45 MB/);
  });

  it("salva, lê e apaga um arquivo", async () => {
    const chave = await salvarArquivo(Buffer.from("conteudo"), "application/pdf");
    expect(chave).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.pdf$/);
    expect((await lerArquivo(chave)).toString()).toBe("conteudo");
    await apagarArquivo(chave);
    await expect(lerArquivo(chave)).rejects.toThrow();
  });

  it("recusa tipos não aceitos, arquivo vazio e acima de 15 MB", () => {
    expect(() => validarArquivo("application/x-msdownload", 10)).toThrow(/não aceito/);
    expect(() => validarArquivo("image/jpeg", 0)).toThrow(/vazio/);
    expect(() => validarArquivo("image/jpeg", TAMANHO_MAXIMO + 1)).toThrow(/15 MB/);
  });

  it("não deixa ler fora da pasta de anexos", async () => {
    await expect(lerArquivo("../../etc/passwd")).rejects.toThrow(/inválido/);
  });
});
