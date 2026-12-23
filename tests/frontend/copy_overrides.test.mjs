// Settings: "Copy to all rooms" on the Override Calendar, past overrides, and the General and A/C tabs.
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

test("past overrides are not shown, and don't count as a use of their profile", async () => {
  // The general calendar and Kitchen used Guests only in the past; Bath still does.
  const st = state([ov(-3, 2), ov(-1, 2), ov(3)], [room("t1", "Kitchen", [ov(-2, 2), ov(4)]), room("t2", "Bath", [ov(-2, 2), ov(5, 2)]), room("t3", "Office", [ov(-2)])]);
  st.settings.schedule.profiles.push({ id:"guests", name:"Guests", segs:[{ s:0, m:"sleep" }] });
  const { browser, page, errors, root, save } = await open(st, "overrides");
  try {
    assert.equal(await root.locator("#sch-ovlist h4").innerText(), "1 override");
    assert.equal(await root.locator("#sch-ovlist .ovrow").count(), 1);
    assert.equal(await root.locator(".cd.ov:disabled").count(), 0);
    // Only rooms with coming overrides are offered to copy from.
    assert.deepEqual((await root.locator('[data-sx="ovcopy"] option').allInnerTexts()).slice(1), ["Kitchen · 1 override", "Bath · 1 override"]);
    await root.locator("#tab-profiles").click();
    assert.equal(await root.locator('.pcard[data-day="p2"] .pmeta').innerText(), "Bath");
    // The row's button still acts on its own override, though hidden ones come first in the list.
    await root.locator("#tab-overrides").click();
    await root.locator('#sch-ovlist [data-sa="ov-del"]').click();
    await save.click();
    await page.waitForFunction(() => window.__patches.length > 0);
    assert.deepEqual((await page.evaluate(() => window.__patches[0])).schedule.overrides, [ov(-3, 2), ov(-1, 2)]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a profile used only in the past is deleted without asking, along with those overrides", async () => {
  const st = state([ov(-3, 0), ov(3, 2)], [room("t1", "Kitchen", [ov(-2, 0)])]);
  st.settings.schedule.profiles.push({ id:"guests", name:"Guests", segs:[{ s:0, m:"sleep" }] });
  st.settings.schedule.profiles[0].segs = [{ s:0, m:"away" }];
  const { browser, page, errors, root, save } = await open(st, "profiles");
  try {
    assert.equal(await root.locator('.pcard[data-day="p0"] .pmeta').innerText(), "Not used yet");
    await root.locator('[data-sa="pdel"][data-p="0"]').click();
    await save.click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const { schedule } = await page.evaluate(() => window.__patches[0]);
    assert.deepEqual(schedule.profiles.map(p => p.id), ["off", "guests"]);
    assert.deepEqual(schedule.overrides, [ov(3, 1)]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a room counts as using a profile while its weekdays still have the profile's periods", async () => {
  const st = state([], ["Kitchen", "Bath", "Office"].map((n, i) => room("t" + i, n, [])));
  const guests = [{ s:0, m:"sleep" }, { s:480, m:"active" }];
  st.settings.schedule.profiles.push({ id:"guests", name:"Guests", segs:guests });
  const [kitchen, bath, office] = st.thermostats.map(t => t.options);
  // Kitchen's come with their keys in another order, as Home Assistant loads them after a restart.
  kitchen.schedule.days = days.map((d, i) => i < 5 ? guests.map(g => ({ m:g.m, s:g.s })) : d);
  bath.schedule.days = days.map(() => [guests[0], { s:495, m:"active" }]); // changed there
  office.schedule.days = days.map(() => guests); office.custom_schedule = false; // follows the general one
  const { browser, page, errors, root, save } = await open(st, "profiles");
  try {
    const card = root.locator('.pcard[data-day="p2"]');
    assert.equal(await card.locator(".pmeta").innerText(), "Kitchen");
    assert.equal(await card.locator(".inuse").getAttribute("title"), "Weekdays of Kitchen: Mon\u2013Fri");
    // Nothing needs a replacement: it is deleted at once, and the room keeps its periods.
    await card.locator('[data-sa="pdel"]').click();
    assert.match(await root.locator("#schToast").innerText(), /Deleted profile Guests; the weekdays of Kitchen keep their periods/);
    await save.click();
    await page.waitForFunction(() => window.__patches.length > 0);
    assert.equal((await page.evaluate(() => window.__patches[0])).profile_replacements, undefined);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the outdoor temperature is on the General tab, which marks its errors", async () => {
  const { browser, errors, root, save } = await open(state([], [room("t1", "Kitchen")]), "general");
  try {
    for (const id of ["s-outdoor", "s-outdoor-fb", "s-avg", "s-avg-days"]) {
      assert.equal(await root.locator(`#tp-general #${id}`).isVisible(), true, id);
      assert.equal(await root.locator(`#tp-ac #${id}`).count(), 0, id);
    }
    await root.locator("#s-outdoor").fill("sensor.missing");
    assert.equal(await root.locator("#tab-general").getAttribute("data-err"), "1");
    assert.equal(await root.locator("#tab-ac").getAttribute("data-err"), "0");
    assert.equal(await save.isDisabled(), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the A/C settings have their own tab, which marks their errors", async () => {
  const { browser, errors, root, save } = await open(state([], [room("t1", "Kitchen")]), "ac");
  try {
    for (const id of ["s-heat-below", "s-cool-above", "s-ac-delay", "s-ac-startup"]) {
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
