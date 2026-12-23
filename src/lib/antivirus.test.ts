import { createServer } from "node:net";
import { once } from "node:events";
import { expect, it } from "vitest";
import { verificarAnexo } from "./antivirus";

it("só libera o arquivo quando o antivírus confirma a verificação", async () => {
  const respostas = ["stream: OK", "stream: Teste FOUND", "stream: ERROR"];
  const recebidos: Buffer[] = [];
  const servidor = createServer((socket) => {
    let dados = Buffer.alloc(0);
    socket.on("data", (parte) => {
      dados = Buffer.concat([dados, parte]);
      if (dados.length >= 18 + dados.readUInt32BE(10)) {
        recebidos.push(dados);
        socket.end(respostas.shift() + "\0");
      }
    });
  });
  servidor.listen(0, "127.0.0.1");
  await once(servidor, "listening");
  try {
    const endereco = servidor.address();
    if (!endereco || typeof endereco === "string") throw new Error("Porta de teste indisponível");
    const verificar = () => verificarAnexo(Buffer.from("teste"), "127.0.0.1", endereco.port);
    await expect(verificar()).resolves.toBeUndefined();
    await expect(verificar()).rejects.toThrow(/antivírus detectou/);
    await expect(verificar()).rejects.toThrow(/não foi possível/i);
    expect(recebidos[0].toString("hex")).toBe("7a494e53545245414d0000000005746573746500000000");
  } finally {
    servidor.close();
  }
});
