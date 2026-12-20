// Settings: "Copy to all rooms" on the Override Calendar, and the A/C tab.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-panel.js", import.meta.url), "utf8");

const key = n => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + n)).toISOString().slice(0, 10); };
const ov = (n, p = 0) => ({ from:key(n), to:key(n), p, label:"" });
const days = Array.from({ length:7 }, () => [{ s:0, m:"active" }]);
const mode = (name, temp) => ({ name, temp, color:"#F0883E", fan:null, light:null, presence:false });
const room = (id, title, own) => ({ entry_id:id, title, loaded:true, area_id:null, device_id:null, entities:{},
  options:{ heater_entity:"switch.floor", ac_entity:"climate.ac", ...(own ? { custom_schedule:true, schedule:{ days, overrides:own } } : {}) } });
const state = (overrides, rooms) => ({ thermostats:rooms, candidates:{}, areas:[],
  settings:{ ac_heat_below:20, ac_cool_above:18, schedule:{
    modes:{ active:mode("Active", 22), sleep:mode("Sleep", 19), away:mode("Away", 15), off:mode("Off", null) },
    profiles:[{ id:"home", name:"Home all day", segs:[{ s:0, m:"active" }] }, { id:"off", name:"All day off", segs:[{ s:0, m:"off" }], locked:true }],
    days, overrides } } });

async function open(st, tab){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:1400, height:1000 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(st => {
    window.__patches = [];
    const el = document.createElement("magnolia-thermostat-panel");
    document.body.appendChild(el);
    el.hass = { states:{}, themes:{}, callService: async () => {},
      callApi: async (method, path, body) => { if (method === "GET") return JSON.parse(JSON.stringify(st)); window.__patches.push(body); return {}; } };
  }, st);
  const root = page.locator("magnolia-thermostat-panel");
  await root.locator("#settingsBtn").click();
  await root.locator("#tab-" + tab).click();
  return { browser, page, errors, root, copy:root.locator('[data-sa="ov-copyall"]'), save:root.locator('[data-act="save-settings"]') };
}

test("Copy to all rooms is sent on save, and can be undone", async () => {
  const { browser, page, errors, root, copy, save } = await open(state([ov(-30), ov(3)], [room("t1", "Kitchen", []), room("t2", "Bath")]), "overrides");
  try {
    assert.equal(await copy.innerText(), "Copy to all rooms");
    await copy.click();
    assert.equal(await copy.isDisabled(), true);
    assert.match(await root.locator("#schToast").innerText(), /copy 1 override to Kitchen/);
    await root.locator('#schToast [data-sa="undo"]').click();
    assert.equal(await copy.isEnabled(), true);
    assert.equal(await save.count(), 0);
    await copy.click();
    await save.click();
    await page.waitForFunction(() => window.__patches.length > 0);
    assert.deepEqual(await page.evaluate(() => window.__patches), [{ copy_overrides:true }]);
    await root.locator('[data-sa="ov-copyall"]:not([disabled])').waitFor();
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("Copy to all rooms needs a coming override and a room with its own calendar", async () => {
  for (const st of [state([ov(3)], [room("t1", "Kitchen")]), state([ov(-30)], [room("t1", "Kitchen", [])])]) {
    const { browser, errors, copy } = await open(st, "overrides");
    try { assert.equal(await copy.isDisabled(), true); assert.deepEqual(errors, []); } finally { await browser.close(); }
  }
});

test("the A/C settings have their own tab, which marks their errors", async () => {
  const { browser, errors, root, save } = await open(state([], [room("t1", "Kitchen")]), "ac");
  try {
    for (const id of ["s-outdoor", "s-outdoor-fb", "s-avg", "s-heat-below", "s-cool-above", "s-ac-delay", "s-ac-startup"]) {
      assert.equal(await root.locator(`#tp-ac #${id}`).isVisible(), true, id);
      assert.equal(await root.locator(`#tp-general #${id}`).count(), 0, id);
    }
    await root.locator("#s-ac-delay").fill("99");
    assert.equal(await root.locator("#tab-ac").getAttribute("data-err"), "1");
    assert.equal(await root.locator("#tab-general").getAttribute("data-err"), "0");
    assert.equal(await save.isDisabled(), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
