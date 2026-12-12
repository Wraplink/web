import {createServer} from "node:http";

// WebKit route interception can occur before Cookie is populated. Verify the
// actual headers received through Next's same-origin API proxy instead.
createServer((request, response) => {
    const cookies = request.headers.cookie?.split("; ") ?? [];
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    switch (request.url) {
        case "/ready":
            return response.end("{}");
        case "/api/v1/auth/google/login":
            response.setHeader("Set-Cookie", "mock_flow=started; HttpOnly; SameSite=Lax; Path=/");
            return response.end(JSON.stringify({authorizationUrl: "https://accounts.google.com/mock"}));
        case "/api/v1/auth/google/callback":
            if (!cookies.includes("mock_flow=started")) {
                return response.writeHead(400).end('{"error":"missing flow cookie"}');
            }
            return response.writeHead(303, {
                Location: "/en/auth/login?returnUrl=%2Fconnection",
                "Set-Cookie": "mock_session=active; HttpOnly; SameSite=Lax; Path=/",
            }).end();
        case "/api/v1/auth/refresh":
            if (!cookies.includes("mock_session=active")) return response.writeHead(401).end("{}");
            return response.end(JSON.stringify({accessToken: "browser-test-token"}));
        default:
            return response.writeHead(404).end("{}");
    }
}).listen(3212, "127.0.0.1");
