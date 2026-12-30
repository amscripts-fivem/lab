import { createConnection } from "node:net";

// The FiveM client serves its F8 console here using Valve's VConsole protocol.
// Protocol source: citizenfx/fivem code/components/devcon/src/DevConServer.cpp
export const CLIENT_CONSOLE_PORT = 29200;

const PROTOCOL_VERSION = 211;
const HEADER_LENGTH = 12;
const PRINT_TEXT_OFFSET = 40;

function commandPacket(command: string): Buffer {
  const text = Buffer.from(`${command}\0`, "utf8");
  const header = Buffer.alloc(HEADER_LENGTH);
  header.write("CMND", 0, "latin1");
  header.writeUInt16BE(PROTOCOL_VERSION, 4);
  header.writeUInt32BE(HEADER_LENGTH + text.length, 6);
  return Buffer.concat([header, text]);
}

export async function runClientCommand(
  command: string,
  waitMs = 1500,
): Promise<{ output: string }> {
  if (["\r", "\n", "\0"].some((char) => command.includes(char)))
    throw new Error("Send one FiveM client command at a time");
  return new Promise((resolve, reject) => {
    const socket = createConnection({
      port: CLIENT_CONSOLE_PORT,
      host: "127.0.0.1",
    });
    let pending: Buffer = Buffer.alloc(0);
    let sent = false;
    let output = "";
    const finish = (error?: Error) => {
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve({ output: output.trimEnd() });
    };
    let timer = setTimeout(
      () => finish(new Error("FiveM client console did not answer in 5s")),
      5000,
    );
    socket.once("connect", () => socket.write("PPCR"));
    socket.once("error", (cause) =>
      finish(
        sent
          ? undefined
          : new Error(
              `FiveM client console unreachable on 127.0.0.1:${CLIENT_CONSOLE_PORT}. Is FiveM running? (bun lab connect)`,
              { cause },
            ),
      ),
    );
    // `quit` closes the socket before the output window ends.
    socket.once("close", () =>
      finish(sent ? undefined : new Error("FiveM client console closed early")),
    );
    socket.on("data", (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= HEADER_LENGTH) {
        const type = pending.toString("latin1", 0, 4);
        const length = pending.readUInt32BE(6);
        if (length < HEADER_LENGTH)
          return finish(new Error("Invalid FiveM client console packet"));
        if (pending.length < length) return;
        if (type === "AINF" && !sent) {
          // The server parses one packet per read, so this can't be sent with PPCR.
          socket.write(commandPacket(command));
          sent = true;
          clearTimeout(timer);
          timer = setTimeout(finish, waitMs);
        } else if (type === "PRNT" && sent) {
          output += pending
            .toString("utf8", PRINT_TEXT_OFFSET, length)
            .replaceAll("\0", "");
        }
        pending = pending.subarray(length);
      }
    });
  });
}
