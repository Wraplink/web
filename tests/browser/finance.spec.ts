import {test,expect} from "@playwright/test";

test("@mobile tax configuration keeps amounts and rates as text",async({page})=>{
    await page.setViewportSize({width:375,height:780});
    let saved:unknown;
    await page.route("**/api/v1/**",route=>{
        const path=new URL(route.request().url()).pathname;
        if(path.endsWith("/finance/tax")&&route.request().method()==="PUT"){
            saved=route.request().postDataJSON();
            return route.fulfill({status:204});
        }
        const json=path.endsWith("/refresh")?{accessToken:"fixture"}:
            path.endsWith("/access/me")?{permissions:["tax_manage"]}:
            path.includes("/finance/")?[]:{id:"admin",full_name:"Admin"};
        return route.fulfill({json});
    });
    await page.goto("/en/admin/tax");
    const panel=page.locator("section").filter({has:page.getByRole("heading",{name:"Tax rules",level:2})}).last();
    await panel.getByLabel("name",{exact:true}).fill("Test VAT");
    await panel.getByLabel("bps",{exact:true}).fill("750");
    await panel.getByRole("button",{name:"Save",exact:true}).click();
    await expect(panel.getByRole("status")).toHaveText("Saved");
    expect(saved).toMatchObject({name:"Test VAT",bps:"750",enabled:"false"});
});
