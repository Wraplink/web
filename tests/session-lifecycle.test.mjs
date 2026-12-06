import {test} from "node:test";
import assert from "node:assert/strict";
import {createDisconnectTracker, startSessionLifecycle} from "../src/lib/api/session-lifecycle.ts";

const snapshot = (lastAdminDisconnectAt = null) => ({onlineSessions: 1, lastAdminDisconnectAt});
const old = "2026-12-06T08:00:00Z";
const newer = "2026-12-06T08:01:00Z";

test("historical, duplicate and out-of-order disconnects do not notify", () => {
    const track = createDisconnectTracker();
    assert.equal(track(snapshot(old)), false);
    assert.equal(track(snapshot(newer)), true);
    assert.equal(track(snapshot(newer)), false);
    assert.equal(track(snapshot(old)), false);
    assert.equal(track(snapshot()), false);
    assert.equal(track(snapshot(newer)), false);
});

test("normal stream completion reconnects and notifies once", async t => {
    let calls = 0, notices = 0;
    let finish;
    const done = new Promise(resolve => {finish = resolve;});
    const stop = startSessionLifecycle({
        stream: async (_signal, accept) => {
            calls++;
            accept(snapshot(calls === 1 ? old : newer));
            if (calls === 3) finish();
        },
        poll: async () => assert.fail("unexpected polling"),
        onStatus: () => {},
        onDisconnect: () => notices++,
        reconnectMs: 1,
    });
    t.after(stop);
    await done;
    stop();
    assert.equal(calls, 3);
    assert.equal(notices, 1);
});

test("failed stream falls back to polling then retries SSE", async t => {
    let streams = 0, polls = 0, notices = 0;
    let finish;
    const done = new Promise(resolve => {finish = resolve;});
    const stop = startSessionLifecycle({
        stream: async (_signal, accept) => {
            if (++streams === 1) throw Error("offline");
            accept(snapshot(newer));
            finish();
        },
        poll: async () => {polls++; return snapshot(old);},
        onStatus: () => {},
        onDisconnect: () => notices++,
        pollMs: 1, retryMs: 10,
    });
    t.after(stop);
    await done;
    stop();
    assert.ok(polls >= 1);
    assert.equal(streams, 2);
    assert.equal(notices, 1);
});

test("stopping cancels in-flight fallback and suppresses late status", async () => {
    let signal, resolvePoll, entered;
    const ready = new Promise(resolve => {entered = resolve;});
    const stop = startSessionLifecycle({
        stream: async () => {throw Error("offline");},
        poll: s => {signal = s; entered(); return new Promise(resolve => {resolvePoll = resolve;});},
        onStatus: () => assert.fail("late status"),
        onDisconnect: () => assert.fail("late notification"),
    });
    await ready;
    stop();
    assert.equal(signal.aborted, true);
    resolvePoll(snapshot());
    await new Promise(resolve => setImmediate(resolve));
});

test("stopping cancels active stream", async () => {
    let signal;
    const stop = startSessionLifecycle({
        stream: s => {signal = s; return new Promise(resolve => s.addEventListener("abort", resolve, {once:true}));},
        poll: async () => assert.fail("unexpected polling"),
        onStatus: () => assert.fail("unexpected status"),
        onDisconnect: () => assert.fail("unexpected notification"),
    });
    stop();
    assert.equal(signal.aborted, true);
    await new Promise(resolve => setImmediate(resolve));
});
