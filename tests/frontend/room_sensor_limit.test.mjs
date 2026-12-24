// A room sensor that stopped reporting: the two general settings and the warning on the status page.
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

const STATE = {
  thermostats: [{ entry_id:"t1", title:"Office", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.office" },
    options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", heater_entity:"switch.floor" } }],
  candidates: { window_entity:[], temperature_entity:[], heater_entity:[], ac_entity:[], trv_entities:[], room_owners:[], master_entity:[], cool_master_entity:[], outdoor_entity:[], outdoor_fallback_entity:[] },
  areas: [],
  settings: { season:"heat", ac_heat_below:20, ac_cool_above:18, sensor_timeout:6, sensor_stale_action:"stop" },
};
const climate = attributes => ({ "climate.office": { entity_id:"climate.office", state:"heat",
  attributes:{ temperature:21, current_temperature:20.6, hvac_modes:["heat", "off"], schedule_mode:"Active", schedule_source:"global", heat_allowed:true, heat_source:"season", sensor_stale_since:null, ...attributes } } });

async function open(attributes = {}){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1100 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content:PANEL });
  await page.evaluate(({ states, state }) => {
    window.__patches = [];
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1100px";
    document.body.appendChild(el);
    el.hass = { states, themes:{}, callApi: async (method, path, body) => {
      if (method === "GET") return JSON.parse(JSON.stringify(state));
      window.__patches.push(body); return {};
    }, callService: async () => {} };
  }, { states:climate(attributes), state:STATE });
  return { browser, page, errors, root:page.locator("magnolia-thermostat-panel") };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };

test("the time limit and what happens after it are saved", async () => {
  const { browser, page, errors, root } = await open();
  try {
    await root.locator("#settingsBtn").click();
    const limit = root.locator("#s-sensor-timeout"), hint = root.locator("#sh-sensor_timeout"), save = root.locator('[data-act="save-settings"]');
    await limit.waitFor();
    assert.equal(await limit.inputValue(), "6");
    assert.equal(await root.locator('[data-act="s-stale"][data-mode="stop"]').getAttribute("aria-pressed"), "true");
    assert.match(await hint.innerText(), /stay off until the sensor reports again/);
    await shot(root.locator("li.row", { has:page.locator("#s-sensor-timeout") }), "room-sensor-limit");

    await limit.fill("49");
    assert.match(await hint.innerText(), /from 0 to 48/);
    assert.equal(await save.isDisabled(), true);

    await limit.fill("0");
    assert.match(await hint.innerText(), /No limit/);
    assert.equal(await root.locator('[data-act="s-stale"][data-mode="notify"]').isDisabled(), true);

    await limit.fill("8");
    await root.locator('[data-act="s-stale"][data-mode="notify"]').click();
    assert.match(await hint.innerText(), /still used/);
    await save.click();
    await page.waitForFunction(() => window.__patches.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__patches[0]), { sensor_timeout:8, sensor_stale_action:"notify" });
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the override reminder and who gets it are saved", async () => {
  const { browser, page, errors, root } = await open();
  try {
    await root.locator("#settingsBtn").click();
    const every = root.locator("#s-remind"), admins = root.locator("#s-remind-admins"), hint = root.locator("#sh-override_reminder"), save = root.locator('[data-act="save-settings"]');
    await every.waitFor();
    assert.equal(await every.inputValue(), "60");
    assert.equal(await admins.isChecked(), true);
    await shot(root.locator("#s-remind-row"), "override-reminder");
    await every.fill("1441");
    assert.match(await hint.innerText(), /from 0 to 1440/);
    assert.equal(await save.isDisabled(), true);
    await every.fill("0");
    assert.match(await hint.innerText(), /^Off/);
    assert.equal(await admins.isDisabled(), true);
    await every.fill("30");
    await admins.uncheck();
    await save.click();
    await page.waitForFunction(() => window.__patches.length === 1);
    assert.deepEqual(await page.evaluate(() => window.__patches[0]), { override_reminder:30, override_reminder_admins:false });
    await root.locator('[data-help="override_reminder"]').click();
    assert.match(await root.locator('[role="dialog"]').innerText(), /companion app/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("its help opens", async () => {
  const { browser, errors, root } = await open();
  try {
    await root.locator("#settingsBtn").click();
    await root.locator('[data-help="sensor_timeout"]').click();
    const sheet = root.locator('[role="dialog"]');
    await sheet.waitFor();
    assert.match(await sheet.innerText(), /6 hours/);
    await shot(sheet, "room-sensor-help");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the status page warns about a sensor that stopped reporting", async () => {
  const since = new Date(Date.now() - 7 * 3600000).toISOString();
  for (const [attributes, expected] of [
    [{ sensor_stale_since:since, current_temperature:null }, /stay off until it reports again/],
    [{ sensor_stale_since:since }, /last reading is still used/],
    [{}, null],
  ]) {
    const { browser, errors, root } = await open(attributes);
    try {
      await root.locator("#statusCard .stop").waitFor();
      const warning = root.locator("#staleSensor");
      if (expected) { assert.match(await warning.innerText(), expected); await shot(root.locator("#statusCard"), "room-sensor-status"); }
      else assert.equal(await warning.count(), 0);
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
});
