import {defineConfig} from "@playwright/test";

const baseURL = "http://127.0.0.1:3211";

const mockAPI = "http://127.0.0.1:3212";

export default defineConfig({
    testDir: "./tests/browser",
    use: {
        baseURL,
    },
    projects: [
        {name: "chromium", use: {browserName: "chromium", launchOptions: {executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}}},
        {name: "webkit", grep: /@mobile/, use: {browserName: "webkit"}},
    ],
    webServer: [{
        command: "node tests/browser/oauth-server.mjs",
        url: mockAPI + "/ready",
    }, {
        command: "npm run dev -- --hostname 127.0.0.1 --port 3211",
        url: baseURL,
        env: {NEXT_PUBLIC_API_BASE_URL: "", BACKEND_INTERNAL_URL: mockAPI},
        timeout: 120_000,
    }],
});
