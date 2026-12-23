// Onde os anexos ficam guardados. Hoje: pasta no servidor (UPLOAD_DIR).
// Para hospedagem sem disco permanente, troque só este arquivo por um
// armazenamento externo (ex.: S3/R2) mantendo as mesmas funções.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type/core";
import { TAMANHO_MAXIMO } from "@/dominio/arquivos";
import { ErroRegra } from "./erros";
import { verificarAnexo } from "./antivirus";

export { TAMANHO_MAXIMO };

const EXTENSOES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "application/pdf": ".pdf",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

const CHAVE_VALIDA = /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.[a-z]{3,5}$/;

function pastaBase(): string {
  return path.resolve(process.env.UPLOAD_DIR || "uploads");
}

function caminhoDaChave(chave: string): string {
  if (!CHAVE_VALIDA.test(chave)) throw new ErroRegra("Arquivo inválido.");
  return path.join(pastaBase(), ...chave.split("/"));
}

export function validarArquivo(mime: string, tamanho: number): void {
  if (!Object.hasOwn(EXTENSOES, mime)) {
    throw new ErroRegra("Tipo de arquivo não aceito. Envie foto (JPG, PNG, WEBP, HEIC), PDF, Word ou Excel.");
  }
  if (tamanho <= 0) throw new ErroRegra("O arquivo está vazio.");
  if (tamanho > TAMANHO_MAXIMO) throw new ErroRegra("O arquivo passa de 15 MB.");
}

// Word e Excel antigos usam o mesmo contêiner. Os nomes das entradas do
// diretório são UTF-16, em registros de 128 bytes do tipo 2 (dados).
function documentoAntigo(dados: Buffer, mime: string) {
  if (mime !== "application/msword" && mime !== "application/vnd.ms-excel") return false;
  const nomes = mime === "application/msword" ? ["WordDocument"] : ["Workbook", "Book"];
  for (let i = 512; i + 128 <= dados.length; i += 128) {
    if (dados[i + 66] !== 2) continue;
    const tamanho = dados.readUInt16LE(i + 64);
    if (tamanho >= 4 && tamanho <= 64 && nomes.includes(dados.toString("utf16le", i, i + tamanho - 2))) return true;
  }
  return false;
}

// Boletos vêm com linhas em branco antes do cabeçalho ou bytes sobrando no fim, e
// os leitores aceitam. O índice final ("startxref" com posição) prova que chegou
// inteiro; o do começo, em PDF feito para a internet, é sempre 0 e não conta.
function pdfCompleto(dados: Buffer) {
  return dados.subarray(0, 1024).includes("%PDF-") && /startxref\s+[1-9]\d*\s+%%EOF/.test(dados.toString("latin1"));
}

// Sites e bancos exportam ".xls" que por dentro é uma tabela HTML ou XML, e o
// Excel abre. O sistema só entrega Excel como download, nunca aberto na tela.
function planilhaDeSite(dados: Buffer) {
  const texto = dados.toString("utf8").replace(/^\uFEFF/, "").trimStart();
  return /^<(\?xml|!doctype|html|head|meta|style|table)[\s>]/i.test(texto) &&
    ((/<table[\s>]/i.test(texto) && /<\/table>/i.test(texto)) || (/<(\w+:)?Workbook[\s>]/.test(texto) && /<\/(\w+:)?Workbook>/.test(texto)));
}

// O identificador do formato por si só também reconhece arquivos truncados.
function estruturaCompleta(dados: Buffer, ext: string) {
  switch (ext) {
    case "jpg":
      return dados.includes(Buffer.from([0xff, 0xda])) && dados.includes(Buffer.from([0xff, 0xd9]));
    case "png":
      return dados.toString("ascii", 12, 16) === "IHDR" && dados.includes("IDAT") && dados.includes("IEND");
    case "webp":
      return dados.length >= 20 && dados.readUInt32LE(4) + 8 === dados.length;
    case "docx":
    case "xlsx":
      return dados.subarray(-65557).includes(Buffer.from([0x50, 0x4b, 5, 6]));
    case "heic":
      return dados.includes("meta") && (dados.includes("mdat") || dados.includes("idat"));
    default:
      return false;
  }
}

const verificados = new WeakMap<Buffer, string>();

async function formatoConfere(conteudo: Buffer, mime: string) {
  if (mime === "application/pdf") return pdfCompleto(conteudo);
  const tipo = await fileTypeFromBuffer(conteudo).catch(() => undefined);
  const heif = (m: string) => m === "image/heic" || m === "image/heif";
  if (tipo?.ext === "cfb") return documentoAntigo(conteudo, mime);
  if (mime === "application/vnd.ms-excel") return planilhaDeSite(conteudo);
  return !!tipo && (tipo.mime === mime || (heif(mime) && heif(tipo.mime))) && estruturaCompleta(conteudo, tipo.ext);
}

export async function validarConteudo(conteudo: Buffer, mime: string) {
  validarArquivo(mime, conteudo.length);
  if (!(await formatoConfere(conteudo, mime))) {
    throw new ErroRegra("O conteúdo do arquivo não corresponde ao formato informado.");
  }
  const host = process.env.CLAMAV_HOST;
  if (host) {
    // A leitura do formulário e a gravação recebem o mesmo arquivo.
    const resumo = createHash("sha256").update(conteudo).digest("hex");
    if (verificados.get(conteudo) !== resumo) {
      await verificarAnexo(conteudo, host);
      verificados.set(conteudo, resumo);
    }
  }
}

export async function salvarArquivo(conteudo: Buffer, mime: string): Promise<string> {
  await validarConteudo(conteudo, mime);
  const agora = new Date();
  const chave = `${agora.getFullYear()}/${String(agora.getMonth() + 1).padStart(2, "0")}/${randomUUID()}${EXTENSOES[mime]}`;
  const destino = caminhoDaChave(chave);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, conteudo, { flag: "wx" });
  return chave;
}

export async function lerArquivo(chave: string): Promise<Buffer> {
  return readFile(caminhoDaChave(chave));
}

export async function apagarArquivo(chave: string): Promise<void> {
  await unlink(caminhoDaChave(chave)).catch(() => undefined);
}
