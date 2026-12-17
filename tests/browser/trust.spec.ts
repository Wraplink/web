import {expect, test} from "@playwright/test";
import {certificates, visibleCertificates} from "../../src/components/trust/certificates";

const code = "b0lrfdaOPi08efvaT6GTIYqdWevON3KK";
const origin = "https://trustseal.enamad.ir/";
const query = `?id=9309351&Code=${code}`;

test("orders multiple certificates and omits disabled entries", () => {
    const first = certificates[0];
    const entries = [first, {...first, id: "hidden", enabled: false}, {...first, id: "second", order: 1}];
    expect(visibleCertificates(entries).map(item => item.id)).toEqual(["second", "enamad"]);
    expect(visibleCertificates([entries[1]])).toEqual([]);
    expect(entries[0]).toBe(first);
});

for (const fa of [true, false]) {
    for (const colorScheme of ["dark", "light"] as const) {
        test(`@mobile trust verification ${fa ? "fa" : "en"} ${colorScheme}`, async ({page, context}, info) => {
            await page.setViewportSize({width: fa ? 414 : 1280, height: 736});
            await page.emulateMedia({colorScheme});
            const logo = context.waitForEvent("request", request => request.url() === origin + "logo.aspx" + query);
            await context.route(origin + "**", route => route.abort());
            await page.goto(fa ? "/" : "/en");
            const section = page.locator("footer + section");
            await expect(section).toHaveAttribute("dir", fa ? "rtl" : "ltr");
            await expect(section.getByRole("heading")).toHaveText(fa ? "مجوزها و گواهینامه‌ها" : "Trust & Certifications");
            await expect(section).toHaveCSS("background-color", "rgba(0, 0, 0, 0.2)");
            const seal = section.getByRole("link");
            await expect(seal).toHaveAttribute("href", origin + query);
            await expect(seal).toHaveAttribute("referrerpolicy", "origin");
            await seal.scrollIntoViewIfNeeded();
            const fallback = seal.locator('img[src="/certificates/enamad.jpg"]');
            await expect(fallback).toBeVisible();
            await expect.poll(() => fallback.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
            await expect(seal).toHaveCSS("background-color", "rgb(255, 255, 255)");
            await info.attach("section", {body: await section.screenshot(), contentType: "image/png"});
            const request = await logo;
            expect(request.resourceType()).toBe("image");
            expect(await request.headerValue("referer")).toBe(new URL(page.url()).origin + "/");
            await expect(seal).toHaveAttribute("target", "_blank");
            await expect(seal).toHaveAttribute("rel", "noopener");
            await expect(seal).toHaveAccessibleName(fa ? "استعلام نماد اعتماد الکترونیکی" : "Verify eNamad");
            const verification = context.waitForEvent("request", req => req.url() === origin + query);
            if (fa) {
                await seal.click();
            } else {
                await seal.focus();
                await page.keyboard.press("Enter");
            }
            const navigation = await verification;
            expect(navigation.isNavigationRequest()).toBe(true);
            expect(await navigation.headerValue("referer")).toBe(new URL(page.url()).origin + "/");
            await expect(section).toBeVisible();
            await expect(page.locator('[role="dialog"], iframe[src*="trustseal.enamad.ir"]')).toHaveCount(0);
        });
    }
}

test("official dynamic seal remains a direct link without JavaScript", async ({browser, baseURL}) => {
    const page = await browser.newPage({javaScriptEnabled: false, baseURL});
    await page.route(origin + "**", route => route.abort());
    await page.goto("/");
    const link = page.locator("footer + section a");
    await expect(link).toHaveAttribute("href", origin + query);
    await expect(link).toHaveAttribute("target", "_blank");
    const image = link.locator("img");
    await expect(image).toHaveAttribute("src", origin + "logo.aspx" + query);
    await expect(image).toHaveAttribute("alt", "");
    await expect(image).toHaveCSS("cursor", "pointer");
    await expect(image).toHaveAttribute("code", code);
    await expect(image).toHaveAttribute("referrerpolicy", "origin");
    await page.close();
});
