import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import type { Session } from "./AdminOnlineUsersContent";
export function useReading<T>(
  resource: string,
  enabled = true,
  interval?: (data: T | undefined) => number,
) {
  return useQuery<T>({
    queryKey: ["admin-network", resource],
    enabled,
    refetchInterval: interval ? (q) => interval(q.state.data) : 15000,
    queryFn: async ({ signal }) =>
      (await apiClient.get<T>("/api/v1/admin/network/" + resource, { signal }))
        .data,
  });
}
export function useSessions() {
  return useReading<{ items: Session[] }>("sessions?limit=500");
}
