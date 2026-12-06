import {test} from "node:test";
import assert from "node:assert/strict";
import {readSessionStream} from "../src/lib/api/session-stream.ts";

const encoder = new TextEncoder();
const frame = (onlineSessions, lastAdminDisconnectAt = null) =>
    "data: " + JSON.stringify({onlineSessions, lastAdminDisconnectAt}) + "\n\n";
const stream = (...chunks) => new ReadableStream({
    start(controller) {
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
        controller.close();
    }
});

test("split frames and multiple snapshots preserve order", async () => {
    const first = frame(2);
    const second = frame(1, "2026-12-06T08:00:00Z");
    const received = [];
    await readSessionStream(stream(first.slice(0, 9), first.slice(9) + second), new AbortController().signal, s => received.push(s));
    assert.deepEqual(received, [
        {onlineSessions: 2, lastAdminDisconnectAt: null},
        {onlineSessions: 1, lastAdminDisconnectAt: "2026-12-06T08:00:00Z"}
    ]);
});

test("invalid session count is rejected", async () => {
    await assert.rejects(readSessionStream(stream(frame(-1)), new AbortController().signal, () => assert.fail()), /Invalid session status/);
});

test("oversized incomplete frame is rejected", async () => {
    await assert.rejects(readSessionStream(stream("x".repeat(65537)), new AbortController().signal, () => assert.fail()), /too large/);
});

test("already cancelled stream delivers no snapshots", async () => {
    const controller = new AbortController();
    controller.abort();
    await readSessionStream(stream(frame(1)), controller.signal, () => assert.fail());
});
