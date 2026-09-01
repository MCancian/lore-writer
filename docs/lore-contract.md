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

Item metadata dict (`title`, `creators: [{last, first, creator_type?}]`, `year`,
`tags: string[]`, …), or `{}` when the citekey is unknown. Phase 4 coverage uses
the empty-vs-non-empty distinction; Phase 3 uses it only as a liveness ping;
Phase 7 reads `tags` to pre-check the tag QuickPick.

### Tag tools

| tool | returns |
|---|---|
| `list_tags()` | `list[str]` — every tag in the library (543 here, 2026-09-01) |
| `items_by_tag(tag)` | `list[str]` citekeys |
| `add_tag(citekey, tag)` | `str`, e.g. `Added tag 'mine' to 'k1'.` or `Tag 'mine' already exists on 'k1'.` |
| `remove_tag(citekey, tag)` | `str`, e.g. `Removed tag 'mine' from 'k1'.` |

These are lore's only **non-dict** tools, and they arrive in two shapes at once
(verified against the live server, 2026-09-01):

- `structuredContent` is FastMCP's wrapper, `{"result": <value>}` — not the value.
- `content` holds the list's elements **one text block per element**, or, for the
  two `str` tools, the bare unquoted message, which is not JSON.

`unwrap` therefore strips a lone `result` key and falls back to the raw text when
the first text block will not parse. Item tags live in lore's `item_tags` table;
article tags live in the separate `articles.tags` column, so `list_tags` and
`items_by_tag` see **items only** — a draft's frontmatter tags are invisible to
them (DECISIONS 2026-09-01).

## `@citekey` grammar

A footnote definition body is `@citekey Rest of the note.` — the `@citekey` must
be the **first token**, that is how lore turns drafts into citation-graph edges.
The extension's parser matches `@([A-Za-z0-9_:.-]+)` anchored at the start of the
body (`src/footnotes/parse.ts`). Nothing here ever parses or rewrites the
formatted citation text; formatting is lore's job (D4).

## CLI use

Everything above goes over MCP. Registering drafts (`src/articles/`) is the one
place the extension runs the `lore` **CLI** instead: `articles scan` and
`articles list` have no MCP tool, and the CLI needs only the library, not the
`mcp` extra that `lore serve` needs.

| | |
|---|---|
| command | `lore` (the same binary `stdio.ts` spawns) |
| env | `process.env` plus `ZLIB_ROOT` = the resolved library root, `NO_COLOR=1`, `TERM=dumb`, `COLUMNS=200` |
| cwd | the draft's folder (`registerDraft`), else unset |
| timeout | 180 s; stdout and stderr are teed to the **lore** Output Channel |

Library root for these calls comes from `src/lore/libraryRoot.ts`: the
`loreWriter.libraryRoot` setting, then `ZLIB_ROOT`, then the pointer file
`$XDG_CONFIG_HOME/lore/root` (default `~/.config/lore/root`, lore's
`config.py:default_root_file`). A candidate counts only if it holds a
`config.toml`.

### `lore articles scan`

Walks `[articles] roots`, upserts the catalog, prints a rich table plus a
trailing summary line. `src/articles/scanOutput.ts` reads only that line:

```
1 footnotes, 1 linked, 0 unlinked
```

With an empty roots array it exits **1** after printing
`No article roots configured in [articles].roots.` — matched by `saysNoRoots`.

### `lore articles list`

The registered articles, as a rich box table. Real output:

```
                                    Articles
┏━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━┳━━━━━━━━━━━━━━┳━━━━━━━━━┓
┃ slug           ┃ title           ┃ tags             ┃ hash         ┃ indexed ┃
┡━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━━━━━╇━━━━━━━━━━━━━━╇━━━━━━━━━┩
│ second-one     │ Second Draft    │                  │ 060532ebc39b │         │
│ test-draft-one │ Satellite       │ naval,           │ 379146df407a │         │
│                │ Classification: │ remote-sensing   │              │         │
│                │ Warships        │                  │              │         │
└────────────────┴─────────────────┴──────────────────┴──────────────┴─────────┘
```

`parseArticlesList` (`src/articles/slugs.ts`) takes the header row's column names
from the `┃` line, then reads each `│` row; a blank slug cell is a wrapped
continuation of the row above and is skipped. There is **no path column** today,
so `ArticleRow.path` stays undefined — it is filled only if lore ever prints one.
An empty catalog prints `No articles registered. Run \`lore articles scan\` first.`
and parses to `[]`. Only the slug column is consumed, for slug uniqueness.

### Article frontmatter

lore's contract (`lore/docs/technical/articles.md` § Contract): `title` required
(no title, not scanned), `slug` optional (defaults to the filename stem), `tags`
optional, a string or a list (inline `[a, b]` or block `- a` lines).
`src/articles/frontmatter.ts` writes exactly those three keys and never touches
any other; `src/articles/tagsLine.ts` merges tags into whichever of the three
`tags:` forms the file already uses, and only ever adds. lore ignores keys it
does not know, so a draft may also carry `published: <citekey>` pointing at its
published PDF.

### `[articles] roots`

`ArticlesConfig.roots: list[str]` (`lore/src/lore/config.py`). `~` is expanded by
`scan_roots`, so `~/…` entries are the documented style and what
`src/articles/rootsToml.ts` writes.
