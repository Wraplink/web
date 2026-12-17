import {test, expect} from "@playwright/test";

// Keep homepage checks independent of the live issuer, including when JS is off.
test.beforeEach(async ({page}) => {
    await page.route("https://trustseal.enamad.ir/**", route => route.abort());
});

for (const locale of ["fa", "en"] as const) {
    for (const width of [414, 1440]) {
        test(`@mobile homepage preview ${locale} ${width}`, async ({page}, testInfo) => {
            await page.setViewportSize({width, height: width === 414 ? 736 : 1000});
            await page.goto(locale === "fa" ? "/" : "/en");
            await expect(page.locator(".wl-home")).toBeVisible();
            await expect(page.locator(".wl-hero img")).toBeVisible();
            await page.evaluate(async () => { await document.fonts.ready; });
            await expect.poll(() => page.locator(".wl-hero img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
            const screenshot = await page.screenshot({fullPage:true, animations:"disabled"});
            await testInfo.attach(`homepage-${locale}-${width}`, {body:screenshot, contentType:"image/png"});
        });
    }
}
