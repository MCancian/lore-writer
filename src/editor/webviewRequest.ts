import * as vscode from 'vscode';
import { OpenPanel } from './vditorEditor';

/** Every request/response message carries one of these so replies can be matched. */
export interface RequestId {
    requestId: string;
}

let requestSeq = 0;

/** requestId → resolver, per panel, per reply message type. */
const pending = new WeakMap<vscode.WebviewPanel, Map<string, Map<string, (reply: any) => void>>>();

/**
 * Post `type` to a Vditor panel and resolve with the first `replyType` message
 * carrying the same `requestId`. Rejects after `timeoutMs`.
 *
 * `Handler.on` keeps only one listener per event name, so one listener per
 * panel per reply type is registered and dispatches by `requestId` — a second
 * in-flight request never unhooks the first.
 */
export function request<T extends RequestId>(
    open: OpenPanel,
    type: string,
    payload: object,
    replyType: string,
    timeoutMs = 5000,
): Promise<T> {
    const requestId = `req-${++requestSeq}-${Date.now()}`;
    const waiting = waitersFor(open, replyType);
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => {
            waiting.delete(requestId);
            reject(new Error(`The Vditor editor did not answer "${type}" within ${timeoutMs} ms.`));
        }, timeoutMs);
        waiting.set(requestId, (reply: T) => {
            clearTimeout(timer);
            resolve(reply);
        });
        open.handler.emit(type, { ...payload, requestId });
    });
}

function waitersFor(open: OpenPanel, replyType: string): Map<string, (reply: any) => void> {
    let byType = pending.get(open.panel);
    if (!byType) {
        byType = new Map();
        pending.set(open.panel, byType);
    }
    let waiting = byType.get(replyType);
    if (!waiting) {
        waiting = new Map();
        byType.set(replyType, waiting);
        const waiters = waiting;
        open.handler.on(replyType, (reply: RequestId | undefined) => {
            if (!reply?.requestId) return;
            const done = waiters.get(reply.requestId);
            if (!done) return;
            waiters.delete(reply.requestId);
            done(reply);
        });
    }
    return waiting;
}
