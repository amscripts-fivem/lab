import { open, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fromThrowable } from "neverthrow";
import { z } from "zod";

const Cursor = z.object({
  path: z.string(),
  offset: z.number().int().nonnegative(),
});
type Cursor = z.infer<typeof Cursor>;

function directories(): string[] {
  const home = homedir();
  const roaming = process.env.APPDATA ?? join(home, "AppData", "Roaming");
  const local = process.env.LOCALAPPDATA ?? join(home, "AppData", "Local");
  return [
    join(roaming, "FiveM for GTAV Enhanced", "logs"),
    join(local, "FiveM", "FiveM.app", "logs"),
    join(roaming, "CitizenFX", "logs"),
  ];
}

async function discoverClientLog(): Promise<string> {
  const configured = process.env.FIVEM_DEVTOOLS_CLIENT_LOG;
  if (configured) return configured;
  const listings = await Promise.allSettled(
    directories().map((directory) => readdir(directory)),
  );
  const candidates = listings.flatMap((listing, index) =>
    listing.status === "fulfilled"
      ? listing.value
          .filter(
            (name) =>
              /^fivem-for-gtav-enhanced\.log(?:-|$)/iu.test(name) ||
              /^CitizenFX.*\.log$/iu.test(name),
          )
          .map((name) => join(directories()[index]!, name))
      : [],
  );
  const checked = await Promise.allSettled(
    candidates.map(async (path) => ({
      path,
      modifiedAt: (await stat(path)).mtimeMs,
    })),
  );
  const selected = checked
    .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
    .sort((left, right) => right.modifiedAt - left.modifiedAt)[0];
  if (!selected)
    throw new Error(
      "FiveM client log not found; set FIVEM_DEVTOOLS_CLIENT_LOG",
    );
  return selected.path;
}

function parseCursor(value: string | undefined): Cursor | undefined {
  if (!value) return undefined;
  const decoded = fromThrowable(
    () =>
      Cursor.parse(
        JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
      ),
    () => new Error("Invalid client log cursor"),
  )();
  if (decoded.isErr()) throw decoded.error;
  return decoded.value;
}

export async function readMyClientLogs(
  cursorValue?: string,
  limit = 100,
): Promise<object> {
  const path = await discoverClientLog();
  const details = await stat(path);
  const previous = parseCursor(cursorValue);
  const reset = Boolean(
    previous && (previous.path !== path || previous.offset > details.size),
  );
  const offset =
    previous && !reset ? previous.offset : Math.max(0, details.size - 131_072);
  const length = Math.min(details.size - offset, 262_144);
  const start = details.size - offset > length ? details.size - length : offset;
  const buffer = Buffer.alloc(Math.max(0, length));
  if (length > 0) {
    const file = await open(path, "r");
    await file.read(buffer, 0, length, start).finally(() => file.close());
  }
  const allLines = buffer.toString("utf8").split(/\r?\n/u).filter(Boolean);
  return {
    source: path,
    file: basename(path),
    fileModifiedAt: details.mtimeMs,
    lines: allLines.slice(-limit),
    nextCursor: Buffer.from(
      JSON.stringify({ path, offset: details.size }),
    ).toString("base64url"),
    reset,
    dropped: start > offset || allLines.length > limit,
  };
}
