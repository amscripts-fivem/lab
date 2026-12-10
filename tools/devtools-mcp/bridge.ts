import { readFile } from "node:fs/promises";
import { paths, settings } from "../config.ts";

const baseUrl = `http://127.0.0.1:${settings.devtoolsPort}`;

async function readToken(): Promise<string> {
  const token = (await readFile(paths.bridgeToken, "utf8").catch(() => "")).trim();
  if (!/^[a-f0-9]{64}$/u.test(token)) {
    throw new Error(`Bridge token missing at ${paths.bridgeToken}. Is the lab server running? (bun lab up)`);
  }
  return token;
}

export async function requestBridge<T>(path: string, method = "GET", body?: object): Promise<T> {
  const send = (token: string) => fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const token = await readToken();
  let response: Response;
  try {
    response = await send(token);
    // The bridge rotates its token on every resource start.
    if (response.status === 401) response = await send(await readToken());
  } catch (cause) {
    throw new Error(`FXServer bridge unreachable at ${baseUrl}. Is the lab server running? (bun lab status)`, { cause });
  }
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error ?? `FXServer bridge returned HTTP ${response.status}`);
  return result;
}
