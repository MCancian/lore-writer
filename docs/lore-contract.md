# lore MCP contract

Source of truth: lore `src/lore/mcp_server.py` and `docs/technical/{mcp,articles}.md`; copied 2026-09-01.

lore itself is never modified (D8). This file records only what `lore-writer`
consumes; the TypeScript mirrors live in `src/lore/types.ts`.

## Spawn

`lore serve` is **stdio only** — no port, no flags. The client spawns it lazily,
on the first citation command, never at VS Code startup (ARCHITECTURE §1 row 12).

| | |
|---|---|
| command | `lore` (on PATH; `~/.local/bin/lore` here) |
| args | `["serve"]` |
| env | `process.env` plus `ZLIB_ROOT` = setting `loreWriter.libraryRoot` when non-empty |
| cwd | first workspace folder |
| transport | `StdioClientTransport` from `@modelcontextprotocol/sdk` |

Library root resolution inside lore: `ZLIB_ROOT`, else a `config.toml` found by
walking up from cwd, else `~/.config/lore/root`.

`lore serve` needs the `mcp` extra, pinned below 2: `pip install 'lore[mcp]' 'mcp<2'`.
Without it the process exits at once with `ModuleNotFoundError`, and the client
surfaces "MCP error -32000: Connection closed".

## Result envelope

FastMCP returns the tool's Python dict as **one JSON text content block**
(`content[0].text`); newer servers also fill `structuredContent`. The client
prefers `structuredContent` and otherwise `JSON.parse`s the first text block.

lore **never sets `isError`**. Failures come back as an ordinary result whose
JSON is:

```json
{"error": "<ExceptionType>: <message>"}
```

`LoreClient.call` throws `LoreError(tool, message)` on that shape. lore's own
per-tool wall-clock cap is 150 s; the client times out at 160 s.

## Tools consumed

### `resolve_citation(text?, author?, year?, title?, doi?)`

Deterministic catalog lookup — no embedding backend, so it works when `search`
does not (ARCHITECTURE §1 row 9).

```
{ present: bool,
  citekey: string|null,
  confidence: "exact"|"high"|"medium"|"low"|"none",
  score, matched_on,
  candidate:    {citekey, title, year, creators} | null,
  alternatives: [{citekey, score, title, year, creators}] }
```

Read by `insert.ts`: `candidate`, `alternatives[].{citekey,title,year,creators}`.
Read by `coverage.ts` (Phase 4): `confidence` and top-level `citekey`, falling
back to `candidate.citekey`. `exact`/`high` with a citekey is a suggestion;
everything else is "not linked".

### `search(query, top_k=5, collection=[], tag=[], citekeys=[])`

```
{ results: [{citekey, section, score, snippet}], retrieval: {...}, confidence }
```

Needs lore's embedding backend; may fail or be slow when it is down, and returns
`error` on scope errors. Used only as the picker's fallback item, `top_k: 8`.
Read: `results[].{citekey, snippet, score}`.

### `cite(ref, style="chicago-note"|"chicago-bib")`

```
{ citation: string }   |   { error: string }
```

`chicago-note` output **starts with `@<citekey> `**. That token is lore's
footnote link and is inserted verbatim (D4). Example:

```
@1920revolutionbrigades20071920 1920 Revolution Brigades, "1920 Revolution Brigades - Hidden Facts" (2007).
```

`chicago-bib` output is `format_bib(item)` and carries **no** `@citekey` token —
only `chicago-note` does. `bibliography.ts` inserts those entries verbatim.

### Bibliography sentinels

Copied from lore `src/lore/cite.py` (`BIB_START`, `BIB_END`, `insert_bibliography`):

```
<!-- lore:bibliography:start (DO NOT EDIT INSIDE THIS BLOCK) -->
<!-- lore:bibliography:end -->
```

Both sentinels present and in order → the text between them is replaced; otherwise
a fenced region is appended after a blank line. lore emits no heading, so neither
does `src/citations/bibliographyText.ts`. `lore bib --write` sorts by citekey; the
extension sorts the formatted entries.

### `get_item(citekey)`

Item metadata dict (`title`, `creators: [{last, first, creator_type?}]`, `year`, …),
or `{}` when the citekey is unknown. Phase 4 coverage uses the empty-vs-non-empty
distinction; Phase 3 uses it only as a liveness ping.

## `@citekey` grammar

A footnote definition body is `@citekey Rest of the note.` — the `@citekey` must
be the **first token**, that is how lore turns drafts into citation-graph edges.
The extension's parser matches `@([A-Za-z0-9_:.-]+)` anchored at the start of the
body (`src/footnotes/parse.ts`). Nothing here ever parses or rewrites the
formatted citation text; formatting is lore's job (D4).
