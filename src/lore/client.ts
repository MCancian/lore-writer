/**
 * MCP client for `lore serve` (stdio only, ARCHITECTURE §1 row 2, §5.2).
 * No `vscode` import: the SDK sits behind the `LoreConnection` seam so tests
 * can inject a fake instead of spawning `lore`.
 */

export interface RawToolResult {
    content?: { type: string; text?: string }[];
    structuredContent?: unknown;
    isError?: boolean;
}

/** One live connection to a `lore serve` process. */
export interface LoreConnection {
    callTool(tool: string, args: Record<string, unknown>): Promise<RawToolResult>;
    close(): Promise<void>;
    /** Invoked when the transport dies, so the client can reconnect. */
    onClose(cb: () => void): void;
}

export type LoreState =
    | { kind: 'idle' }
    | { kind: 'connecting' }
    | { kind: 'connected' }
    | { kind: 'error'; message: string };

export class LoreError extends Error {
    constructor(public readonly tool: string, message: string) {
        super(message);
        this.name = 'LoreError';
    }
}

export interface LoreClientOptions {
    connect: () => Promise<LoreConnection>;
    /** lore's own per-tool cap is 150 s; leave headroom. */
    timeoutMs?: number;
    onState?: (state: LoreState) => void;
}

export class LoreClient {
    private connection: LoreConnection | undefined;
    private connecting: Promise<LoreConnection> | undefined;
    private _state: LoreState = { kind: 'idle' };

    constructor(private readonly options: LoreClientOptions) { }

    get state(): LoreState { return this._state; }

    private setState(state: LoreState) {
        this._state = state;
        this.options.onState?.(state);
    }

    /** Drop the current connection so the next call reconnects. */
    private forget(connection: LoreConnection) {
        if (this.connection === connection) {
            this.connection = undefined;
            this.connecting = undefined;
            if (this._state.kind === 'connected') this.setState({ kind: 'idle' });
        }
    }

    private ensure(): Promise<LoreConnection> {
        if (this.connection) return Promise.resolve(this.connection);
        if (this.connecting) return this.connecting;
        this.setState({ kind: 'connecting' });
        this.connecting = this.options.connect().then(
            connection => {
                this.connection = connection;
                this.connecting = undefined;
                connection.onClose(() => this.forget(connection));
                this.setState({ kind: 'connected' });
                return connection;
            },
            error => {
                this.connecting = undefined;
                const message = error instanceof Error ? error.message : String(error);
                this.setState({ kind: 'error', message });
                throw error;
            },
        );
        return this.connecting;
    }

    async call<T>(tool: string, args: Record<string, unknown> = {}): Promise<T> {
        const connection = await this.ensure();
        const timeoutMs = this.options.timeoutMs ?? 160_000;

        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () => reject(new LoreError(tool, `lore ${tool} timed out after ${Math.round(timeoutMs / 1000)}s.`)),
                timeoutMs,
            );
        });

        let raw: RawToolResult;
        try {
            raw = await Promise.race([connection.callTool(tool, args), timeout]);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.setState({ kind: 'error', message });
            throw error;
        } finally {
            if (timer) clearTimeout(timer);
        }
        return unwrap<T>(tool, raw);
    }

    async dispose(): Promise<void> {
        const connection = this.connection;
        this.connection = undefined;
        this.connecting = undefined;
        this.setState({ kind: 'idle' });
        if (connection) await connection.close().catch(() => { });
    }

    /** Force a fresh process on the next call. */
    async reconnect(): Promise<void> {
        await this.dispose();
    }
}

/**
 * FastMCP returns the tool's dict as one JSON text block; newer servers also
 * fill `structuredContent`. lore never sets `isError` — failures arrive as a
 * normal result whose JSON is `{"error": "<Type>: <message>"}`.
 *
 * Tools that do not return a dict come back two ways at once: FastMCP wraps the
 * value in `structuredContent` as `{"result": <value>}`, while the text blocks
 * hold the elements one per block (`list_tags`, `items_by_tag`) or the bare,
 * unquoted string (`add_tag`, `remove_tag`). So: unwrap a lone `result` key, and
 * fall back to the raw text when the first text block is not JSON.
 */
export function unwrap<T>(tool: string, raw: RawToolResult): T {
    let value: unknown = raw.structuredContent;
    if (value === undefined || value === null) {
        const text = raw.content?.find(c => c.type === 'text')?.text;
        if (text === undefined) throw new LoreError(tool, `lore ${tool} returned no text content.`);
        try {
            value = JSON.parse(text);
        } catch {
            value = text; // a bare string result, e.g. `add_tag`
        }
    }
    if (isResultEnvelope(value)) value = (value as { result: unknown }).result;
    if (value && typeof value === 'object' && typeof (value as { error?: unknown }).error === 'string') {
        throw new LoreError(tool, (value as { error: string }).error);
    }
    return value as T;
}

/** FastMCP's wrapper for a non-dict return value: exactly one `result` key. */
function isResultEnvelope(value: unknown): boolean {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const keys = Object.keys(value as object);
    return keys.length === 1 && keys[0] === 'result';
}
