export type UserSessionStatus = {
    onlineSessions: number;
    lastAdminDisconnectAt: string | null;
};

export async function readSessionStream(body: ReadableStream<Uint8Array>, signal: AbortSignal, onStatus: (status: UserSessionStatus) => void): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
        while (!signal.aborted) {
            const {done, value} = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, {stream: true});
            if (buffer.length > 65536) throw new Error("Session stream frame too large");
            let boundary: number;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
                const frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                const payload = frame.split("\n").filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
                if (!payload) continue;
                const status = JSON.parse(payload) as UserSessionStatus;
                if (!Number.isSafeInteger(status.onlineSessions) || status.onlineSessions < 0 ||
                    !(status.lastAdminDisconnectAt === null || typeof status.lastAdminDisconnectAt === "string")) throw new Error("Invalid session status");
                onStatus(status);
            }
        }
    } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
    }
}
