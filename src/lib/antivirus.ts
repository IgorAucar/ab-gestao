import { createConnection } from "node:net";
import { ErroRegra } from "./erros";

/** Envia os bytes ao ClamAV na rede interna, sem gravar o anexo no disco. */
export function verificarAnexo(dados: Buffer, host: string, port = 3310): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host, port });
    const falha = () => {
      socket.destroy();
      reject(new ErroRegra("Não foi possível verificar o arquivo com o antivírus. Tente novamente."));
    };
    let resposta = "";
    socket.setTimeout(30000, falha);
    socket.once("error", falha);
    socket.once("end", () => { if (!resposta.includes("\0")) falha(); });
    socket.on("data", (parte) => {
      resposta += parte.toString("utf8");
      if (resposta.length > 2048) return falha();
      if (!resposta.includes("\0")) return;
      socket.destroy();
      if (resposta === "stream: OK\0") resolve();
      else if (resposta.endsWith(" FOUND\0")) reject(new ErroRegra("O antivírus detectou uma ameaça. Escolha outro arquivo."));
      else falha();
    });
    socket.once("connect", () => {
      const tamanho = Buffer.alloc(4);
      tamanho.writeUInt32BE(dados.length);
      socket.write("zINSTREAM\0");
      socket.write(tamanho);
      socket.write(dados);
      socket.write(Buffer.alloc(4));
    });
  });
}
