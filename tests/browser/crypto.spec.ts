import {test, expect} from "@playwright/test";

// Wait for the UI assertions below instead of unrelated page assets.
test.use({navigationTimeout: 45000});
test.beforeEach(()=>test.setTimeout(75000));

test("@mobile crypto checkout waits for verified settlement",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{localStorage.setItem("wraplink_basket",JSON.stringify([{id:"trial",name:"Trial",category:"Plans",price:1000,quantity:1}]))});
 let settled=false, unavailable=false, creates=0, reads=0;
 await page.route("**/api/v1/**",route=>{
 const path=new URL(route.request().url()).pathname;
 const reply=(json:unknown)=>route.fulfill({json});
 if(path.endsWith("/refresh"))return reply({accessToken:"fixture"});
 if(path.endsWith("/access/me"))return reply({permissions:[]});
 if(path.endsWith("/finance/catalog"))return reply({active:true,prices:[{code:"trial",currency:"USD",minor:"1000",default:true,decimals:2}]});
 if(path.endsWith("/subtotal"))return reply({currency:"USD",subtotal:"1000",lines:{trial:"1000"}});
 if(path.endsWith("/plans"))return reply({plans:[{code:"trial",name:"Trial",priceMinor:1000,currency:"USD"}]});
 if(path.endsWith("/payment-methods"))return reply({cryptoCurrency:"USD",methods:{crypto:true,card:false,isp:false}});
 if(path.endsWith("/payment-cards"))return reply({cards:[],selectedCardId:null});
 if(path.endsWith("/wallet"))return reply({currency:"USD",balanceMinor:0});
 if(path.endsWith("/subscriptions"))return reply({id:"sub"});
 if(path.includes("/checkout/crypto")){
 if(route.request().method()==="POST")creates++;else reads++;
 if(unavailable)return route.fulfill({status:503,json:{error:"offline"}});
 return reply({id:"invoice",state:settled?"Completed":"Pending",address:"mock-tron-destination",currency:"USD",price:"1000",discount:"0",tax:"0",fee:"1",total:"1001",due:"10.010000",rate:"1",paid:"0",required:30,confirmations:0,expires:new Date(Date.now()+600000).toISOString(),transactions:[]});}
 return reply({id:"viewer",full_name:"Viewer"});
 });
 await page.goto("/en/checkout",{waitUntil:"domcontentloaded"});
 await page.getByRole("radio",{name:/Crypto/i}).check();
 await page.getByRole("button",{name:"Review crypto invoice"}).click();
 await expect(page.getByText("mock-tron-destination")).toBeVisible();
 await expect(page.getByText(/10\.010000 USDT/)).toBeVisible();
 await expect(page.getByText(/another network/)).toBeVisible();
 await expect(page.getByRole("img",{name:"TRON receiving address"})).toBeVisible();
 await expect(page).toHaveURL(/checkout/);
 await page.reload({waitUntil:"domcontentloaded"});
 await expect(page.getByText("mock-tron-destination")).toBeVisible();
 expect(creates).toBe(1);
 expect(reads).toBeGreaterThan(0);
 unavailable=true;
 await expect(page.getByText(/Status unavailable/)).toBeVisible({timeout:15000});
 await expect(page.getByText("mock-tron-destination")).toHaveCount(0);
 await expect(page.getByRole("img",{name:"TRON receiving address"})).toHaveCount(0);
 unavailable=false;
 await expect(page.getByText("mock-tron-destination")).toBeVisible({timeout:15000});
 expect(creates).toBe(1);
 settled=true;
 await expect(page).toHaveURL(/orders/,{timeout:15000});
});

test("@mobile Persian crypto admin respects read-only grants",async({page})=>{
 await page.setViewportSize({width:375,height:780});
 await page.addInitScript(()=>localStorage.setItem("wraplink-theme","midnight-black"));
 await page.route("**/api/v1/**",route=>{
 const path=new URL(route.request().url()).pathname;
 const json=path.endsWith("/refresh")?{accessToken:"fixture"}:path.endsWith("/access/me")?{permissions:["methods_view","receipts_view"]}:path.endsWith("/crypto/config")?{configured:false,policy:{Enabled:false,Currency:"USD",Min:"100",Max:"10000",Minutes:15,Confirmations:30,PollSeconds:60,RateSource:"BTCPay",Method:"USDT-TRON"}}:{id:"viewer",full_name:"Viewer"};
 return route.fulfill({json});
 });
 await page.goto("/fa/admin/crypto-payments",{waitUntil:"domcontentloaded"});
 await expect(page.locator(".opsQuick a[href$='/admin/crypto-payments']")).toHaveAttribute("aria-current","page");
 await expect(page.locator("html")).toHaveAttribute("data-wraplink-theme","midnight-black");
 await expect(page.getByRole("button",{name:"ذخیره تنظیمات"})).toBeDisabled();
 await expect(page.getByRole("checkbox",{name:"فعال‌سازی پرداخت"})).not.toBeChecked();
 await expect(page.getByRole("button",{name:"آزمایش اتصال"})).toBeDisabled();
 await expect(page.getByRole("checkbox",{name:"فعال‌سازی پرداخت"})).toBeDisabled();
 await expect(page.locator("section[dir=rtl]").filter({hasText:"BTCPay Server"}).last()).toBeVisible();
});

