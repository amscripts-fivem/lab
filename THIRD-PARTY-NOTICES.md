# Third-party notices

## Included in this repository

`bun lab up` bundles the bridge resource into
`resources/fivem-devtools-bridge/dist/server.js` on your machine. The bundle includes:

| Package                                                | License |
| ------------------------------------------------------ | ------- |
| [neverthrow](https://github.com/supermacro/neverthrow) | MIT     |

`tools/oxlint/anti-slop/` is the anti-slop Oxlint plugin from
[Deadlock Mod Manager](https://github.com/deadlock-mod-manager/deadlock-mod-manager)
(`tools/oxlint-plugins`). It is licensed under GPL-3.0 and combined here under
section 13 of the GPL-3.0 and the AGPL-3.0. It is a development tool and is not
part of the server resources.

`.agents/skills/maintain-verification-skill/` is adapted from
[pstack](https://github.com/cursor/plugins/tree/main/pstack) via
[t3-pstack](https://github.com/chhoumann/t3-pstack), MIT licensed (© 2026 Lauren Tan,
© 2026 Christian Bager Bach Houmann). Its license is in that directory.

The MCP server's npm dependencies (`@modelcontextprotocol/server`, `neverthrow`,
`zod`) and the lint tooling (`oxlint`, `oxfmt`, `@oxlint/plugins`) are installed
by `bun install` and are not redistributed here.

## Downloaded at install time (not redistributed)

`bun lab install` downloads the following onto your machine. Each is subject to
its own license and terms:

| Software                                       | Source                                                                           | License or terms                                             |
| ---------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| FXServer                                       | [Cfx.re](https://runtime.fivem.net/artifacts/fivem/build_server_windows/master/) | [Cfx.re Platform License Agreement](https://fivem.net/terms) |
| MariaDB Server                                 | [mariadb.org](https://mariadb.org/download/)                                     | GPL-2.0                                                      |
| Qbox txAdmin recipe and the resources it lists | [Qbox-project/txAdminRecipe](https://github.com/Qbox-project/txAdminRecipe)      | Per resource (see each repository)                           |

lab is not affiliated with or endorsed by Cfx.re, Rockstar Games, Take-Two
Interactive, the MariaDB Foundation, or the Qbox project.
