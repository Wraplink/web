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
        test(`@mobile trust verification ${fa ? "fa" : "en"} ${colorScheme}`, async ({page}, info) => {
            await page.setViewportSize({width: fa ? 414 : 1280, height: 736});
            await page.emulateMedia({colorScheme});
            await page.route(origin + "**", route => route.abort());
            await page.goto(fa ? "/" : "/en");
            const section = page.locator("footer + section");
            await expect(section).toHaveAttribute("dir", fa ? "rtl" : "ltr");
            await expect(section.getByRole("heading")).toHaveText(fa ? "مجوزها و گواهینامه‌ها" : "Trust & Certifications");
            await expect(section).toHaveCSS("background-color", colorScheme === "dark" ? "rgb(11, 25, 41)" : "rgb(241, 245, 249)");
            const seal = section.getByRole("link");
            await expect(seal).toHaveAttribute("href", origin + query);
            await expect(seal).toHaveAttribute("referrerpolicy", "origin");
            await seal.scrollIntoViewIfNeeded();
            await expect(seal).toHaveText(fa ? "نماد اعتماد الکترونیکی" : "eNamad");
            await info.attach("section", {body: await section.screenshot(), contentType: "image/png"});
            await seal.focus();
            await page.keyboard.press("Enter");
            const dialog = page.getByRole("dialog");
            await expect(dialog).toBeVisible();
            await expect(dialog.locator("iframe")).toHaveCount(0);
            const external = dialog.getByRole("link");
            await expect(external).toHaveAttribute("href", origin + query);
            await expect(external).toHaveAttribute("target", "_blank");
            await expect(external).toHaveAttribute("referrerpolicy", "origin");
            await expect(dialog).toBeInViewport({ratio: 0.99});
            await info.attach("dialog", {body: await page.screenshot(), contentType: "image/png"});
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
            await expect(seal).toBeFocused();
            await seal.click();
            await dialog.getByRole("button", {name: fa ? "بستن" : "Close"}).click();
            await expect(dialog).toBeHidden();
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
    await expect(image).toHaveAttribute("code", code);
    await expect(image).toHaveAttribute("referrerpolicy", "origin");
    await page.close();
});
