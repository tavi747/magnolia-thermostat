// Room presence: "Lower temp by" and its delay on the Hysteresis tab, shown only
// with a presence sensor, and the "React to room presence" checkbox of each
// temperature in Settings.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-panel.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save screenshots of the new controls.
const SHOTS = process.env.SHOTS;

const WORKDAY = [{ s:0, m:"sleep" }, { s:420, m:"active" }, { s:1350, m:"sleep" }];
// Saved before the setting existed: no "presence" on the temperatures.
const SCHEDULE = {
  modes:{
    active:{ name:"Active", temp:22, color:"#F0883E", fan:"auto", light:null },
    sleep:{ name:"Sleep", temp:19, color:"#6E7BDB", fan:"low", light:null },
    away:{ name:"Away", temp:15, color:"#2BA89A", fan:"auto", light:null },
    off:{ name:"Off", temp:null, color:"#9AA0A6", fan:null, light:null },
  },
  profiles:[{ id:"off", name:"All day off", segs:[{ s:0, m:"off" }], locked:true }],
  days:[WORKDAY, WORKDAY, WORKDAY, WORKDAY, WORKDAY, WORKDAY, WORKDAY],
  overrides:[],
};
const STATES = {
  "climate.office": { entity_id:"climate.office", state:"heat", attributes:{ temperature:22, current_temperature:21.1, hvac_modes:["heat", "off"], hvac_action:"idle",
    override:false, schedule_mode:"Active", schedule_source:"global", presence_setback:2, presence_reacts:true, presence_setback_at:null } },
  "sensor.temp": { entity_id:"sensor.temp", state:"21.1", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
  "binary_sensor.office_presence": { entity_id:"binary_sensor.office_presence", state:"off", attributes:{ friendly_name:"Office presence" } },
  "switch.floor": { entity_id:"switch.floor", state:"off", attributes:{} },
};
const STATE = {
  thermostats: [{ entry_id:"t1", title:"Office", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.office" },
    options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", heater_entity:"switch.floor", presence_entity:"binary_sensor.office_presence", presence_setback:2, presence_delay:10 } }],
  candidates: {
    window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }],
    presence_entity:[{ entity_id:"binary_sensor.office_presence", name:"Office presence" }],
    temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[{ entity_id:"switch.floor", name:"Floor" }], ac_entity:[], trv_entities:[], room_owners:[],
  },
  areas: [],
  settings: { schedule:SCHEDULE },
};

async function open(state = STATE, attrs = {}){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1100 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(({ states, state }) => {
    window.__patches = [];
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1100px";
    document.body.appendChild(el);
    el.hass = {
      states, themes:{},
      callApi: async (method, path, body) => {
        if (method === "GET") return JSON.parse(JSON.stringify(state));
        window.__patches.push({ method, path, body });
        return {};
      },
      callService: async () => {},
    };
  }, { states:{ ...STATES, "climate.office": { ...STATES["climate.office"], attributes:{ ...STATES["climate.office"].attributes, ...attrs } } }, state });
  return { browser, page, errors, root: page.locator("magnolia-thermostat-panel") };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };

test("with a presence sensor, Lower temp by and its delay are shown, live, and saved", async () => {
  const { browser, page, errors, root } = await open();
  try {
    await root.locator("#tab-hysteresis").click();
    const setback = root.locator("#p-presence_setback"), delay = root.locator("#p-presence_delay");
    await setback.waitFor();
    assert.equal(await setback.inputValue(), "2");
    assert.equal(await delay.inputValue(), "10");
    assert.match(await root.locator("#h-presence_setback").innerText(), /room is empty: the target is lowered by 2/);
    await shot(root.locator("#tp-hysteresis"), "presence-hysteresis");
    await setback.fill("3");
    await setback.press("Tab");
    await delay.fill("20");
    await delay.press("Tab");
    const back = root.locator("#p-presence_return_delay");
    assert.equal(await back.inputValue(), "0");
    await back.fill("5");
    await back.press("Tab");
    await root.locator('button[data-act="save"]').click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const body = await page.evaluate(() => window.__patches[0].body);
    assert.equal(body.options.presence_setback, 3);
    assert.equal(body.options.presence_delay, 20);
    assert.equal(body.options.presence_return_delay, 5);
    // The ? explains it, and why Sleep may stay out of it.
    await root.locator('[data-help="presence_setback"]').click();
    const sheet = root.locator('[role="dialog"]').last();
    await sheet.waitFor();
    assert.match(await sheet.innerText(), /React to room presence/);
    await shot(sheet, "presence-help");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("without a presence sensor the presence settings are hidden", async () => {
  const state = JSON.parse(JSON.stringify(STATE));
  delete state.thermostats[0].options.presence_entity;
  const { browser, errors, root } = await open(state);
  try {
    await root.locator("#tab-hysteresis").click();
    await root.locator("#p-deviation").waitFor();
    assert.equal(await root.locator("#tp-hysteresis .row:has(#p-presence_setback)").isHidden(), true);
    assert.equal(await root.locator("#tp-hysteresis .row:has(#p-presence_delay)").isHidden(), true);
    assert.equal(await root.locator("#tp-hysteresis .row:has(#p-presence_return_delay)").isHidden(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("each temperature has React to room presence in Settings", async () => {
  const { browser, page, errors, root } = await open();
  try {
    await root.locator("#settingsBtn").click();
    await root.locator("#tab-week").click();
    const active = root.locator('input[data-sx="presence"][data-k="active"]');
    const sleep = root.locator('input[data-sx="presence"][data-k="sleep"]');
    await active.waitFor();
    // Saved without the setting: Active reacts, Sleep and Away don't, Off has none.
    assert.equal(await active.isChecked(), true);
    assert.equal(await sleep.isChecked(), false);
    assert.equal(await root.locator('input[data-sx="presence"][data-k="away"]').isChecked(), false);
    assert.equal(await root.locator('input[data-sx="presence"][data-k="off"]').count(), 0);
    await shot(root.locator("#sch-modes"), "presence-temperatures");
    await active.uncheck();
    await sleep.check();
    await root.locator('[data-act="save-settings"]').click();
    await page.waitForFunction(() => window.__patches.some(p => p.body?.schedule));
    const body = await page.evaluate(() => window.__patches.find(p => p.body?.schedule).body);
    assert.equal(body.schedule.modes.active.presence, false);
    assert.equal(body.schedule.modes.sleep.presence, true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("someone back: the hint says until when the target stays lowered, and the ? explains it", async () => {
  const state = JSON.parse(JSON.stringify(STATE));
  state.thermostats[0].options.presence_return_delay = 5;
  const { browser, errors, root } = await open(state, { presence_resume_at: new Date(Date.now() + 180000).toISOString() });
  try {
    await root.locator("#tab-hysteresis").click();
    const back = root.locator("#p-presence_return_delay");
    await back.waitFor();
    assert.equal(await back.inputValue(), "5");
    assert.match(await root.locator("#h-presence_setback").innerText(), /Someone is back: the target is lowered by 2(\.0)? °C until/);
    await root.locator('[data-help="presence_return_delay"]').click();
    const sheet = root.locator('[role="dialog"]').last();
    await sheet.waitFor();
    assert.match(await sheet.innerText(), /Someone back for/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
