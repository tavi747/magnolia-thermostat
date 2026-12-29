// Devices on the thermostat page: an unchecked underfloor heating or A/C hides its inputs,
// measurements tab and settings (kept as saved). No device checked: an offer to delete.
// A new thermostat needs a device. Settings hide the A/C-only fields when no room has an A/C.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_thermostat/frontend/magnolia-thermostat-panel.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save screenshots.
const SHOTS = process.env.SHOTS;

const STATES = {
  "climate.bedroom": { entity_id:"climate.bedroom", state:"heat", attributes:{ temperature:21, current_temperature:20.4, hvac_modes:["auto", "heat", "cool", "off"], hvac_action:"heating",
    ac_entity:"climate.ac", override:false, schedule_mode:"Comfort", schedule_source:"global" } },
  "climate.ac": { entity_id:"climate.ac", state:"heat", attributes:{ friendly_name:"A/C", fan_mode:"auto" } },
  "binary_sensor.cool": { entity_id:"binary_sensor.cool", state:"off", attributes:{} },
  "switch.floor": { entity_id:"switch.floor", state:"on", attributes:{ friendly_name:"Floor relay" } },
  "sensor.temp": { entity_id:"sensor.temp", state:"20.4", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
};
const ROOM = { entry_id:"t1", title:"Bedroom", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.bedroom", cool_demand:"binary_sensor.cool" },
  options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", heater_entity:"switch.floor", ac_entity:"climate.ac", cool_offset:2 } };
const state = (options = {}) => ({
  thermostats: [{ ...ROOM, options:{ ...ROOM.options, ...options } }],
  candidates: {
    window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }],
    temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[{ entity_id:"switch.floor", name:"Floor relay" }], ac_entity:[{ entity_id:"climate.ac", name:"A/C" }],
    trv_entities:[], room_owners:[],
  },
  areas: [],
  settings: { ac_heat_below:20, ac_cool_above:18 },
});

async function open(st = state()){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1000 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(({ states, state }) => {
    window.__patches = [];
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1000px";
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
  }, { states:STATES, state:st });
  const root = page.locator("magnolia-thermostat-panel");
  await root.locator("#statusCard").waitFor();
  return { browser, page, errors, root };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };
const hiddenTab = async (root, id) => root.locator("#tab-" + id).isHidden();

