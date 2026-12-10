import { randomUUID } from "node:crypto";
import { requestBridge } from "./bridge.ts";

type Frame = { id: string; name?: string; url: string; parentId?: string };
type FrameNode = { frame: Frame; childFrames?: FrameNode[] };
type Context = { id: number; auxData?: { frameId?: string; isDefault?: boolean } };
type CdpResult = Record<string, any>;
type LogEntry = { cursor: string; timestamp: number; resource?: string; kind: string; message: string; url?: string };

const endpoint = "http://127.0.0.1:13172";

class NuiConnection {
  private socket?: WebSocket;
  private connecting?: Promise<void>;
  private pending = new Map<number, { resolve: (value: CdpResult) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private contexts = new Map<number, Context>();
  private requests = new Map<string, { url: string; frameId?: string }>();
  private logs: LogEntry[] = [];
  private generation = randomUUID();
  private sequence = 0;
  private nextId = 0;

  private append(kind: string, message: string, frameId?: string, url?: string): void {
    const resource = frameId ? this.framesById.get(frameId)?.name : undefined;
    const cursor = `${this.generation}:${++this.sequence}`;
    this.logs.push({ cursor, timestamp: Date.now(), resource, kind, message: message.slice(0, 4000), url });
    if (this.logs.length > 1000) this.logs.splice(0, this.logs.length - 1000);
  }

  private framesById = new Map<string, Frame>();

  private event(event: MessageEvent): void {
    let message: any;
    try { message = JSON.parse(String(event.data)); } catch { return; }
    if (typeof message.id === "number") {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(message.id);
      message.error ? pending.reject(new Error(`${message.error.code}: ${message.error.message}`)) : pending.resolve(message.result ?? {});
      return;
    }
    const { method, params } = message;
    if (method === "Runtime.executionContextCreated") this.contexts.set(params.context.id, params.context);
    if (method === "Runtime.executionContextDestroyed") this.contexts.delete(params.executionContextId);
    if (method === "Runtime.executionContextsCleared") this.contexts.clear();
    if (method === "Runtime.consoleAPICalled") {
      const frameId = this.contexts.get(params.executionContextId)?.auxData?.frameId;
      const value = params.args.map((arg: any) => arg.value === undefined ? arg.description ?? arg.type : String(arg.value)).join(" ");
      this.append(`console.${params.type}`, value, frameId);
    }
    if (method === "Runtime.exceptionThrown") {
      const details = params.exceptionDetails;
      this.append("exception", details.exception?.description ?? details.text ?? "JavaScript exception", this.contexts.get(details.executionContextId)?.auxData?.frameId, details.url);
    }
    if (method === "Log.entryAdded" && params.entry.level === "error") this.append("browser.error", params.entry.text, undefined, params.entry.url);
    if (method === "Network.requestWillBeSent") this.requests.set(params.requestId, { url: params.request.url, frameId: params.frameId });
    if (method === "Network.loadingFailed") {
      const request = this.requests.get(params.requestId);
      if (!params.canceled) this.append("network.failure", params.errorText, request?.frameId, request?.url);
      this.requests.delete(params.requestId);
    }
    if (method === "Network.loadingFinished") this.requests.delete(params.requestId);
  }

  private disconnected(socket?: WebSocket): void {
    if (socket && this.socket !== socket) return;
    this.socket = undefined;
    this.connecting = undefined;
    this.contexts.clear();
    this.framesById.clear();
    this.requests.clear();
    this.generation = randomUUID();
    this.sequence = 0;
    this.logs = [];
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error("FiveM NUI debugger disconnected"));
    }
    this.pending.clear();
  }

  private async connect(): Promise<void> {
    if (this.socket?.readyState === WebSocket.OPEN) return;
    this.connecting ??= (async () => {
      const response = await fetch(`${endpoint}/json/list`, { signal: AbortSignal.timeout(3000) });
      if (!response.ok) throw new Error(`FiveM NUI discovery returned HTTP ${response.status}`);
      const targets = await response.json() as { url: string; webSocketDebuggerUrl?: string }[];
      const target = targets.find((entry) =>
        entry.url.startsWith("nui://game/ui/root.html") || entry.url.startsWith("https://nui-game-internal/ui/app/index.html"));
      if (!target?.webSocketDebuggerUrl?.startsWith("ws://127.0.0.1:13172/devtools/page/")) {
        throw new Error("FiveM root NUI target is unavailable");
      }
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("open", () => resolve(), { once: true });
        socket.addEventListener("error", () => reject(new Error("Could not connect to FiveM NUI debugger")), { once: true });
      });
      this.socket = socket;
      socket.addEventListener("message", (event) => this.event(event));
      socket.addEventListener("close", () => this.disconnected(socket));
      await this.raw("Runtime.enable");
      await this.raw("Page.enable");
      await this.raw("Network.enable");
      await this.raw("Log.enable");
    })().catch((error: unknown) => {
      this.socket?.close();
      this.disconnected();
      throw error;
    });
    return this.connecting;
  }

  private raw(method: string, params: object = {}): Promise<CdpResult> {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) throw new Error("FiveM NUI debugger is disconnected");
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`FiveM NUI ${method} timed out`));
      }, 10_000);
      this.pending.set(id, { resolve, reject, timer });
      try {
        socket.send(JSON.stringify({ id, method, params }));
      } catch (cause) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(cause instanceof Error ? cause : new Error(String(cause)));
      }
    });
  }

  async call(method: string, params: object = {}): Promise<CdpResult> {
    await this.connect();
    return this.raw(method, params);
  }

  async frames(): Promise<Frame[]> {
    const result = await this.call("Page.getFrameTree");
    const frames: Frame[] = [];
    const walk = (node: FrameNode, parentId?: string) => {
      const frame = { ...node.frame, parentId };
      frames.push(frame);
      for (const child of node.childFrames ?? []) walk(child, frame.id);
    };
    walk(result.frameTree as FrameNode);
    this.framesById = new Map(frames.map((frame) => [frame.id, frame]));
    return frames;
  }

  async frame(name: string): Promise<{ frame: Frame; contextId: number }> {
    const frames = await this.frames();
    const frame = frames.find((entry) => entry.name?.toLowerCase() === name.toLowerCase());
    if (!frame) throw new Error(`NUI resource '${name}' is not loaded`);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const context = [...this.contexts.values()].find((entry) => entry.auxData?.frameId === frame.id && entry.auxData.isDefault);
      if (context) return { frame, contextId: context.id };
      await Bun.sleep(100);
    }
    throw new Error(`NUI resource '${name}' has no active JavaScript context`);
  }

  async evaluate(contextId: number, expression: string): Promise<any> {
    const result = await this.call("Runtime.evaluate", { contextId, expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result?.value;
  }

  logsSince(cursor?: string, limit = 100, resource?: string): object {
    const match = cursor?.match(/^([0-9a-f-]+):(\d+)$/u);
    if (cursor && !match) throw new Error("Invalid NUI log cursor");
    const reset = Boolean(match && match[1] !== this.generation);
    const after = match && !reset ? Number(match[2]) : 0;
    const selected = this.logs.filter((entry) => Number(entry.cursor.split(":")[1]) > after && (!resource || entry.resource === resource)).slice(0, limit);
    const dropped = Boolean(match && !reset && this.logs.length && Number(this.logs[0]!.cursor.split(":")[1]) > after + 1);
    return { entries: selected, nextCursor: selected.at(-1)?.cursor ?? `${this.generation}:${this.sequence}`, reset, dropped, capturingSince: this.logs[0]?.timestamp ?? Date.now() };
  }
}

export const nui = new NuiConnection();

export async function pairedClient(): Promise<{ playerId: number; playerName: string | null; bootId: string; nonce: string }> {
  const { contextId } = await nui.frame("fivem-devtools-bridge");
  const session = await nui.evaluate(contextId, "window.__fivemDevtoolsSession") as { nonce?: unknown; bootId?: unknown } | undefined;
  if (!session || typeof session.nonce !== "string" || !/^[a-f0-9]{64}$/u.test(session.nonce)) {
    throw new Error("FiveM client session is not ready; reconnect to the selected server");
  }
  const player = await requestBridge<{ playerId: number; playerName: string | null; bootId: string }>(`/v1/clients/session?nonce=${session.nonce}`);
  if (player.bootId !== session.bootId) throw new Error("FiveM client session belongs to an older server boot; reconnect");
  return { ...player, nonce: session.nonce };
}

export async function listNui(): Promise<object> {
  const frames = await nui.frames();
  let connectedPlayer: { playerId: number; playerName: string | null } | undefined;
  try {
    const player = await pairedClient();
    connectedPlayer = { playerId: player.playerId, playerName: player.playerName };
  } catch {}
  return { resources: frames.filter((frame) => frame.name).map((frame) => ({ name: frame.name, url: frame.url, frameId: frame.id })), count: frames.length, connectedPlayer };
}

export async function inspectNui(resource: string, selector?: string): Promise<object> {
  const { frame, contextId } = await nui.frame(resource);
  const query = JSON.stringify(selector ?? "button,input,select,textarea,[role=button],a");
  const result = await nui.evaluate(contextId, `(() => {
    const nodes = [...document.querySelectorAll(${query})].slice(0, 100);
    return { title: document.title, readyState: document.readyState, text: document.body?.innerText.slice(0, 4000) ?? "", elements: nodes.map((element) => {
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      return { tag: element.tagName.toLowerCase(), text: (element.innerText ?? element.getAttribute("aria-label") ?? "").slice(0, 200), id: element.id, className: typeof element.className === "string" ? element.className.slice(0, 200) : "", role: element.getAttribute("role"), visible: rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden", bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
    }) };
  })()`);
  return { resource: frame.name, url: frame.url, ...result };
}

export async function getNuiLogs(cursor?: string, limit = 100, resource?: string): Promise<object> {
  await nui.frames();
  return nui.logsSince(cursor, limit, resource);
}

export async function captureNui(): Promise<{ data: string; mimeType: string }> {
  const result = await nui.call("Page.captureScreenshot", { format: "png" });
  if (typeof result.data !== "string" || result.data.length > 16_000_000) throw new Error("FiveM NUI screenshot is unavailable or too large");
  return { data: result.data, mimeType: "image/png" };
}

type Interaction = { resource: string; action: "click" | "type" | "key" | "scroll" | "drag"; selector?: string; text?: string; key?: string; toSelector?: string };

async function rootPoint(resource: string, selector: string): Promise<{ x: number; y: number }> {
  const { frame, contextId } = await nui.frame(resource);
  if (!frame.parentId) throw new Error("Expected NUI resource iframe");
  const selected = await nui.evaluate(contextId, `(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return null; const r = element.getBoundingClientRect(), s = getComputedStyle(element); return { x:r.x+r.width/2, y:r.y+r.height/2, width:r.width, height:r.height, visible:s.display!=="none"&&s.visibility!=="hidden" }; })()`);
  if (!selected || !selected.visible || selected.width <= 0 || selected.height <= 0) throw new Error(`NUI selector '${selector}' is missing or hidden`);
  const root = await nui.call("Runtime.evaluate", { expression: `(() => { const frame = [...document.querySelectorAll("iframe")].find(f => f.name === ${JSON.stringify(frame.name)}); if (!frame) return null; const r=frame.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`, returnByValue: true });
  const bounds = root.result?.value;
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) throw new Error(`NUI resource '${resource}' is hidden`);
  const x = bounds.x + selected.x, y = bounds.y + selected.y;
  const top = await nui.call("Runtime.evaluate", { expression: `document.elementFromPoint(${x},${y})?.getAttribute("name")`, returnByValue: true });
  if (top.result?.value !== frame.name) throw new Error(`NUI resource '${resource}' is not topmost at the target`);
  return { x, y };
}

