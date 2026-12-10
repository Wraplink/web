import {apiClient} from "@/lib/api/client";

export const sessionHistoryRanges = ["24h", "7d", "30d"] as const;
export type SessionHistoryRange = typeof sessionHistoryRanges[number];
export type SessionHistoryPoint = {at: string; count: number | null; observations: number};
export type SessionHistory = {
    points: SessionHistoryPoint[];
    peak: number | null;
    average: number | null;
    bucketSeconds: number;
};

export type ActiveSession = {
    id: string;
    agentId: string;
    region?: string;
    mode?: "sni" | "route" | "proxy";
    protocol: string;
    clientIp: string;
    connectedAt: string;
    lastHeartbeat: string;
    uploadBytes: number;
    downloadBytes: number;
    status: "online";
    canDisconnect: boolean;
    pendingCommandId: string | null;
};
export type ActiveSessions = {items: ActiveSession[]; truncated: boolean};
export type DisconnectCommand = {
    commandId: string;
    status: "pending" | "succeeded" | "failed" | "expired";
};

const network = "/api/v1/me/network";

export async function getSessionHistory(range: SessionHistoryRange, signal: AbortSignal) {
    return (await apiClient.get<SessionHistory>(`${network}/session-history`, {params: {range}, signal})).data;
}

export async function getActiveSessions(signal: AbortSignal) {
    return (await apiClient.get<ActiveSessions>(`${network}/sessions`, {signal})).data;
}

export async function disconnectSession(id: string, key: string, signal: AbortSignal) {
    return (await apiClient.post<DisconnectCommand>(`${network}/sessions/${encodeURIComponent(id)}/disconnect`, null, {
        headers: {"Idempotency-Key": key}, signal,
    })).data;
}

export async function getDisconnectCommand(id: string, signal: AbortSignal) {
    return (await apiClient.get<DisconnectCommand>(`${network}/disconnect-commands/${encodeURIComponent(id)}`, {signal})).data;
}
