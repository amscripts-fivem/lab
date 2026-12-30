import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requestBridge } from "./bridge.ts";

type JsonValue = z.core.util.JSONType;
type CdpParams = { [key: string]: JsonValue };

const FrameInfo = z.object({
  id: z.string(),
  name: z.string().optional(),
  url: z.string(),
});
type Frame = z.infer<typeof FrameInfo> & { parentId?: string };
type FrameNode = {
  frame: z.infer<typeof FrameInfo>;
  childFrames?: FrameNode[];
};
const FrameNode: z.ZodType<FrameNode> = z.lazy(() =>
  z.object({ frame: FrameInfo, childFrames: z.array(FrameNode).optional() }),
);

const ExecutionContext = z.object({
  id: z.number(),
  auxData: z
    .object({
      frameId: z.string().optional(),
      isDefault: z.boolean().optional(),
    })
    .optional(),
});
type ExecutionContext = z.infer<typeof ExecutionContext>;

const ExceptionDetails = z.object({
  text: z.string().optional(),
  url: z.string().optional(),
  executionContextId: z.number().optional(),
  exception: z.object({ description: z.string().optional() }).optional(),
});

const CdpResponse = z.object({
  id: z.number(),
  result: z.json().optional(),
  error: z.object({ code: z.number(), message: z.string() }).optional(),
});

// Only the events the log buffer and context tracking use; others are ignored.
const CdpEvent = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("Runtime.executionContextCreated"),
    params: z.object({ context: ExecutionContext }),
  }),
  z.object({
    method: z.literal("Runtime.executionContextDestroyed"),
    params: z.object({ executionContextId: z.number() }),
  }),
  z.object({ method: z.literal("Runtime.executionContextsCleared") }),
  z.object({
    method: z.literal("Runtime.consoleAPICalled"),
    params: z.object({
      type: z.string(),
      executionContextId: z.number(),
      args: z.array(
        z.object({
          type: z.string(),
          value: z.json().optional(),
          description: z.string().optional(),
        }),
      ),
    }),
  }),
  z.object({
    method: z.literal("Runtime.exceptionThrown"),
    params: z.object({ exceptionDetails: ExceptionDetails }),
  }),
  z.object({
    method: z.literal("Log.entryAdded"),
    params: z.object({
      entry: z.object({
        level: z.string(),
        text: z.string(),
        url: z.string().optional(),
      }),
    }),
  }),
  z.object({
    method: z.literal("Network.requestWillBeSent"),
    params: z.object({
      requestId: z.string(),
      frameId: z.string().optional(),
      request: z.object({ url: z.string() }),
    }),
  }),
  z.object({
    method: z.literal("Network.loadingFailed"),
    params: z.object({
      requestId: z.string(),
      errorText: z.string(),
      canceled: z.boolean().optional(),
    }),
  }),
  z.object({
    method: z.literal("Network.loadingFinished"),
    params: z.object({ requestId: z.string() }),
  }),
]);

const FrameTree = z.object({ frameTree: FrameNode });
const Screenshot = z.object({ data: z.string().max(16_000_000) });

const DebuggerTargets = z.array(
  z.object({ url: z.string(), webSocketDebuggerUrl: z.string().optional() }),
);

const EvaluateResult = z.object({
  result: z.object({ value: z.json().optional() }).optional(),
  exceptionDetails: ExceptionDetails.optional(),
});

type LogEntry = {
  cursor: string;
  timestamp: number;
  resource?: string;
  kind: string;
  message: string;
  url?: string;
};

const endpoint = "http://127.0.0.1:13172";

