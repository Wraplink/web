export function getConnectionState(
    connection: {mode?: string; connected: boolean; dnsReady: boolean; agentReady: boolean; sniReady: boolean; routeReady: boolean} | null,
    onlineSessions: number | null,
    transition: "connecting" | "disconnecting" | null,
) {
    if (transition) return transition;
    if (!connection) return "unavailable";
    if (!connection.connected) return "disconnected";
    if (connection.mode === "proxy") return onlineSessions && onlineSessions > 0 ? "active" : "provisioned";
    if (!connection.dnsReady || !connection.agentReady || !connection.sniReady || !connection.routeReady) return "degraded";
    if (onlineSessions === null) return "unavailable";
    return onlineSessions > 0 ? "active" : "provisioned";
}

export function getSessionSteps(counts: (number | null)[], height: number, peak: number, rtl: boolean) {
    const x = (index: number) => rtl ? counts.length - index : index;
    const runs: {line: string; area: string}[] = [];
    let line = "";
    let start = 0;
    for (let index = 0; index <= counts.length; index++) {
        const count = counts[index];
        if (count == null) {
            if (line) {
                runs.push({line, area: `${line} V ${height} H ${x(start)} Z`});
                line = "";
            }
            continue;
        }
        const y = height - (count / Math.max(peak, 1)) * (height - 5);
        if (!line) {
            start = index;
            line = `M ${x(index)} ${y}`;
        } else {
            line += ` V ${y}`;
        }
        line += ` H ${x(index + 1)}`;
    }
    return runs;
}
