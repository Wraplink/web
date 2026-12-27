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

test("@mobile selected currency and server totals survive checkout and receipt review",async({page})=>{
    test.setTimeout(100000);
    await page.setViewportSize({width:375,height:820});
    await page.addInitScript(()=>{
        localStorage.setItem("wraplink-theme","midnight-black");
        if(!sessionStorage.getItem("test-seed")){
            localStorage.setItem("wraplink_basket",JSON.stringify([{id:"month",name:"Monthly plan",category:"plan",quantity:1,price:1}]));
            sessionStorage.setItem("test-seed","yes");
        }
    });
    let selected="",started=false;
    const plan={id:"p",code:"month",name:"Monthly plan",currency:"IRR",priceMinor:800000,durationDays:30,dataLimitBytes:1000,description:"",active:true};
    await page.route("**/api/v1/**",route=>{
        const request=route.request(),path=new URL(request.url()).pathname;
        const json=(data:unknown)=>route.fulfill({json:data});
        if(path.endsWith("/refresh"))return json({accessToken:"fixture"});
        if(path.endsWith("/plans"))return json({plans:[plan]});
        if(path.endsWith("/finance/catalog"))return json({active:true,prices:[
            {code:"month",currency:"IRR",minor:"800000",decimals:0,default:true},
            {code:"month",currency:"USD",minor:"1000",decimals:2,default:false}
        ]});
        if(path.endsWith("/finance/preference")){
            if(request.method()==="PUT"){selected=request.postDataJSON().currency;return route.fulfill({status:204})}
            return json({currency:selected});
        }
        if(path.endsWith("/finance/subtotal")){
            const {currency}=request.postDataJSON(),subtotal=currency==="USD"?"1000":"800000";
            return json({currency,subtotal,lines:{month:subtotal}});
        }
        if(path.endsWith("/checkout/finance")){
            const body=request.postDataJSON();
            expect(Object.keys(body).sort()).toEqual(["codes","currency","discount"]);
            return json({id:"finance-test",amount:"1000",tax:"100",fee:"25",discount:"0",total:"1125",currency:body.currency,expires:new Date(Date.now()+900000).toISOString()});
        }
        if(path.endsWith("/finance/finance-test/start")){
            started=request.postDataJSON().cardId==="card-one";
            return route.fulfill({status:204});
        }
        if(path.endsWith("/payment-methods"))return json({methods:{card:true,crypto:false,isp:false}});
        if(path.endsWith("/payment-cards"))return json({cards:[{id:"card-one",cardNumber:"0000000000000001",bankName:"Test bank",cardholderName:"Test account"}],selectedCardId:"card-one"});
        if(path.endsWith("/wallet"))return json({balanceMinor:1000000,currency:"IRR"});
        if(path.endsWith("/me/subscriptions"))return json({subscriptions:[{id:"order",orderNumber:101,planName:"Monthly plan",planCode:"month",priceMinor:1000,currency:"USD",durationDays:30,status:"confirmed",createdAt:new Date().toISOString()}]});
        if(path.endsWith("/order/card-receipt"))return json({status:"approved",payableMinor:1125,currency:"USD",financial:{amount:"1000",tax:"100",fee:"25",refund:"50",total:"1125",decimals:2}});
        return json({id:"viewer",full_name:"Viewer",permissions:[],claims:[]});
    });
    await page.goto("/en/market");
    const selector=page.getByRole("combobox",{name:"Payment currency"});
    await selector.selectOption("USD");
    await expect(selector).toHaveValue("USD");
    await page.goto("/en/basket");
    await expect(page.getByText("Transaction fee",{exact:true})).toBeVisible();
    await page.goto("/en/checkout");
    await expect(page.getByText("Transaction fee",{exact:true})).toBeVisible();
    await expect(page.getByText("Test bank",{exact:true})).toHaveCount(0);
    await page.getByRole("button",{name:"Confirm total and show transfer instructions"}).click();
    await expect(page.getByText("Test bank",{exact:true})).toBeVisible();
    await expect(page.getByText(/Amount to transfer:.*11\.25 USD/)).toBeVisible();
    expect(started).toBe(true);
    await page.goto("/en/orders");
    await page.getByRole("button",{name:/WL-101/}).click();
    await expect(page.getByText("Refund",{exact:true})).toBeVisible();
});

