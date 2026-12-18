"use client";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
export default function NetworkFrame({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchInterval: 15000, gcTime: 0 },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <div className="network-center wraplink-connection mx-auto max-w-7xl min-w-0 bg-background p-3 text-foreground sm:p-5">
        {children}
      </div>
    </QueryClientProvider>
  );
}
