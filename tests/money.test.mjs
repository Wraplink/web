import test from "node:test";
import assert from "node:assert/strict";
import {formatMinor} from "../src/lib/money.ts";

test("formats minor units without rounding large integer strings", () => {
    assert.equal(formatMinor("9223372036854775807", "USD", "en"), "$92,233,720,368,547,758.07");
    assert.match(formatMinor(1200, "IRR", "en"), /1,200$/);
    assert.match(formatMinor(1234, "USD", "fa"), /۱۲٫۳۴/);
    assert.match(formatMinor(1, "KWD", "en", 3), /0\.001$/);
    assert.equal(formatMinor(Number.MAX_SAFE_INTEGER + 1, "USD", "en"), "—");
});
test("configured precision, code and exact Rial to Toman display",()=>{
    assert.equal(formatMinor("125","IRR","en",1,"Toman").replace(/\s/g,""),"Toman12.5");
    assert.equal(formatMinor("125","USD","en",3,"USD"),"USD0.125");
    assert.equal(formatMinor("1e4","USD","en"),"—");
});
