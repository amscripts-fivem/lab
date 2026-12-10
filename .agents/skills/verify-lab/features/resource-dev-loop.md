# Resource dev loop

A user mounts a resource they are developing into the server without copying it, edits it in place, reloads it with one command that prints the resulting console output, and unmounts it again.

## Sub-features

- `link-mount` junctions a folder containing `fxmanifest.lua` into `resources/[amscripts]/<name>`, saves it in `lab.links.json`, and ensures it when the server is running.
- `link-live-edit` picks up edits in the source folder on the next `ensure`, with no copy step.
- `ensure-reload` refreshes and restarts a resource and prints its console lines.
- `link-verify` adds every linked resource to `verify` and `status`.
- `link-unmount` stops the resource, removes the junction and forgets the link.
- `link-reject` refuses a folder without `fxmanifest.lua`.

## How to get to it (user POV)

- Run `bun lab link <path> [--name n]`, then `bun lab ensure <name>`, then `bun lab unlink <name>`.
- In a verify instance, use `$V lab <id> link|ensure|unlink ...`.

## Driving it with lab-verify

Preconditions:

- The baseline is met: the instance is up, doctor passes, and `links` is `{}`.
- `P=$($V fixture <id>)` holds the probe's Windows path, for example `V:/dev/.lab-verify/<id>/fixtures/lab-verify-probe`.

- **Link.** Run `$V capture <id> <run> link -- bun lab.ts link "$P"`. The output shows `Linked lab-verify-probe -> ...` and then a console line containing `[lab-verify-probe] started v1`, with `# exit: 0`.
- **Junction exists.** Run `$V capture <id> <run> junction -- cmd //c "dir runtime\\server-data\\resources\\[amscripts]"`. The listing shows `<JUNCTION>     lab-verify-probe`.
- **Health includes it.** Run `$V capture <id> <run> verify-linked -- bun lab.ts verify`. It shows `ok   lab-verify-probe started` with `# exit: 0`.
- **Live edit.** Run `sed -i "s/local marker = 'v1'/local marker = 'v2'/" "$P/server.lua"` to edit the source folder only. Then run `$V capture <id> <run> ensure -- bun lab.ts ensure lab-verify-probe`. The output contains `[lab-verify-probe] started v2`.
- **Command from the reloaded code.** Run `$V capture <id> <run> probe-cmd -- bun lab.ts cmd labprobe`. The output contains `[lab-verify-probe] pong v2`.
- **Reject a non-resource.** Run `$V capture <id> <run> link-bad -- bun lab.ts link fixtures`. The output says `has no fxmanifest.lua` and ends with `# exit: 1`.
- **Unlink.** Run `$V capture <id> <run> unlink -- bun lab.ts unlink lab-verify-probe`. The output says `Unlinked lab-verify-probe`. A follow-up `status` shows `"links": {}`, and the `[amscripts]` listing no longer shows the junction. `$P` still exists, so unlinking never deletes the source.

## Gotchas

- `link` only ensures the resource immediately when FXServer is running. Otherwise it applies on the next `up`.
- Whole category folders can't be linked. FXServer can't `ensure [category]` when the category is a junction, so link each resource individually.
- `ensure` prints the console lines from a 2.5 s window (`--wait <ms>` changes it). A slow resource may log after the window closes. Check with `logs --grep`.
- Never `rm -rf runtime/server-data`: it contains junctions into linked source folders. Use `unlink` or `$V destroy`.
- `ensure fivem-devtools-bridge` is refused on purpose. See [devtools MCP](./devtools-mcp.md).
