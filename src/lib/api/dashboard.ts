import {readSessionStream, type UserSessionStatus} from "./session-stream";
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

export type {UserSessionStatus} from "./session-stream";

export async function getUserSessionStatus(signal?: AbortSignal): Promise<UserSessionStatus> {
    const response = await apiClient.get<UserSessionStatus>("/api/v1/me/network/session-status", {signal});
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
    await readSessionStream(response.body, signal, onStatus);
}
