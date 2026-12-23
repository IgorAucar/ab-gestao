import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { arquivos, separarArquivos } from "./acoes";
import { PDFDocument } from "pdf-lib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { apagarArquivo, lerArquivo, salvarArquivo, TAMANHO_MAXIMO, validarArquivo, validarConteudo } from "./armazenamento";

let pasta: string;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(os.tmpdir(), "ab-uploads-"));
  process.env.UPLOAD_DIR = pasta;
});

afterAll(async () => {
  await rm(pasta, { recursive: true, force: true });
});

describe("armazenamento de anexos", () => {
  it("não salva documentos e imagens interrompidos depois do cabeçalho", async () => {
    await expect(salvarArquivo(Buffer.from("%PDF-1.7\n incompleto"), "application/pdf")).rejects.toThrow(/conteúdo/i);
    await expect(salvarArquivo(Buffer.from("ffd8ffe000104a4649460001", "hex"), "image/jpeg")).rejects.toThrow(/conteúdo/i);
  });
  it("recusa texto apresentado como foto mesmo ao salvar diretamente", async () => {
    await expect(salvarArquivo(Buffer.from("texto comum"), "image/jpeg")).rejects.toThrow(/conteúdo/i);
  });

  it("recusa 48 MB em campos diferentes antes de ler qualquer arquivo", async () => {
    const form = new FormData();
    const foto = new File([new Uint8Array(12 * 1024 * 1024)], "foto.png", { type: "image/png" });
    for (const campo of ["fotos", "fotos", "documento", "documento"]) form.append(campo, foto);
    const leitura = vi.spyOn(foto, "arrayBuffer");
    await expect(arquivos(form, "fotos").then((lista) => lista.length)).rejects.toThrow(/45 MB/);
    expect(leitura).not.toHaveBeenCalled();
  });

  it("recusa o conteúdo incompatível antes de executar a ação principal", async () => {
    const form = new FormData();
    form.append("boleto", new File(["texto"], "boleto.pdf", { type: "application/pdf" }));
    await expect(arquivos(form, "boleto")).rejects.toThrow(/conteúdo/i);
  });

  it("aceita PDF com sobras no começo ou no fim, mas não PDF cortado", async () => {
    const pdf = Buffer.from(await (await PDFDocument.create()).save());
    const mime = "application/pdf";
    await expect(validarConteudo(Buffer.concat([Buffer.from("\r\n"), pdf]), mime)).resolves.toBeUndefined();
    await expect(validarConteudo(Buffer.concat([pdf, Buffer.alloc(3000)]), mime)).resolves.toBeUndefined();
    await expect(validarConteudo(pdf.subarray(0, pdf.length - 40), mime)).rejects.toThrow(/conteúdo/i);
    // PDF feito para a internet tem um "startxref 0" logo no início: sozinho não prova que chegou inteiro.
    await expect(validarConteudo(Buffer.from("%PDF-1.7\nstartxref\n0\n%%EOF\nresto cortado"), mime)).rejects.toThrow(/conteúdo/i);
  });

  it("aceita planilha .xls exportada por site, só como Excel e só inteira", async () => {
    const xls = "application/vnd.ms-excel";
    const html = "\uFEFF\r\n<html><body><table><tr><td>10,00</td></tr></table></body></html>";
    const xml = '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet/></Workbook>';
    await expect(validarConteudo(Buffer.from(html), xls)).resolves.toBeUndefined();
    await expect(validarConteudo(Buffer.from(xml), xls)).resolves.toBeUndefined();
    for (const [conteudo, mime] of [
      [html, "application/pdf"], [html, "image/png"], [html, "application/msword"],
      [html.slice(0, 40), xls], ["<html><body>Sessão expirada</body></html>", xls], ["texto comum", xls],
    ]) await expect(validarConteudo(Buffer.from(conteudo), mime), conteudo + mime).rejects.toThrow(/conteúdo/i);
  });

  it("separa as fotos boas das recusadas e diz o nome da que falhou", async () => {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const form = new FormData();
    form.append("fotos", new File([png], "boa.png", { type: "image/png" }));
    form.append("fotos", new File([png], "ruim.jpg", { type: "image/jpeg" }));
    form.append("fotos", new File(["x"], "video.mp4", { type: "video/mp4" }));
    const r = await separarArquivos(form, "fotos");
    expect(r.aceitos.map((a) => a.nome)).toEqual(["boa.png"]);
    expect(r.recusados).toEqual(["ruim.jpg", "video.mp4"]);
    await expect(arquivos(form, "fotos")).rejects.toThrow(/video\.mp4/);
    form.delete("fotos");
    form.append("fotos", new File([png], "ruim.jpg", { type: "image/jpeg" }));
    await expect(arquivos(form, "fotos")).rejects.toThrow(/ruim\.jpg.*conteúdo/i);
  });

  it("salva, lê e apaga um arquivo", async () => {
    const pdf = Buffer.from(await (await PDFDocument.create()).save());
    const chave = await salvarArquivo(pdf, "application/pdf");
    expect(chave).toMatch(/^\d{4}\/\d{2}\/[0-9a-f-]{36}\.pdf$/);
    expect(await lerArquivo(chave)).toEqual(pdf);
    await expect(salvarArquivo(pdf, "image/png")).rejects.toThrow(/conteúdo/i);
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
