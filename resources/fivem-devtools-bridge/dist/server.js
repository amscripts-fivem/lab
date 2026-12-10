"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../../../node_modules/.pnpm/neverthrow@8.2.0/node_modules/neverthrow/dist/index.cjs.js
var require_index_cjs = __commonJS({
  "../../../../node_modules/.pnpm/neverthrow@8.2.0/node_modules/neverthrow/dist/index.cjs.js"(exports2) {
    "use strict";
    var defaultErrorConfig = {
      withStackTrace: false
    };
    var createNeverThrowError = (message, result, config = defaultErrorConfig) => {
      const data = result.isOk() ? { type: "Ok", value: result.value } : { type: "Err", value: result.error };
      const maybeStack = config.withStackTrace ? new Error().stack : void 0;
      return {
        data,
        message,
        stack: maybeStack
      };
    };
    function __awaiter(thisArg, _arguments, P, generator) {
      function adopt(value) {
        return value instanceof P ? value : new P(function(resolve) {
          resolve(value);
        });
      }
      return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) {
          try {
            step(generator.next(value));
          } catch (e) {
            reject(e);
          }
        }
        function rejected(value) {
          try {
            step(generator["throw"](value));
          } catch (e) {
            reject(e);
          }
        }
        function step(result) {
          result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
        }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
      });
    }
    function __values(o) {
      var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
      if (m) return m.call(o);
      if (o && typeof o.length === "number") return {
        next: function() {
          if (o && i >= o.length) o = void 0;
          return { value: o && o[i++], done: !o };
        }
      };
      throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
    }
    function __await(v) {
      return this instanceof __await ? (this.v = v, this) : new __await(v);
    }
    function __asyncGenerator(thisArg, _arguments, generator) {
      if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
      var g = generator.apply(thisArg, _arguments || []), i, q = [];
      return i = Object.create((typeof AsyncIterator === "function" ? AsyncIterator : Object).prototype), verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function() {
        return this;
      }, i;
      function awaitReturn(f) {
        return function(v) {
          return Promise.resolve(v).then(f, reject);
        };
      }
      function verb(n, f) {
        if (g[n]) {
          i[n] = function(v) {
            return new Promise(function(a, b) {
              q.push([n, v, a, b]) > 1 || resume(n, v);
            });
          };
          if (f) i[n] = f(i[n]);
        }
      }
      function resume(n, v) {
        try {
          step(g[n](v));
        } catch (e) {
          settle(q[0][3], e);
        }
      }
      function step(r) {
        r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r);
      }
      function fulfill(value) {
        resume("next", value);
      }
      function reject(value) {
        resume("throw", value);
      }
      function settle(f, v) {
        if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]);
      }
    }
    function __asyncDelegator(o) {
      var i, p;
      return i = {}, verb("next"), verb("throw", function(e) {
        throw e;
      }), verb("return"), i[Symbol.iterator] = function() {
        return this;
      }, i;
      function verb(n, f) {
        i[n] = o[n] ? function(v) {
          return (p = !p) ? { value: __await(o[n](v)), done: false } : f ? f(v) : v;
        } : f;
      }
    }
    function __asyncValues(o) {
      if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
      var m = o[Symbol.asyncIterator], i;
      return m ? m.call(o) : (o = typeof __values === "function" ? __values(o) : o[Symbol.iterator](), i = {}, verb("next"), verb("throw"), verb("return"), i[Symbol.asyncIterator] = function() {
        return this;
      }, i);
      function verb(n) {
        i[n] = o[n] && function(v) {
          return new Promise(function(resolve, reject) {
            v = o[n](v), settle(resolve, reject, v.done, v.value);
          });
        };
      }
      function settle(resolve, reject, d, v) {
        Promise.resolve(v).then(function(v2) {
          resolve({ value: v2, done: d });
        }, reject);
      }
    }
    var ResultAsync2 = class _ResultAsync {
      constructor(res) {
        this._promise = res;
      }
      static fromSafePromise(promise) {
        const newPromise = promise.then((value) => new Ok(value));
        return new _ResultAsync(newPromise);
      }
      static fromPromise(promise, errorFn) {
        const newPromise = promise.then((value) => new Ok(value)).catch((e) => new Err(errorFn(e)));
        return new _ResultAsync(newPromise);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      static fromThrowable(fn, errorFn) {
        return (...args) => {
          return new _ResultAsync((() => __awaiter(this, void 0, void 0, function* () {
            try {
              return new Ok(yield fn(...args));
            } catch (error) {
              return new Err(errorFn ? errorFn(error) : error);
            }
          }))());
        };
      }
      static combine(asyncResultList) {
        return combineResultAsyncList(asyncResultList);
      }
      static combineWithAllErrors(asyncResultList) {
        return combineResultAsyncListWithAllErrors(asyncResultList);
      }
      map(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isErr()) {
            return new Err(res.error);
          }
          return new Ok(yield f(res.value));
        })));
      }
      andThrough(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isErr()) {
            return new Err(res.error);
          }
          const newRes = yield f(res.value);
          if (newRes.isErr()) {
            return new Err(newRes.error);
          }
          return new Ok(res.value);
        })));
      }
      andTee(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isErr()) {
            return new Err(res.error);
          }
          try {
            yield f(res.value);
          } catch (e) {
          }
          return new Ok(res.value);
        })));
      }
      orTee(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isOk()) {
            return new Ok(res.value);
          }
          try {
            yield f(res.error);
          } catch (e) {
          }
          return new Err(res.error);
        })));
      }
      mapErr(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isOk()) {
            return new Ok(res.value);
          }
          return new Err(yield f(res.error));
        })));
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      andThen(f) {
        return new _ResultAsync(this._promise.then((res) => {
          if (res.isErr()) {
            return new Err(res.error);
          }
          const newValue = f(res.value);
          return newValue instanceof _ResultAsync ? newValue._promise : newValue;
        }));
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      orElse(f) {
        return new _ResultAsync(this._promise.then((res) => __awaiter(this, void 0, void 0, function* () {
          if (res.isErr()) {
            return f(res.error);
          }
          return new Ok(res.value);
        })));
      }
      match(ok2, _err) {
        return this._promise.then((res) => res.match(ok2, _err));
      }
      unwrapOr(t) {
        return this._promise.then((res) => res.unwrapOr(t));
      }
      /**
       * @deprecated will be removed in 9.0.0.
       *
       * You can use `safeTry` without this method.
       * @example
       * ```typescript
       * safeTry(async function* () {
       *   const okValue = yield* yourResult
       * })
       * ```
       * Emulates Rust's `?` operator in `safeTry`'s body. See also `safeTry`.
       */
      safeUnwrap() {
        return __asyncGenerator(this, arguments, function* safeUnwrap_1() {
          return yield __await(yield __await(yield* __asyncDelegator(__asyncValues(yield __await(this._promise.then((res) => res.safeUnwrap()))))));
        });
      }
      // Makes ResultAsync implement PromiseLike<Result>
      then(successCallback, failureCallback) {
        return this._promise.then(successCallback, failureCallback);
      }
      [Symbol.asyncIterator]() {
        return __asyncGenerator(this, arguments, function* _a() {
          const result = yield __await(this._promise);
          if (result.isErr()) {
            yield yield __await(errAsync(result.error));
          }
          return yield __await(result.value);
        });
      }
    };
    function okAsync(value) {
      return new ResultAsync2(Promise.resolve(new Ok(value)));
    }
    function errAsync(err2) {
      return new ResultAsync2(Promise.resolve(new Err(err2)));
    }
    var fromPromise = ResultAsync2.fromPromise;
    var fromSafePromise = ResultAsync2.fromSafePromise;
    var fromAsyncThrowable = ResultAsync2.fromThrowable;
    var combineResultList = (resultList) => {
      let acc = ok([]);
      for (const result of resultList) {
        if (result.isErr()) {
          acc = err(result.error);
          break;
        } else {
          acc.map((list) => list.push(result.value));
        }
      }
      return acc;
    };
    var combineResultAsyncList = (asyncResultList) => ResultAsync2.fromSafePromise(Promise.all(asyncResultList)).andThen(combineResultList);
    var combineResultListWithAllErrors = (resultList) => {
      let acc = ok([]);
      for (const result of resultList) {
        if (result.isErr() && acc.isErr()) {
          acc.error.push(result.error);
        } else if (result.isErr() && acc.isOk()) {
          acc = err([result.error]);
        } else if (result.isOk() && acc.isOk()) {
          acc.value.push(result.value);
        }
      }
      return acc;
    };
    var combineResultAsyncListWithAllErrors = (asyncResultList) => ResultAsync2.fromSafePromise(Promise.all(asyncResultList)).andThen(combineResultListWithAllErrors);
    exports2.Result = void 0;
    (function(Result) {
      function fromThrowable3(fn, errorFn) {
        return (...args) => {
          try {
            const result = fn(...args);
            return ok(result);
          } catch (e) {
            return err(errorFn ? errorFn(e) : e);
          }
        };
      }
      Result.fromThrowable = fromThrowable3;
      function combine(resultList) {
        return combineResultList(resultList);
      }
      Result.combine = combine;
      function combineWithAllErrors(resultList) {
        return combineResultListWithAllErrors(resultList);
      }
      Result.combineWithAllErrors = combineWithAllErrors;
    })(exports2.Result || (exports2.Result = {}));
    function ok(value) {
      return new Ok(value);
    }
    function err(err2) {
      return new Err(err2);
    }
    function safeTry(body) {
      const n = body().next();
      if (n instanceof Promise) {
        return new ResultAsync2(n.then((r) => r.value));
      }
      return n.value;
    }
    var Ok = class {
      constructor(value) {
        this.value = value;
      }
      isOk() {
        return true;
      }
      isErr() {
        return !this.isOk();
      }
      map(f) {
        return ok(f(this.value));
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      mapErr(_f) {
        return ok(this.value);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      andThen(f) {
        return f(this.value);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      andThrough(f) {
        return f(this.value).map((_value) => this.value);
      }
      andTee(f) {
        try {
          f(this.value);
        } catch (e) {
        }
        return ok(this.value);
      }
      orTee(_f) {
        return ok(this.value);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      orElse(_f) {
        return ok(this.value);
      }
      asyncAndThen(f) {
        return f(this.value);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      asyncAndThrough(f) {
        return f(this.value).map(() => this.value);
      }
      asyncMap(f) {
        return ResultAsync2.fromSafePromise(f(this.value));
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      unwrapOr(_v) {
        return this.value;
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      match(ok2, _err) {
        return ok2(this.value);
      }
      safeUnwrap() {
        const value = this.value;
        return (function* () {
          return value;
        })();
      }
      _unsafeUnwrap(_) {
        return this.value;
      }
      _unsafeUnwrapErr(config) {
        throw createNeverThrowError("Called `_unsafeUnwrapErr` on an Ok", this, config);
      }
      // eslint-disable-next-line @typescript-eslint/no-this-alias, require-yield
      *[Symbol.iterator]() {
        return this.value;
      }
    };
    var Err = class {
      constructor(error) {
        this.error = error;
      }
      isOk() {
        return false;
      }
      isErr() {
        return !this.isOk();
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      map(_f) {
        return err(this.error);
      }
      mapErr(f) {
        return err(f(this.error));
      }
      andThrough(_f) {
        return err(this.error);
      }
      andTee(_f) {
        return err(this.error);
      }
      orTee(f) {
        try {
          f(this.error);
        } catch (e) {
        }
        return err(this.error);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      andThen(_f) {
        return err(this.error);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/explicit-module-boundary-types
      orElse(f) {
        return f(this.error);
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      asyncAndThen(_f) {
        return errAsync(this.error);
      }
      asyncAndThrough(_f) {
        return errAsync(this.error);
      }
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      asyncMap(_f) {
        return errAsync(this.error);
      }
      unwrapOr(v) {
        return v;
      }
      match(_ok, err2) {
        return err2(this.error);
      }
      safeUnwrap() {
        const error = this.error;
        return (function* () {
          yield err(error);
          throw new Error("Do not use this generator out of `safeTry`");
        })();
      }
      _unsafeUnwrap(config) {
        throw createNeverThrowError("Called `_unsafeUnwrap` on an Err", this, config);
      }
      _unsafeUnwrapErr(_) {
        return this.error;
      }
      *[Symbol.iterator]() {
        const self = this;
        yield self;
        return self;
      }
    };
    var fromThrowable2 = exports2.Result.fromThrowable;
    exports2.Err = Err;
    exports2.Ok = Ok;
    exports2.ResultAsync = ResultAsync2;
    exports2.err = err;
    exports2.errAsync = errAsync;
    exports2.fromAsyncThrowable = fromAsyncThrowable;
    exports2.fromPromise = fromPromise;
    exports2.fromSafePromise = fromSafePromise;
    exports2.fromThrowable = fromThrowable2;
    exports2.ok = ok;
    exports2.okAsync = okAsync;
    exports2.safeTry = safeTry;
  }
});

// src/server.ts
var import_node_http = __toESM(require("node:http"));
var import_node_crypto = require("node:crypto");
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var import_neverthrow = __toESM(require_index_cjs());
var HttpError = class extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
  status;
};
var resourceName = GetCurrentResourceName();
var port = Number(GetConvar("fivem_devtoolsPort", "3848"));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("fivem_devtoolsPort must be a valid port");
}
var token = (0, import_node_crypto.randomBytes)(32).toString("hex");
var tokenPath = (0, import_node_path.join)(GetResourcePath(resourceName), ".devtools-token");
(0, import_node_fs.writeFileSync)(tokenPath, token + "\n", { mode: 384 });
var bootId = (0, import_node_crypto.randomUUID)();
var clientSessions = /* @__PURE__ */ new Map();
var inventoryScenarios = /* @__PURE__ */ new Map();
var logs = [];
var sequence = 0;
function cursor() {
  return `${bootId}:${sequence}`;
}
function appendLog(channel, message) {
  const lines = message.slice(-65536).split(/\r?\n/u);
  for (const line of lines) {
    if (!line) continue;
    sequence += 1;
    logs.push({
      cursor: cursor(),
      sequence,
      timestamp: Date.now(),
      channel,
      message: line.slice(0, 16384)
    });
  }
  if (logs.length > 3e3) logs.splice(0, logs.length - 3e3);
}
function authorized(request) {
  const supplied = request.headers.authorization;
  if (!supplied?.startsWith("Bearer ")) return false;
  const actual = Buffer.from(supplied.slice(7));
  const expected = Buffer.from(token);
  return actual.length === expected.length && (0, import_node_crypto.timingSafeEqual)(actual, expected);
}
function respond(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(body));
}
function resources() {
  const items = [];
  for (let index = 0; index < GetNumResources(); index += 1) {
    const name = GetResourceByFindIndex(index);
    if (name) items.push({ name, state: GetResourceState(name) });
  }
  return items.sort((left, right) => left.name.localeCompare(right.name));
}
function onGameThread(operation) {
  return new Promise((resolve, reject) => {
    setImmediate(() => {
      const result = (0, import_neverthrow.fromThrowable)(operation, (cause) => cause instanceof Error ? cause : new Error(String(cause)))();
      result.match(resolve, reject);
    });
  });
}
async function readCommand(request) {
  let content = "";
  for await (const chunk of request) {
    content += String(chunk);
    if (content.length > 4096) throw new HttpError("Request too large", 413);
  }
  const parsed = (0, import_neverthrow.fromThrowable)(
    () => JSON.parse(content),
    () => new HttpError("Invalid JSON", 400)
  )();
  if (parsed.isErr()) throw parsed.error;
  const command = parsed.value.command;
  if (typeof command !== "string" || !command.trim() || command.length > 2048 || /[\r\n]/u.test(command)) {
    throw new HttpError("Expected a single server command", 400);
  }
  return command.trim();
}
async function readJson(request) {
  let content = "";
  for await (const chunk of request) {
    content += String(chunk);
    if (content.length > 4096) throw new HttpError("Request too large", 413);
  }
  const parsed = (0, import_neverthrow.fromThrowable)(() => JSON.parse(content), () => new HttpError("Invalid JSON", 400))();
  if (parsed.isErr()) throw parsed.error;
  if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) throw new HttpError("Expected JSON object", 400);
  return parsed.value;
}
function scenarioInventory(runId) {
  const scenario = inventoryScenarios.get(runId);
  if (!scenario) throw new HttpError("Unknown inventory scenario", 404);
  return scenario;
}
function inventorySlots(inventoryId) {
  const inventory = exports.ox_inventory.GetInventory(inventoryId);
  if (!inventory) throw new HttpError("Temporary inventory has closed", 409);
  return Object.values(inventory.items ?? {}).filter((item) => item?.name).map((item) => ({
    slot: Number(item.slot),
    name: String(item.name),
    count: Number(item.count),
    tagged: item.metadata?.fivemDevtools === true
  })).sort((a, b) => a.slot - b.slot);
}
async function handle(request, response) {
  if (!authorized(request)) {
    respond(response, 401, { error: "Unauthorized" });
    return;
  }
  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && url.pathname === "/v1/health") {
    respond(response, 200, {
      name: resourceName,
      bootId,
      server: GetConvar("sv_projectName", "FXServer"),
      cursor: cursor()
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/v1/logs") {
    const limit = Number(url.searchParams.get("limit") ?? "100");
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new HttpError("limit must be between 1 and 500", 400);
    }
    const after = url.searchParams.get("cursor");
    const match = after?.match(/^([0-9a-f-]+):(\d+)$/u);
    if (after && !match) throw new HttpError("Invalid cursor", 400);
    const reset = Boolean(match && match[1] !== bootId);
    const selected = match && !reset ? logs.filter((entry) => entry.sequence > Number(match[2])).slice(0, limit) : logs.slice(-limit);
    respond(response, 200, {
      entries: selected,
      nextCursor: selected.at(-1)?.cursor ?? cursor(),
      reset,
      dropped: Boolean(match && !reset && selected.length && selected[0].sequence > Number(match[2]) + 1)
    });
    return;
  }
  if (request.method === "GET" && url.pathname === "/v1/resources") {
    respond(response, 200, { resources: await onGameThread(resources), cursor: cursor() });
    return;
  }
  if (request.method === "GET" && url.pathname === "/v1/clients/session") {
    const nonce = url.searchParams.get("nonce");
    const player = [...clientSessions].find(([, value]) => value === nonce);
    if (!player) throw new HttpError("Local FiveM client is not connected to this deployment", 404);
    respond(response, 200, { playerId: player[0], playerName: GetPlayerName(String(player[0])), bootId });
    return;
  }
  if (request.method === "POST" && url.pathname === "/v1/scenarios/inventory/start") {
    const body = await readJson(request);
    const player = [...clientSessions].find(([, nonce]) => nonce === body.nonce);
    if (!player) throw new HttpError("Local FiveM client is not connected to this deployment", 404);
    if (GetResourceState("ox_inventory") !== "started") throw new HttpError("ox_inventory is not started", 409);
    const runId = (0, import_node_crypto.randomUUID)();
    const inventoryId = await onGameThread(() => {
      const id = exports.ox_inventory.CreateTemporaryStash({ label: `DevTools ${runId.slice(0, 8)}`, slots: 5, maxWeight: 1e4, items: [["water", 1, { fivemDevtools: true, runId }]] });
      if (!id) throw new Error("Could not create temporary inventory");
      const opened = exports.ox_inventory.forceOpenInventory(player[0], "stash", id);
      if (!opened) {
        exports.ox_inventory.RemoveInventory(id);
        throw new Error("Could not open temporary inventory for the connected player");
      }
      return id;
    });
    inventoryScenarios.set(runId, { playerId: player[0], inventoryId, expiresAt: Date.now() + 5 * 6e4 });
    setTimeout(() => {
      const scenario = inventoryScenarios.get(runId);
      if (scenario && Date.now() >= scenario.expiresAt) {
        inventoryScenarios.delete(runId);
        void onGameThread(() => exports.ox_inventory.RemoveInventory(scenario.inventoryId));
      }
    }, 5 * 6e4).unref();
    respond(response, 200, { runId, inventoryId, playerId: player[0], slots: await onGameThread(() => inventorySlots(inventoryId)) });
    return;
  }
  const scenarioRoute = url.pathname.match(/^\/v1\/scenarios\/inventory\/([0-9a-f-]+)\/(inspect|cleanup)$/u);
  if (scenarioRoute) {
    const runId = scenarioRoute[1];
    const scenario = scenarioInventory(runId);
    if (request.method === "GET" && scenarioRoute[2] === "inspect") {
      respond(response, 200, { runId, inventoryId: scenario.inventoryId, playerId: scenario.playerId, slots: await onGameThread(() => inventorySlots(scenario.inventoryId)) });
      return;
    }
    if (request.method === "POST" && scenarioRoute[2] === "cleanup") {
      inventoryScenarios.delete(runId);
      await onGameThread(() => exports.ox_inventory.RemoveInventory(scenario.inventoryId));
      respond(response, 200, { runId, cleaned: true });
      return;
    }
  }
  const action = url.pathname.match(/^\/v1\/resources\/([^/]+)\/(start|stop|restart|ensure)$/u);
  if (request.method === "POST" && action) {
    const name = decodeURIComponent(action[1]);
    const verb = action[2];
    if (name === resourceName) throw new HttpError("The bridge cannot control itself", 409);
    const known = await onGameThread(resources);
    if (!known.some((entry) => entry.name === name)) throw new HttpError("Unknown resource", 404);
    const before = cursor();
    await onGameThread(() => ExecuteCommand(`${verb} ${name}`));
    respond(response, 202, { accepted: true, name, action: verb, cursor: before });
    return;
  }
  if (request.method === "POST" && url.pathname === "/v1/resources/refresh") {
    const before = cursor();
    await onGameThread(() => ExecuteCommand("refresh"));
    respond(response, 202, { accepted: true, cursor: before });
    return;
  }
  if (request.method === "POST" && url.pathname === "/v1/commands") {
    const command = await readCommand(request);
    const before = cursor();
    await onGameThread(() => ExecuteCommand(command));
    respond(response, 202, { accepted: true, cursor: before });
    return;
  }
  throw new HttpError("Not found", 404);
}
var server = import_node_http.default.createServer((request, response) => {
  import_neverthrow.ResultAsync.fromPromise(handle(request, response), (cause) => cause instanceof Error ? cause : new Error(String(cause))).match(
    () => void 0,
    (error) => {
      console.error(`[fivem-devtools] ${error.stack ?? error.message}`);
      if (!response.headersSent) {
        respond(response, error instanceof HttpError ? error.status : 500, { error: error.message });
      } else {
        response.end();
      }
    }
  );
});
on("fivem-devtools:console", (channel, message) => {
  appendLog(String(channel), String(message));
});
onNet("fivem-devtools:registerClient", () => {
  const playerId = Number(source);
  if (!Number.isInteger(playerId) || playerId < 1) return;
  const nonce = (0, import_node_crypto.randomBytes)(32).toString("hex");
  clientSessions.set(playerId, nonce);
  emitNet("fivem-devtools:session", playerId, { nonce, bootId });
});
on("playerDropped", () => {
  const playerId = Number(source);
  if (Number.isInteger(playerId)) {
    clientSessions.delete(playerId);
    for (const [runId, scenario] of inventoryScenarios) {
      if (scenario.playerId !== playerId) continue;
      inventoryScenarios.delete(runId);
      void onGameThread(() => exports.ox_inventory.RemoveInventory(scenario.inventoryId));
    }
  }
});
on("onResourceStop", (name) => {
  if (name === resourceName) {
    for (const scenario of inventoryScenarios.values()) {
      try {
        exports.ox_inventory.RemoveInventory(scenario.inventoryId);
      } catch {
      }
    }
    inventoryScenarios.clear();
    server.close();
  }
});
setImmediate(() => {
  server.listen(port, "127.0.0.1", () => {
    console.info(`[fivem-devtools] listening on 127.0.0.1:${port}`);
  });
});