class NuiConnection {
  private socket?: WebSocket;
  private connecting?: Promise<void>;
  private pending = new Map<
    number,
    {
      resolve: (value: JsonValue) => void;
      reject: (error: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private contexts = new Map<number, ExecutionContext>();
  private requests = new Map<string, { url: string; frameId?: string }>();
  private logs: LogEntry[] = [];
  private generation = randomUUID();
  private sequence = 0;
  private nextId = 0;

  private append(
    kind: string,
    message: string,
    frameId?: string,
    url?: string,
  ): void {
    const resource = frameId ? this.framesById.get(frameId)?.name : undefined;
    const cursor = `${this.generation}:${++this.sequence}`;
    this.logs.push({
      cursor,
      timestamp: Date.now(),
      resource,
      kind,
      message: message.slice(0, 4000),
      url,
    });
    if (this.logs.length > 1000) this.logs.splice(0, this.logs.length - 1000);
  }

  private framesById = new Map<string, Frame>();

  private frameOf(contextId?: number) {
    if (contextId === undefined) return undefined;
    return this.contexts.get(contextId)?.auxData?.frameId;
  }

  private event(event: MessageEvent): void {
    let data: JsonValue;
    try {
      data = JSON.parse(String(event.data));
    } catch {
      return;
    }
    const response = CdpResponse.safeParse(data);
    if (response.success) {
      const { id, result, error } = response.data;
      const pending = this.pending.get(id);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.pending.delete(id);
      if (error) pending.reject(new Error(`${error.code}: ${error.message}`));
      else pending.resolve(result ?? {});
      return;
    }
    const parsed = CdpEvent.safeParse(data);
    if (!parsed.success) return;
    const message = parsed.data;
    switch (message.method) {
      case "Runtime.executionContextCreated":
        this.contexts.set(message.params.context.id, message.params.context);
        break;
      case "Runtime.executionContextDestroyed":
        this.contexts.delete(message.params.executionContextId);
        break;
      case "Runtime.executionContextsCleared":
        this.contexts.clear();
        break;
      case "Runtime.consoleAPICalled": {
        const { type, args, executionContextId } = message.params;
        const value = args
          .map((arg) =>
            arg.value === undefined
              ? (arg.description ?? arg.type)
              : String(arg.value),
          )
          .join(" ");
        this.append(`console.${type}`, value, this.frameOf(executionContextId));
        break;
      }
      case "Runtime.exceptionThrown": {
        const details = message.params.exceptionDetails;
        this.append(
          "exception",
          details.exception?.description ??
            details.text ??
            "JavaScript exception",
          this.frameOf(details.executionContextId),
          details.url,
        );
        break;
      }
      case "Log.entryAdded": {
        const { entry } = message.params;
        if (entry.level === "error")
          this.append("browser.error", entry.text, undefined, entry.url);
        break;
      }
      case "Network.requestWillBeSent":
        this.requests.set(message.params.requestId, {
          url: message.params.request.url,
          frameId: message.params.frameId,
        });
        break;
      case "Network.loadingFailed": {
        const { requestId, canceled, errorText } = message.params;
        const request = this.requests.get(requestId);
        if (!canceled)
          this.append(
            "network.failure",
            errorText,
            request?.frameId,
            request?.url,
          );
        this.requests.delete(requestId);
        break;
      }
      case "Network.loadingFinished":
        this.requests.delete(message.params.requestId);
        break;
    }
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
    this.connecting ??= this.open();
    return this.connecting;
  }

  private async open(): Promise<void> {
    try {
      const response = await fetch(`${endpoint}/json/list`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok)
        throw new Error(`FiveM NUI discovery returned HTTP ${response.status}`);
      const targets = DebuggerTargets.parse(await response.json());
      const target = targets.find(
        (entry) =>
          entry.url.startsWith("nui://game/ui/root.html") ||
          entry.url.startsWith("https://nui-game-internal/ui/app/index.html"),
      );
      if (
        !target?.webSocketDebuggerUrl?.startsWith(
          "ws://127.0.0.1:13172/devtools/page/",
        )
      ) {
        throw new Error("FiveM root NUI target is unavailable");
      }
      const socket = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise<void>((resolve, reject) => {
        socket.addEventListener("open", () => resolve(), { once: true });
        socket.addEventListener(
          "error",
          () => reject(new Error("Could not connect to FiveM NUI debugger")),
          { once: true },
        );
      });
      this.socket = socket;
      socket.addEventListener("message", (event) => this.event(event));
      socket.addEventListener("close", () => this.disconnected(socket));
      await this.raw("Runtime.enable");
      await this.raw("Page.enable");
      await this.raw("Network.enable");
      await this.raw("Log.enable");
    } catch (error) {
      this.socket?.close();
      this.disconnected();
      throw error;
    }
  }

  close(): void {
    this.socket?.close();
  }

  private raw(method: string, params: CdpParams = {}): Promise<JsonValue> {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN)
      throw new Error("FiveM NUI debugger is disconnected");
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

  async send(method: string, params: CdpParams = {}): Promise<void> {
    await this.connect();
    await this.raw(method, params);
  }

  async call<T>(
    schema: z.ZodType<T>,
    method: string,
    params: CdpParams = {},
  ): Promise<T> {
    await this.connect();
    const parsed = schema.safeParse(await this.raw(method, params));
    if (!parsed.success)
      throw new Error(`FiveM NUI ${method} returned an unexpected result`);
    return parsed.data;
  }

  async frames(): Promise<Frame[]> {
    const { frameTree } = await this.call(FrameTree, "Page.getFrameTree");
    const frames: Frame[] = [];
    const walk = (node: FrameNode, parentId?: string) => {
      const frame = { ...node.frame, parentId };
      frames.push(frame);
      for (const child of node.childFrames ?? []) walk(child, frame.id);
    };
    walk(frameTree);
    this.framesById = new Map(frames.map((frame) => [frame.id, frame]));
    return frames;
  }

  async frame(name: string): Promise<{ frame: Frame; contextId: number }> {
    const frames = await this.frames();
    const frame = frames.find(
      (entry) => entry.name?.toLowerCase() === name.toLowerCase(),
    );
    if (!frame) throw new Error(`NUI resource '${name}' is not loaded`);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const context = [...this.contexts.values()].find(
        (entry) =>
          entry.auxData?.frameId === frame.id && entry.auxData.isDefault,
      );
      if (context) return { frame, contextId: context.id };
      await Bun.sleep(100);
    }
    throw new Error(`NUI resource '${name}' has no active JavaScript context`);
  }

  // Without a contextId this evaluates in the root NUI page.
  async evaluate<T>(
    schema: z.ZodType<T>,
    expression: string,
    contextId?: number,
  ): Promise<T> {
    const base = { expression, returnByValue: true, awaitPromise: true };
    const params = contextId === undefined ? base : { ...base, contextId };
    const evaluated = await this.call(
      EvaluateResult,
      "Runtime.evaluate",
      params,
    );
    if (evaluated.exceptionDetails)
      throw new Error(
        evaluated.exceptionDetails.exception?.description ??
          evaluated.exceptionDetails.text ??
          "NUI evaluation threw",
      );
    const parsed = schema.safeParse(evaluated.result?.value ?? null);
    if (!parsed.success)
      throw new Error("NUI evaluation returned an unexpected value");
    return parsed.data;
  }

  logsSince(cursor?: string, limit = 100, resource?: string) {
    const match = cursor?.match(/^([0-9a-f-]+):(\d+)$/u);
    if (cursor && !match) throw new Error("Invalid NUI log cursor");
    const reset = Boolean(match && match[1] !== this.generation);
    const after = match && !reset ? Number(match[2]) : 0;
    const selected = this.logs
      .filter(
        (entry) =>
          Number(entry.cursor.split(":")[1]) > after &&
          (!resource || entry.resource === resource),
      )
      .slice(0, limit);
    const dropped = Boolean(
      match &&
      !reset &&
      this.logs.length &&
      Number(this.logs[0]!.cursor.split(":")[1]) > after + 1,
    );
    return {
      entries: selected,
      nextCursor:
        selected.at(-1)?.cursor ?? `${this.generation}:${this.sequence}`,
      reset,
      dropped,
      capturingSince: this.logs[0]?.timestamp ?? Date.now(),
    };
  }
}

export const nui = new NuiConnection();

const ClientSession = z
  .object({ nonce: z.string().regex(/^[a-f0-9]{64}$/u), bootId: z.string() })
  .nullable()
  .catch(null);

export async function pairedClient(): Promise<{
  playerId: number;
  playerName: string | null;
  bootId: string;
  nonce: string;
}> {
  const { contextId } = await nui.frame("fivem-devtools-bridge");
  const session = await nui.evaluate(
    ClientSession,
    "window.fivemDevtoolsSession",
    contextId,
  );
  if (!session) {
    throw new Error(
      "FiveM client session is not ready; reconnect to the selected server",
    );
  }
  const player = await requestBridge<{
    playerId: number;
    playerName: string | null;
    bootId: string;
  }>(`/v1/clients/session?nonce=${session.nonce}`);
  if (player.bootId !== session.bootId)
    throw new Error(
      "FiveM client session belongs to an older server boot; reconnect",
    );
  return { ...player, nonce: session.nonce };
}

export async function listNui() {
  const frames = await nui.frames();
  let connectedPlayer:
    | { playerId: number; playerName: string | null }
    | undefined;
  try {
    const player = await pairedClient();
    connectedPlayer = {
      playerId: player.playerId,
      playerName: player.playerName,
    };
  } catch {}
  return {
    resources: frames
      .filter((frame) => frame.name)
      .map((frame) => ({
        name: frame.name,
        url: frame.url,
        frameId: frame.id,
      })),
    count: frames.length,
    connectedPlayer,
  };
}

const Bounds = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

// The injected script builds the full shape; callers only rely on visibility.
const Inspection = z.looseObject({
  elements: z.array(z.looseObject({ visible: z.boolean() })),
});

export async function inspectNui(resource: string, selector?: string) {
  const { frame, contextId } = await nui.frame(resource);
  const query = JSON.stringify(
    selector ?? "button,input,select,textarea,[role=button],a",
  );
  const result = await nui.evaluate(
    Inspection,
    `(() => {
    const nodes = [...document.querySelectorAll(${query})].slice(0, 100);
    return { title: document.title, readyState: document.readyState, text: document.body?.innerText.slice(0, 4000) ?? "", elements: nodes.map((element) => {
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      return { tag: element.tagName.toLowerCase(), text: (element.innerText ?? element.getAttribute("aria-label") ?? "").slice(0, 200), id: element.id, className: typeof element.className === "string" ? element.className.slice(0, 200) : "", role: element.getAttribute("role"), visible: rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden", bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } };
    }) };
  })()`,
    contextId,
  );
  return { resource: frame.name, url: frame.url, ...result };
}

export async function getNuiLogs(
  cursor?: string,
  limit = 100,
  resource?: string,
) {
  await nui.frames();
  return nui.logsSince(cursor, limit, resource);
}

export async function captureNui(): Promise<{
  data: string;
  mimeType: string;
}> {
  const { data } = await nui.call(Screenshot, "Page.captureScreenshot", {
    format: "png",
  });
  return { data, mimeType: "image/png" };
}

type Interaction = {
  resource: string;
  action: "click" | "type" | "key" | "scroll" | "drag";
  selector?: string;
  text?: string;
  key?: string;
  toSelector?: string;
};

const Target = Bounds.extend({ visible: z.boolean() }).nullable();

async function rootPoint(
  resource: string,
  selector: string,
): Promise<{ x: number; y: number }> {
  const { frame, contextId } = await nui.frame(resource);
  if (!frame.parentId) throw new Error("Expected NUI resource iframe");
  const selected = await nui.evaluate(
    Target,
    `(() => { const element = document.querySelector(${JSON.stringify(selector)}); if (!element) return null; const r = element.getBoundingClientRect(), s = getComputedStyle(element); return { x:r.x+r.width/2, y:r.y+r.height/2, width:r.width, height:r.height, visible:s.display!=="none"&&s.visibility!=="hidden" }; })()`,
    contextId,
  );
  if (
    !selected ||
    !selected.visible ||
    selected.width <= 0 ||
    selected.height <= 0
  )
    throw new Error(`NUI selector '${selector}' is missing or hidden`);
  const bounds = await nui.evaluate(
    Bounds.nullable(),
    `(() => { const frame = [...document.querySelectorAll("iframe")].find(f => f.name === ${JSON.stringify(frame.name)}); if (!frame) return null; const r=frame.getBoundingClientRect(); return {x:r.x,y:r.y,width:r.width,height:r.height}; })()`,
  );
  if (!bounds || bounds.width <= 0 || bounds.height <= 0)
    throw new Error(`NUI resource '${resource}' is hidden`);
  const x = bounds.x + selected.x,
    y = bounds.y + selected.y;
  const top = await nui.evaluate(
    z.string().nullable(),
    `document.elementFromPoint(${x},${y})?.getAttribute("name") ?? null`,
  );
  if (top !== frame.name)
    throw new Error(`NUI resource '${resource}' is not topmost at the target`);
  return { x, y };
}

export async function interactNui(input: Interaction) {
  await pairedClient();
  const { action, resource, selector } = input;
  if (action === "key") {
    if (
      !input.key ||
      !/^(Enter|Escape|Tab|Backspace|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/u.test(
        input.key,
      )
    )
      throw new Error("Unsupported NUI key");
    await nui.frame(resource);
    await nui.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: input.key,
    });
    await nui.send("Input.dispatchKeyEvent", { type: "keyUp", key: input.key });
    return { resource, action, key: input.key };
  }
  if (!selector) throw new Error("NUI selector is required");
  const point = await rootPoint(resource, selector);
  await nui.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
  if (action === "scroll") {
    await nui.send("Input.dispatchMouseEvent", {
      type: "mouseWheel",
      ...point,
      deltaX: 0,
      deltaY: Number(input.text ?? "400"),
    });
  } else if (action === "drag") {
    if (!input.toSelector) throw new Error("Drag target selector is required");
    const destination = await rootPoint(resource, input.toSelector);
    await nui.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...point,
      button: "left",
      clickCount: 1,
    });
    for (let step = 1; step <= 12; step += 1) {
      await nui.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: point.x + ((destination.x - point.x) * step) / 12,
        y: point.y + ((destination.y - point.y) * step) / 12,
        button: "left",
        buttons: 1,
      });
      await Bun.sleep(25);
    }
    await nui.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      ...destination,
      button: "left",
      clickCount: 1,
    });
  } else {
    await nui.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      ...point,
      button: "left",
      clickCount: 1,
    });
    await nui.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      ...point,
      button: "left",
      clickCount: 1,
    });
    if (action === "type") {
      if (input.text === undefined) throw new Error("Text is required");
      await nui.send("Input.dispatchKeyEvent", {
        type: "keyDown",
        key: "a",
        code: "KeyA",
        modifiers: 2,
      });
      await nui.send("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "a",
        code: "KeyA",
        modifiers: 2,
      });
      await nui.send("Input.insertText", { text: input.text.slice(0, 1000) });
    }
  }
  return { resource, action, selector, ...point };
}
