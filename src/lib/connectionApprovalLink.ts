const approvalKey = "wraplink:pending-ip-approval";
const validId = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const prefix = "#approve-ip=";

export function getConnectionApprovalId(): string {
    let id: string;
    try {
        id = window.location.hash.startsWith(prefix)
            ? window.location.hash.slice(prefix.length)
            : sessionStorage.getItem(approvalKey) ?? "";
    } catch {
        return "";
    }
    return validId.test(id) ? id : "";
}

export function preserveConnectionApproval(path: string) {
    if (!/^\/(?:en\/|fa\/)?connection\/?$/.test(path) || !window.location.hash.startsWith(prefix)) return false;

    const id = getConnectionApprovalId();
    if (!id) return false;
    try {
        sessionStorage.setItem(approvalKey, id);
        return true;
    } catch {
        return false;
    }
}

export function clearConnectionApproval() {
    try {
        sessionStorage.removeItem(approvalKey);
    } catch {
        // The URL fragment can still be cleared when storage is disabled.
    }
    if (window.location.hash.startsWith(prefix)) {
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
}