test("@mobile transaction search and reconciliation recheck the selected invoice",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 let refreshed=false;
 await page.route("**/api/v1/**",route=>{
 const url=new URL(route.request().url()),path=url.pathname;
 const reply=(json:unknown)=>route.fulfill({json});
 if(path.endsWith("/refresh"))return reply({accessToken:"fixture"});
 if(path.endsWith("/access/me"))return reply({permissions:["receipts_view","receipts_decide"]});
 if(path.endsWith("/crypto/mock/reconcile")){refreshed=true;return reply({})}
 if(path.endsWith("/crypto"))return reply(url.searchParams.get("q")==="mock"?[{id:"mock",subscriptionId:"order",address:"fixture",state:refreshed?"Completed":"Confirming",due:"10",transactions:["a".repeat(64)],history:[{event:"Detected",time:new Date().toISOString()}]}]:[]);
 return reply({id:"reviewer",full_name:"Reviewer"});
 });
 await page.goto("/en/admin/crypto-transactions",{waitUntil:"domcontentloaded"});
 await page.getByPlaceholder(/Exact ID/).fill("mock");
 await page.getByRole("button",{name:"Search",exact:true}).click();
 await page.locator("summary").filter({hasText:"Confirming"}).click();
 await expect(page.getByRole("link",{name:"a".repeat(64)})).toHaveAttribute("href",/tronscan.org/);
 page.once("dialog",dialog=>dialog.accept());
 await page.getByRole("button",{name:"Reconcile",exact:true}).click();
 await expect(page.locator("summary").filter({hasText:"Completed"})).toBeVisible();
});

test("@mobile read-only transaction reviewers cannot reconcile", async ({page})=>{
 await page.setViewportSize({width:375,height:790});
 let writes=0;
 await page.route("**/api/v1/**",route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.includes("/payment-reviews/crypto")&&route.request().method()!=="GET")writes++;
  const json=path.endsWith("/refresh")?{accessToken:"fixture"}:path.endsWith("/access/me")?{permissions:["receipts_view"]}:path.endsWith("/crypto")?[{id:"readonly",state:"Confirming",due:"3",transactions:[],history:[]}]:{id:"viewer",full_name:"Viewer"};
  return route.fulfill({json});
 });
 await page.goto("/en/admin/crypto-transactions",{waitUntil:"domcontentloaded"});
 const detail=page.locator("details").filter({hasText:"readonly"});
 await detail.locator("summary").click();
 await expect(detail).toHaveAttribute("open","");
 await expect(page.getByRole("button",{name:"Reconcile",exact:true})).toHaveCount(0);
 expect(writes).toBe(0);
});

test("@mobile completed owner invoice is recovered without another POST",async({page})=>{
 let creates=0;
 await page.addInitScript(()=>{
  if(!location.pathname.endsWith("/checkout"))return;
  const basket=JSON.stringify([{id:"trial",name:"Trial",category:"Plans",price:1000,quantity:1}]);
  localStorage.setItem("wraplink_basket",basket);
  sessionStorage.setItem("wraplink_invoice",JSON.stringify({id:"recovered",basket}));
 });
 await page.route("**/api/v1/**",route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith("/checkout/crypto")&&route.request().method()==="POST")creates++;
  const json=path.endsWith("/refresh")?{accessToken:"fixture"}:path.endsWith("/access/me")?{permissions:[]}:path.endsWith("/checkout/crypto/recovered")?{id:"recovered",state:"Completed"}:path.endsWith("/subscriptions")?[]:{id:"viewer",full_name:"Viewer"};
  return route.fulfill({json});
 });
 await page.goto("/en/checkout",{waitUntil:"domcontentloaded"});
 await expect(page).toHaveURL(/orders/,{timeout:15000});
 expect(await page.evaluate(()=>sessionStorage.getItem("wraplink_invoice"))).toBeNull();
 expect(creates).toBe(0);
});
