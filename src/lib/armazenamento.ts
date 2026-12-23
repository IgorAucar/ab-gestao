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

// O identificador do formato por si só também reconhece arquivos truncados.
function estruturaCompleta(dados: Buffer, ext: string) {
  switch (ext) {
    case "pdf": {
      const fim = dados.subarray(-2048).toString("latin1");
      return dados.subarray(0, 1024).includes("%PDF-") && /startxref\s+\d+\s+%%EOF/.test(fim);
    }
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

export async function validarConteudo(conteudo: Buffer, mime: string) {
  validarArquivo(mime, conteudo.length);
  const tipo = await fileTypeFromBuffer(conteudo).catch(() => undefined);
  const heif = (m: string) => m === "image/heic" || m === "image/heif";
  const compativel = tipo?.ext === "cfb"
    ? documentoAntigo(conteudo, mime)
    : tipo && (tipo.mime === mime || (heif(mime) && heif(tipo.mime))) && estruturaCompleta(conteudo, tipo.ext);
  if (!compativel) {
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