test("@mobile Persian reconciliation requires explicit decision authority",async({page})=>{
    await page.setViewportSize({width:390,height:840});
    await page.route("**/api/v1/**",route=>{
        const path=new URL(route.request().url()).pathname;
        return route.fulfill({json:path.endsWith("/refresh")?{accessToken:"fixture"}:
          path.endsWith("/access/me")?{permissions:["financial_reports_view"]}:
          path.endsWith("/finance/report")?{amounts:[{currency:"USD",sales:"125"}],consolidated:[]}:
          path.includes("/finance/")?[]:{id:"viewer",full_name:"Viewer"}});
    });
    await page.goto("/fa/admin/financial-reports",{waitUntil:"domcontentloaded"});
    const heading=page.getByRole("heading",{level:1,name:"گزارش مالی"});
    await expect(heading).toBeVisible({timeout:15000});
    await expect(heading).toHaveCSS("direction","rtl");
    await expect(page.getByRole("heading",{name:"ثبت تسویه تأییدشده"})).toBeVisible();
    await expect(page.getByRole("button",{name:"ذخیره",exact:true})).toHaveCount(0);
});

for(const [locale,theme] of [["en","midnight-black"],["fa","arctic-frost"]] as const){
 test("@mobile Config finance navigation and manual entries "+locale,async({page})=>{
    test.setTimeout(100000);
    const fa=locale==="fa";
    await page.setViewportSize({width:fa?390:1280,height:840});
    await page.addInitScript(id=>localStorage.setItem("wraplink-theme",id),theme);
    const entries:Record<string,Record<string,string>>={};
    const permissions=["currencies_view","currencies_manage","rates_manage","tax_manage","fees_manage","financial_reports_view","receipts_decide"];
    await page.route("**/api/v1/**",route=>{
        const req=route.request(),path=new URL(req.url()).pathname;
        const key=path.split("/").pop()!;
        if(req.method()==="PUT"&&path.includes("/finance/")){
            entries[key]=req.postDataJSON();
            return route.fulfill({status:204});
        }
        const json=path.endsWith("/refresh")?{accessToken:"fixture"}:
          path.endsWith("/access/me")?{permissions}:
          key==="report"?{amounts:[],consolidated:[]}:
          path.includes("/finance/")?(entries[key]?[entries[key]]:[]):{id:"admin",full_name:"Admin"};
        return route.fulfill({json});
    });
    await page.goto("/"+locale+"/admin/currencies");
    const paths=["currencies","tax","transaction-fees","financial-reports"];
    const quick=page.locator(".opsQuick a");
    await expect(quick).toHaveCount(4);
    await expect(page.locator("html")).toHaveAttribute("data-wraplink-theme",theme);
    for(const [index,path] of paths.entries()){
        await expect(quick.nth(index)).toHaveAttribute("href",new RegExp("/admin/"+path+"$"));
        // The initial route is already active. A second locale redirect can race the next click.
        if(index>0){
            await quick.nth(index).click();
        }
        await expect(page).toHaveURL(new RegExp("/admin/"+path+"/?$"),{timeout:20000});
        await expect(quick.nth(index)).toHaveAttribute("aria-current","page");
        await expect(page.locator(".opsBody h1").first()).toBeVisible();
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
    page.on("dialog",dialog=>dialog.accept());
    for(const [key,title,values] of [
        ["refunds",fa?"ثبت بازپرداخت انجام‌شده":"Record a completed refund",["101","R-100","USD","25"]],
        ["settlements",fa?"ثبت تسویه تأییدشده":"Record a verified settlement",["101","S-100","IRR","999","2","1"]]
    ] as const){
        const panel=page.locator("section").filter({has:page.getByRole("heading",{name:title,level:2})}).last();
        for(const [index,value] of values.entries())await panel.locator("input").nth(index).fill(value);
        await panel.getByRole("button",{name:fa?"ذخیره":"Save",exact:true}).click();
        await expect(panel.getByRole("status")).toHaveText(fa?"ذخیره شد":"Saved");
        expect(Object.values(entries[key])).toEqual(values);
    }
 });
}

test("@mobile guest pricing remembers the selected currency without an account",async({page})=>{
    test.setTimeout(80000);
    await page.route("**/api/v1/**",route=>{
        const path=new URL(route.request().url()).pathname;
        if(path.endsWith("/plans"))return route.fulfill({json:{plans:[{id:"guest",code:"guest",priceMinor:900,name:"Guest pricing",currency:"IRR",durationDays:30,dataLimitBytes:1000}]}});
        if(path.endsWith("/finance/catalog"))return route.fulfill({json:{active:true,prices:[
            {code:"guest",currency:"IRR",minor:"900",default:true,decimals:0},
            {code:"guest",currency:"USD",minor:"325",decimals:2,format:"symbol",symbol:"$"}
        ]}});
        return route.fulfill({status:401,json:{}});
    });
    await page.goto("/en/pricing");
    const picker=page.getByRole("combobox",{name:"Payment currency"});
    await expect(picker).toHaveValue("IRR");
    await picker.selectOption("USD");
    await expect(page.getByText("$3.25",{exact:true})).toBeVisible({timeout:20000});
    await page.reload();
    await expect(picker).toHaveValue("USD");
});