test("unchecking the A/C hides its tab, inputs and settings, and keeps them saved", async () => {
  const { browser, page, errors, root } = await open();
  try {
    assert.equal(await hiddenTab(root, "ac"), false);
    await root.locator("#tab-general").click();
    await root.locator("#dv-ac_heat_enabled").uncheck();
    // A/C cooling still checked: everything stays.
    assert.equal(await hiddenTab(root, "ac"), false);
    await root.locator("#dv-ac_cool_enabled").uncheck();
    assert.equal(await hiddenTab(root, "ac"), true);
    assert.equal(await root.locator("#f-ac_control").isHidden(), true);
    assert.match(await root.locator("#dvh-ac_heat_enabled").innerText(), /Check to set up the A\/C/);
    await shot(root.locator("#tp-general .card").last(), "devices-ac-off");
    await root.locator("#tab-inputs").click();
    for (const k of ["ac_entity", "ac_light_entity"]) assert.equal(await root.locator("#row-" + k).isHidden(), true, k);
    assert.equal(await root.locator("#row-heater_entity").isVisible(), true);
    await root.locator("#tab-hysteresis").click();
    for (const k of ["cool_offset", "ac_restart_delay", "ac_min_run"]) assert.equal(await root.locator(`#tp-hysteresis .row:has(#p-${k})`).isHidden(), true, k);
    assert.equal(await root.locator(`#tp-hysteresis .row:has(#p-deviation)`).isVisible(), true);
    await shot(root.locator("#tp-hysteresis"), "hysteresis-ac-off");
    // Saved: only the two checkboxes change; the A/C and its settings are kept.
    await root.locator('button[data-act="save"]').click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const [p] = await page.evaluate(() => window.__patches);
    assert.deepEqual(p.body.options, { ac_heat_enabled:false, ac_cool_enabled:false });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("unchecking the underfloor heating hides its tab and inputs; the box unlocks them again", async () => {
  const { browser, errors, root } = await open(state({ heater_entity:"", thermostat_request_entity:"" }));
  try {
    await root.locator("#tab-general").click();
    const cb = root.locator("#dv-floor_enabled");
    // No relay yet: the box is still usable, like the A/C's.
    assert.equal(await cb.isDisabled(), false);
    await cb.uncheck();
    assert.equal(await hiddenTab(root, "floor"), true);
    assert.match(await root.locator("#dvh-floor_enabled").innerText(), /Check to set up the underfloor heating relay/);
    await root.locator("#tab-inputs").click();
    for (const k of ["heater_entity", "thermostat_request_entity"]) assert.equal(await root.locator("#row-" + k).isHidden(), true, k);
    assert.equal(await root.locator("#row-ac_entity").isVisible(), true);
    await root.locator("#tab-general").click();
    await cb.check();
    assert.equal(await hiddenTab(root, "floor"), false);
    await root.locator("#tab-inputs").click();
    assert.equal(await root.locator("#row-heater_entity").isVisible(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("with no device checked, the page explains and offers to delete the thermostat", async () => {
  const { browser, errors, root } = await open();
  try {
    await root.locator("#tab-general").click();
    const nd = root.locator("#noDevices");
    assert.equal(await nd.isHidden(), true);
    for (const k of ["floor_enabled", "ac_heat_enabled", "ac_cool_enabled", "trv_enabled"]) await root.locator("#dv-" + k).uncheck();
    assert.equal(await nd.isVisible(), true);
    assert.match(await nd.innerText(), /No device is checked/);
    await nd.evaluate(el => el.scrollIntoView({ block:"center" })); // clear of the save bar
    await shot(nd, "no-devices");
    await nd.locator('[data-act="delete"]').click();
    assert.match(await root.locator("#sheetTitle").innerText(), /Delete this thermostat/);
    assert.match(await root.locator(".sheet").innerText(), /The relay is switched off\. Your input entities are not touched/);
    await root.locator('.sheet [data-act="sheet-close"]').click();
    await root.locator("#dv-trv_enabled").check();
    assert.equal(await nd.isHidden(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("the status hides the A/C of a room where it is unchecked", async () => {
  const { browser, errors, root } = await open(state({ ac_heat_enabled:false, ac_cool_enabled:false }));
  try {
    assert.equal(await root.locator(".diag", { hasText:"Air conditioning" }).count(), 0);
    assert.equal(await root.locator(".diag", { hasText:"Cool demand" }).count(), 0);
    assert.equal(await hiddenTab(root, "ac"), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("a new thermostat can't be created without a device, and says why", async () => {
  const { browser, errors, root } = await open();
  try {
    await root.locator('[data-act="new"]').first().click();
    await root.locator("#n-name").fill("Office");
    const hint = root.locator("#n-devices");
    assert.match(await hint.innerText(), /Choose at least one device/);
    assert.equal(await root.locator("#n-go").isDisabled(), true);
    await shot(root.locator(".sheet .sbody"), "new-no-device");
    await root.locator("#n-in-heater_entity").fill("switch.floor");
    assert.equal(await hint.isHidden(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("a new sheet focuses its first field, but never takes the focus from another one", async () => {
  const { browser, page, errors, root } = await open();
  const focused = () => root.evaluate(el => el.shadowRoot.activeElement?.id);
  // Opens the sheet and, in the same step, focuses a field in it: before the sheet sets the focus itself.
  const openNew = id => root.evaluate((el, id) => {
    el.shadowRoot.querySelector('[data-act="new"]').click();
    if (id) el.shadowRoot.getElementById(id).focus();
  }, id);
  try {
    await openNew();
    await page.waitForTimeout(150);
    assert.equal(await focused(), "n-name");
    await root.locator('.sfoot [data-act="sheet-close"]').click();

    await openNew("n-in-heater_entity");
    await page.waitForTimeout(150);
    assert.equal(await focused(), "n-in-heater_entity");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("Settings hide the A/C-only fields while no room uses an A/C", async () => {
  for (const [opts, hidden] of [[{}, false], [{ ac_heat_enabled:false, ac_cool_enabled:false }, true], [{ ac_entity:"" }, true]]) {
    const { browser, errors, root } = await open(state(opts));
    try {
      await root.locator("#settingsBtn").click();
      await root.locator("#s-master").waitFor();
      assert.equal(await root.locator("#tp-general .row:has(#s-coolmaster)").isHidden(), hidden, `s-coolmaster ${JSON.stringify(opts)}`);
      assert.equal(await root.locator("#s-outdoor").isVisible(), true, "s-outdoor");
      await root.locator("#tab-ac").click();
      for (const id of ["s-ac-delay", "s-ac-startup"]) assert.equal(await root.locator(`#tp-ac .row:has(#${id})`).isHidden(), hidden, `${id} ${JSON.stringify(opts)}`);
      // The outdoor limits stay, like the outdoor sensor on General: they decide heating too.
      for (const id of ["s-heat-below", "s-cool-above"]) assert.equal(await root.locator("#" + id).isVisible(), true, id);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  }
});
