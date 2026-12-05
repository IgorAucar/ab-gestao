import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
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
