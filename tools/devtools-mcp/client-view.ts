import { spawn } from "node:child_process";
import { resolve } from "node:path";

export async function captureClientView(): Promise<{
  data: string;
  mimeType: string;
}> {
  if (process.platform !== "win32")
    throw new Error("FiveM window capture requires Windows");
  const script = resolve(import.meta.dir, "./Capture-FiveMWindow.ps1");
  return new Promise((resolveImage, reject) => {
    const child = spawn("pwsh", ["-NoProfile", "-File", script], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "",
      errors = "";
    const timeout = setTimeout(() => child.kill(), 15_000);
    child.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      if (output.length > 24_000_000) child.kill();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      errors += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0)
        return reject(
          new Error(errors.trim() || "FiveM window capture failed"),
        );
      if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(output) || output.length > 24_000_000)
        return reject(new Error("Invalid FiveM window image"));
      resolveImage({ data: output, mimeType: "image/png" });
    });
  });
}
