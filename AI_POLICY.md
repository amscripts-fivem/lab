# AI Contribution Policy

lab exists so coding agents can run and test FiveM resources, and it is built
with AI assistance. Agent instructions are in [AGENTS.md](./AGENTS.md).

AI tools amplify the person using them. These rules keep review manageable.

## 1. You own what you submit

If an AI wrote part of your change, you must understand it, have tested it
against a running lab server, and be able to change it when a reviewer asks.
"The AI suggested it" is not an answer to a review question.

## 2. Disclose significant AI usage

If AI did more than autocomplete, say so in the PR. One line is enough:

```
AI Assistance: Used [tool] for [what it helped with]
```

No disclosure is needed for inline completions, for using AI to understand the
code, or for spelling fixes.

## 3. Tie the PR to real work

PRs address an existing issue or a discussed feature. We close without review:

- bulk refactors or style rewrites nobody asked for;
- issues or PRs about problems you did not observe yourself;
- changes that were not run against a real server.

## 4. Keep it small

lab stays small on purpose. Prefer a short diff that fits the existing CLI over
a new abstraction.

## Enforcement

Maintainers may close PRs or issues that break these rules. Repeated
violations fall under the [Code of Conduct](./CODE_OF_CONDUCT.md).
