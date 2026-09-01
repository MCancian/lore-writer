import { describe, it, expect } from 'vitest';
import { LoreClient, LoreError, LoreConnection, RawToolResult } from '../../src/lore/client';

/** Stands in for the stdio transport; the unit tests never spawn `lore`. */
class FakeLoreTransport implements LoreConnection {
    connects = 0;
    calls: { tool: string; args: Record<string, unknown> }[] = [];
    closed = false;
    private closeCb: (() => void) | undefined;

    constructor(private reply: (tool: string, args: Record<string, unknown>) => Promise<RawToolResult>) { }

    onClose(cb: () => void) { this.closeCb = cb; }
    async callTool(tool: string, args: Record<string, unknown>) {
        this.calls.push({ tool, args });
        return this.reply(tool, args);
    }
    async close() { this.closed = true; }
    /** Simulate the child process dying. */
    drop() { this.closeCb?.(); }
}

function textResult(value: unknown): RawToolResult {
    return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}

function clientFor(reply: (tool: string, args: Record<string, unknown>) => Promise<RawToolResult>) {
    const made: FakeLoreTransport[] = [];
    const client = new LoreClient({
        connect: async () => {
            const t = new FakeLoreTransport(reply);
            t.connects = 1;
            made.push(t);
            return t;
        },
        timeoutMs: 50,
    });
    return { client, made };
}

describe('LoreClient', () => {

    it('parses the first text block as JSON when structuredContent is absent', async () => {
        const { client } = clientFor(async () => textResult({ citation: '@k Author, Title.' }));
        expect(await client.call<{ citation: string }>('cite', { ref: 'k' }))
            .toEqual({ citation: '@k Author, Title.' });
    });

    it('prefers structuredContent over the text block', async () => {
        const { client } = clientFor(async () => ({
            structuredContent: { citekey: 'good' },
            content: [{ type: 'text', text: '{"citekey":"stale"}' }],
        }));
        expect(await client.call<{ citekey: string }>('resolve_citation', {})).toEqual({ citekey: 'good' });
    });

    it('throws LoreError when the result carries an error string', async () => {
        const { client } = clientFor(async () => textResult({ error: 'ValueError: unknown citekey' }));
        await expect(client.call('cite', { ref: 'nope' })).rejects.toBeInstanceOf(LoreError);
        await expect(client.call('cite', { ref: 'nope' })).rejects.toThrow('ValueError: unknown citekey');
    });

    it('connects once for concurrent calls', async () => {
        const { client, made } = clientFor(async () => textResult({}));
        await Promise.all([client.call('get_item', {}), client.call('get_item', {}), client.call('get_item', {})]);
        expect(made).toHaveLength(1);
    });

    it('reconnects after the transport closes', async () => {
        const { client, made } = clientFor(async () => textResult({}));
        await client.call('get_item', {});
        made[0].drop();
        await client.call('get_item', {});
        expect(made).toHaveLength(2);
    });

    it('times out with a clear message naming the tool', async () => {
        const { client } = clientFor(() => new Promise<RawToolResult>(() => { }));
        await expect(client.call('search', { query: 'x' })).rejects.toThrow(/search.*timed out/i);
    });

    it('dispose closes the connection and the next call reconnects', async () => {
        const { client, made } = clientFor(async () => textResult({}));
        await client.call('get_item', {});
        await client.dispose();
        expect(made[0].closed).toBe(true);
        await client.call('get_item', {});
        expect(made).toHaveLength(2);
    });

    it('reports state transitions idle -> connecting -> connected', async () => {
        const seen: string[] = [];
        const client = new LoreClient({
            connect: async () => new FakeLoreTransport(async () => textResult({})),
            onState: s => seen.push(s.kind),
        });
        expect(client.state.kind).toBe('idle');
        await client.call('get_item', {});
        expect(seen).toEqual(['connecting', 'connected']);
    });

    it('records the error state when connecting fails', async () => {
        const client = new LoreClient({ connect: async () => { throw new Error('ENOENT lore'); } });
        await expect(client.call('get_item', {})).rejects.toThrow('ENOENT lore');
        expect(client.state.kind).toBe('error');
        expect(client.state.message).toContain('ENOENT lore');
    });

    it('returns the raw text when a tool answers with a bare string', async () => {
        const { client } = clientFor(async () => ({
            content: [{ type: 'text', text: "Added tag 'mine' to 'k1'." }],
        }));
        expect(await client.call<string>('add_tag', { citekey: 'k1', tag: 'mine' }))
            .toBe("Added tag 'mine' to 'k1'.");
    });

    it('unwraps the FastMCP {result: ...} envelope for list and string tools', async () => {
        const { client } = clientFor(async () => ({
            structuredContent: { result: ['mine', 'naval'] },
            content: [{ type: 'text', text: 'mine' }, { type: 'text', text: 'naval' }],
        }));
        expect(await client.call<string[]>('list_tags')).toEqual(['mine', 'naval']);
    });

    it('leaves a dict result that happens to hold other keys alone', async () => {
        const { client } = clientFor(async () => textResult({ result: 'x', extra: 1 }));
        expect(await client.call('get_item', {})).toEqual({ result: 'x', extra: 1 });
    });

    it('still throws LoreError on an error string returned as a bare envelope', async () => {
        const { client } = clientFor(async () => ({
            structuredContent: { result: { error: 'KeyError: nope' } },
        }));
        await expect(client.call('add_tag', {})).rejects.toThrow('KeyError: nope');
    });
});
