// The average outdoor temperature: the Settings checkbox and its days field,
// the status page line and the dashboard card field.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = new URL("../../custom_components/magnolia_thermostat/frontend/", import.meta.url);
const PANEL = readFileSync(new URL("magnolia-thermostat-panel.js", dir), "utf8");
const CARD = readFileSync(new URL("magnolia-thermostat-card.js", dir), "utf8");
// Set SHOTS=<dir> to save screenshots of the new controls.
const SHOTS = process.env.SHOTS;

const since = new Date(Date.now() - 3 * 86400000 - 3600000).toISOString();
const STATES = {
  "climate.living": { entity_id:"climate.living", state:"auto", attributes:{ temperature:21, current_temperature:20.6, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"heating",
    ac_entity:"climate.ac", ac_owned:true, ac_mode:"heat", override:false, schedule_mode:"Comfort", schedule_source:"global",
    outdoor_temperature:14.2, outdoor_average:6.4, outdoor_average_days:3, outdoor_average_since:since, heat_allowed:true, cool_allowed:false, heat_source:"outdoor", cool_source:"outdoor" } },
  "climate.ac": { entity_id:"climate.ac", state:"heat", attributes:{ friendly_name:"A/C", fan_mode:"auto" } },
  "sensor.temp": { entity_id:"sensor.temp", state:"20.6", attributes:{ unit_of_measurement:"°C" } },
  "sensor.outdoor": { entity_id:"sensor.outdoor", state:"14.2", attributes:{ friendly_name:"Outdoor", unit_of_measurement:"°C", device_class:"temperature" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
};
const STATE = {
  thermostats: [{ entry_id:"t1", title:"Living", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.living" },
    options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", ac_entity:"climate.ac" } }],
  candidates: {
    window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }], temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[], ac_entity:[{ entity_id:"climate.ac", name:"A/C" }], trv_entities:[], room_owners:[],
    master_entity:[], cool_master_entity:[], outdoor_entity:[{ entity_id:"sensor.outdoor", name:"Outdoor" }], outdoor_fallback_entity:[{ entity_id:"sensor.outdoor", name:"Outdoor" }],
  },
  areas: [],
  settings: { outdoor_entity:"sensor.outdoor", outdoor_average:false, outdoor_average_days:3, ac_heat_below:20, ac_cool_above:18 },
};

async function open(content, setup){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1100 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content });
  await page.evaluate(setup, { states:STATES, state:STATE });
  return { browser, page, errors };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };
const panelSetup = ({ states, state }) => {
  window.__patches = [];
  const el = document.createElement("magnolia-thermostat-panel");
  el.style.display = "block"; el.style.height = "1100px";
  document.body.appendChild(el);
  el.hass = { states, themes:{}, callApi: async (method, path, body) => {
    if (method === "GET") return JSON.parse(JSON.stringify(state));
    window.__patches.push({ method, path, body }); return {};
  }, callService: async () => {} };
};

test("status page shows the average with its days", async () => {
  const { browser, page, errors } = await open(PANEL, panelSetup);
  try {
    const root = page.locator("magnolia-thermostat-panel");
    const line = root.locator(".outside", { hasText:"Avg" });
    await line.waitFor();
    assert.equal((await line.innerText()).trim(), "Avg 6.4 °C / 3 days");
    await shot(root.locator(".stop"), "average-status");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the days field works only while the checkbox is ticked, and both save", async () => {
  const { browser, page, errors } = await open(PANEL, panelSetup);
  try {
    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#settingsBtn").click();
    await root.locator("#tab-ac").click();
    const cb = root.locator("#s-avg"), days = root.locator("#s-avg-days");
    await cb.waitFor();
    assert.equal(await cb.isChecked(), false);
    assert.equal(await days.isDisabled(), true);
    assert.match(await root.locator("#sh-outdoor_average_days").innerText(), /Off: the reading of the moment decides/);
    await cb.check();
    assert.equal(await days.isDisabled(), false);
    await root.locator('#s-avg-row [data-act="spin"][data-delta="1"]').click();
    assert.equal(await days.inputValue(), "4");
    await days.fill("45");
    assert.match(await root.locator("#sh-outdoor_average_days").innerText(), /from 1 to 30/);
    assert.equal(await root.locator('[data-act="save-settings"]').isDisabled(), true);
    await days.fill("7");
    await shot(root.locator("#s-avg-row"), "average-settings");
    await days.press("Tab");
    await root.locator('[data-act="save-settings"]').click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const body = await page.evaluate(() => window.__patches[0].body);
    assert.equal(body.outdoor_average, true);
    assert.equal(body.outdoor_average_days, 7);
    // The ? opens its graphical help.
    await root.locator('#s-avg-row [data-help="outdoor_average"]').click();
    const sheet = root.locator('[role="dialog"]').last();
    await sheet.waitFor();
    assert.match(await sheet.innerText(), /Number of days to record/);
    assert.equal(await sheet.locator("svg[role=img]").count() > 0, true);
    await shot(sheet, "average-help");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("without an outdoor sensor the checkbox is disabled", async () => {
  const { browser, page, errors } = await open(PANEL, ({ states, state }) => {
    state = JSON.parse(JSON.stringify(state)); state.settings.outdoor_entity = null;
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1100px"; document.body.appendChild(el);
    el.hass = { states, themes:{}, callApi: async () => JSON.parse(JSON.stringify(state)), callService: async () => {} };
  });
  try {
    const root = page.locator("magnolia-thermostat-panel");
    await root.locator("#settingsBtn").click();
    await root.locator("#tab-ac").click();
    await root.locator("#s-avg").waitFor();
    assert.equal(await root.locator("#s-avg").isDisabled(), true);
    assert.match(await root.locator("#sh-outdoor_average_days").innerText(), /Set an outdoor sensor/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the card can show the average", async () => {
  const { browser, page, errors } = await open(CARD, ({ states }) => {
    const el = document.createElement("magnolia-thermostat-card");
    el.setConfig({ entity:"climate.living", fields:["temperature", "outdoor", "outdoor_average"] });
    document.body.appendChild(el);
    el.hass = { states, themes:{}, callService: async () => {}, formatEntityState: s => s.state, locale:{} };
  });
  try {
    const card = page.locator("magnolia-thermostat-card");
    const tile = card.locator("text=Outside average");
    await tile.waitFor();
    const text = await card.evaluate(el => (el.shadowRoot || el).textContent);
    assert.match(text, /6\.4 °C \/ 3 days/);
    await shot(card, "average-card");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