export async function interactNui(input: Interaction): Promise<object> {
  await pairedClient();
  const { action, resource, selector } = input;
  if (action === "key") {
    if (!input.key || !/^(Enter|Escape|Tab|Backspace|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/u.test(input.key)) throw new Error("Unsupported NUI key");
    await nui.frame(resource);
    await nui.call("Input.dispatchKeyEvent", { type: "keyDown", key: input.key });
    await nui.call("Input.dispatchKeyEvent", { type: "keyUp", key: input.key });
    return { resource, action, key: input.key };
  }
  if (!selector) throw new Error("NUI selector is required");
  const point = await rootPoint(resource, selector);
  await nui.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
  if (action === "scroll") {
    await nui.call("Input.dispatchMouseEvent", { type: "mouseWheel", ...point, deltaX: 0, deltaY: Number(input.text ?? "400") });
  } else if (action === "drag") {
    if (!input.toSelector) throw new Error("Drag target selector is required");
    const destination = await rootPoint(resource, input.toSelector);
    await nui.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
    for (let step = 1; step <= 12; step += 1) {
      await nui.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x + (destination.x - point.x) * step / 12, y: point.y + (destination.y - point.y) * step / 12, button: "left", buttons: 1 });
      await Bun.sleep(25);
    }
    await nui.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...destination, button: "left", clickCount: 1 });
  } else {
    await nui.call("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
    await nui.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
    if (action === "type") {
      if (input.text === undefined) throw new Error("Text is required");
      await nui.call("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 2 });
      await nui.call("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 2 });
      await nui.call("Input.insertText", { text: input.text.slice(0, 1000) });
    }
  }
  return { resource, action, selector, ...point };
}
