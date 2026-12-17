import {test, expect} from "@playwright/test";

// Keep homepage checks independent of the live issuer, including when JS is off.
test.beforeEach(async ({page}) => {
    await page.route("https://trustseal.enamad.ir/**", route => route.abort());
});

for (const locale of ["fa", "en"]) {
    for (const width of [320, 360, 375, 414, 1280]) {
        test(`@mobile homepage ${locale} at ${width}px`, async ({page}) => {
            await page.setViewportSize({width, height: 736});
            const errors: string[] = [];
            page.on("pageerror", error => errors.push(error.message));
            await page.goto(locale === "fa" ? "/" : "/en");
            const home = page.locator(".wl-home");
            await expect(home).toBeVisible();
            await expect(home).toHaveAttribute("dir", locale === "fa" ? "rtl" : "ltr");
            await expect(home.locator(".wl-mode")).toHaveCount(3);
            for (const mode of ["Gaming", "Developer", "Proxy"]) {
                await expect(home.getByText(mode, {exact:true}).first()).toBeVisible();
            }
            await expect(home.locator(".wl-hero img")).toBeVisible();
            await expect(home.locator(".wl-hero img")).toHaveJSProperty("complete", true);
            await expect.poll(() => home.locator(".wl-hero img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
            expect(errors).toEqual([]);
        });
    }
}
test("@mobile homepage remains usable without JavaScript", async ({browser}) => {
    const context = await browser.newContext({javaScriptEnabled:false, viewport:{width:414,height:736}});
    try {
        const page = await context.newPage();
        await page.route("https://trustseal.enamad.ir/**", route => route.abort());
        await page.goto("http://127.0.0.1:3211/");
        await expect(page.locator(".wl-home .wl-mode")).toHaveCount(3);
        await expect(page.locator(".wl-hero a").first()).toBeVisible();
        await expect(page.locator(".wl-hero a").first()).toHaveAttribute("href", /auth\/register/);
    } finally {
        await context.close();
    }
});

test("@mobile public navigation works without JavaScript", async ({browser}) => {
    const context = await browser.newContext({javaScriptEnabled:false, viewport:{width:414,height:736}});
    try {
        const page = await context.newPage();
        await page.route("https://trustseal.enamad.ir/**", route => route.abort());
        await page.goto("http://127.0.0.1:3211/");
        const drawer = page.locator(".wl-public-header .public-drawer");
        await expect(drawer.locator("summary")).toBeVisible();
        await drawer.locator("summary").click();
        await expect(drawer).toHaveAttribute("open", "");
        await expect(drawer.locator('a[href*="/auth/login"]')).toBeVisible();
        await drawer.locator("summary").click();
        await expect(drawer).not.toHaveAttribute("open", "");
    } finally {
        await context.close();
    }
});

for (const colorScheme of ["light", "dark"] as const) {
    for (const locale of ["fa", "en"] as const) {
        test(`@mobile public homepage preserves dark theme: ${locale} ${colorScheme}`, async ({page}) => {
            await page.emulateMedia({colorScheme});
            await page.goto(locale === "fa" ? "/" : "/en");
            await expect(page.locator(".wl-home")).toHaveCSS("background-color", "rgb(7, 19, 31)");
            await expect(page.locator(".wl-mode").first()).toHaveCSS("background-color", "rgb(16, 34, 52)");
        });
    }
}
