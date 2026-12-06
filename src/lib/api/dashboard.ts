import {apiClient, API_BASE_URL, getAccessToken} from "@/lib/api/client";

export type DashboardSummary = {
    wallet: {
        currency: string;
        balanceMinor: number;
    };
    access: {
        planCode: string;
        status: "active" | "quota_exhausted" | "expired" | "unavailable";
        dataLimitBytes: number;
        usedBytes: number;
        unlimitedBandwidth?: boolean;
        expiresAt?: string;
        remainingBytes: number;
        connection?: {
            dnsServers: string[];
            proxy?: {host: string; port: number; protocol: string};
        };
    } | null;
    entitlement: {
        clientIp: string;
        status: "active" | "inactive";
    } | null;
    recentPayments: {
        id: string;
        status: string;
        amountMinor: number;
        currency: string;
        createdAt: string;
    }[];
};

export async function getDashboardSummary(): Promise<DashboardSummary> {
    const response = await apiClient.get<DashboardSummary>(
        "/api/v1/me/dashboard"
    );
    return response.data;
}

export type UserSessionStatus = {
    onlineSessions: number;
    lastAdminDisconnectAt: string | null;
};

export async function getUserSessionStatus(): Promise<UserSessionStatus> {
    const response = await apiClient.get<UserSessionStatus>("/api/v1/me/network/session-status");
    return response.data;
}

export async function streamUserSessionStatus(signal: AbortSignal, onStatus: (status: UserSessionStatus) => void): Promise<void> {
    const token = getAccessToken();
    if (!token) throw new Error("Missing access token");
    const response = await fetch(API_BASE_URL + "/api/v1/me/network/session-stream", {
        headers: {Authorization: "Bearer " + token, Accept: "text/event-stream"},
        credentials: "include",
        cache: "no-store",
        signal,
    });
    if (!response.ok || !response.body || !response.headers.get("content-type")?.includes("text/event-stream")) {
        await response.body?.cancel();
        throw new Error("Session stream unavailable");
    }
    const reader = response.body.getReader();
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
