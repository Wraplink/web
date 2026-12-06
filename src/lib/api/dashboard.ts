import {apiClient} from "@/lib/api/client";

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
