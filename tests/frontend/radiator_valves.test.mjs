// Radiator valves on the thermostat page: add, validate, remove and save the list;
// the Devices switch and the valve offset follow it.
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

const valve = (eid, name, state, cur, set, action) => ({ entity_id:eid, state, attributes:{ friendly_name:name, current_temperature:cur, temperature:set, hvac_action:action, hvac_modes:["off", "heat"] } });
const STATES = {
  "climate.bedroom": { entity_id:"climate.bedroom", state:"heat", attributes:{ temperature:21, current_temperature:20.4, hvac_modes:["heat", "off"], hvac_action:"heating",
    trv_entities:["climate.valve_window"], trv_heat:true, trv_setpoint:22, override:false, schedule_mode:"Comfort", schedule_source:"global" } },
  "climate.valve_window": valve("climate.valve_window", "Valve by the window", "heat", 21.8, 22, "heating"),
  "climate.valve_door": valve("climate.valve_door", "Valve by the door", "heat", 22.4, 22, "idle"),
  "sensor.temp": { entity_id:"sensor.temp", state:"20.4", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
};
const STATE = {
  thermostats: [{ entry_id:"t1", title:"Bedroom", loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.bedroom" },
    options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", trv_entities:["climate.valve_window"], trv_offset:1 } }],
  candidates: {
    window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }],
    temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
    heater_entity:[], ac_entity:[],
    trv_entities:[{ entity_id:"climate.valve_door", name:"Valve by the door" }, { entity_id:"climate.valve_window", name:"Valve by the window" }],
    room_owners:[],
  },
  areas: [],
  settings: { schedule:{ modes:{ away:{ name:"Away", temp:16 } }, profiles:[] } },
};

async function open(){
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
  }, { states:STATES, state:STATE });
  return { browser, page, errors, root: page.locator("magnolia-thermostat-panel") };
}
const shot = async (page, loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };

test("valves can be added, checked, removed and saved", async () => {
  const { browser, page, errors, root } = await open();
  try {
    await root.locator("#tab-inputs").click();
    const first = root.locator("#in-trv-0");
    await first.waitFor();
    assert.equal(await first.inputValue(), "climate.valve_window");
    assert.match(await root.locator("#h-trv-0").innerText(), /Valve by the window · heating · 21\.8 °C/);

    // A second line: empty, then the same valve again, then the other valve.
    await root.locator('[data-act="trv-add"]').click();
    const second = root.locator("#in-trv-1");
    await second.waitFor();
    assert.match(await root.locator("#h-trv-1").innerText(), /Choose a valve, or remove this line/);
    assert.equal(await root.locator('button[data-act="save"]').isDisabled(), true);
    await second.fill("climate.valve_window");
    assert.match(await root.locator("#h-trv-1").innerText(), /already listed/);
    await second.fill("climate.valve_door");
    await root.locator("#trvChip").click(); // close the suggestions
    assert.match(await root.locator("#trvChip").innerText(), /2 valves/);
    await shot(page, root.locator("#row-trv_entities"), "trv-inputs");

    // Remove the first and save: only the door valve is sent.
    await root.locator('[data-act="trv-remove"][data-i="0"]').click();
    assert.equal(await root.locator("#in-trv-0").inputValue(), "climate.valve_door");
    await root.locator('button[data-act="save"]').click();
    await page.waitForFunction(() => window.__patches.length > 0);
    const patches = await page.evaluate(() => window.__patches);
    assert.deepEqual(patches[0].body.options.trv_entities, ["climate.valve_door"]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("unchecking Radiator valves hides their settings and keeps the valves", async () => {
  const { browser, page, root, errors } = await open();
  try {
    await root.locator("#tab-general").click();
    const cb = root.locator("#dv-trv_enabled");
    await cb.uncheck();
    assert.match(await root.locator("#dvh-trv_enabled").innerText(), /Check to set up radiator valves/);
    await shot(page, root.locator("#tp-general .card").last(), "trv-devices-off");
    await root.locator("#tab-inputs").click();
    assert.equal(await root.locator("#row-trv_entities").isHidden(), true);
    await root.locator("#tab-hysteresis").click();
    assert.equal(await root.locator('#tp-hysteresis .row:has(#p-trv_offset)').isHidden(), true);
    // The only device is now unused: the thermostat asks for one.
    await root.locator("#tab-general").click();
    assert.match(await root.locator("#h-devices").innerText(), /radiator valve/);
    await cb.check();
    await root.locator("#tab-inputs").click();
    assert.equal(await root.locator("#row-trv_entities").isVisible(), true);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("removing every valve leaves no device and asks for one", async () => {
  const { browser, root, errors } = await open();
  try {
    await root.locator("#tab-inputs").click();
    await root.locator('[data-act="trv-remove"][data-i="0"]').click();
    await root.locator("#tab-general").click();
    assert.match(await root.locator("#h-devices").innerText(), /radiator valve/);
    // Like the A/C's, the checkbox stays usable: it shows or hides the valve settings.
    assert.equal(await root.locator("#dv-trv_enabled").isDisabled(), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test("devices, offset, status and help show the valves", async () => {
  const { browser, page, root, errors } = await open();
  try {
    // Status: one valve, heating, with the setpoint it got.
    const diag = root.locator(".diag", { hasText:"Radiator valves" });
    await diag.waitFor();
    assert.match(await diag.innerText(), /1 of 1 heating · set 22\.0 °C/);
    await shot(page, root.locator("#statusCard"), "trv-status");

    await root.locator("#tab-general").click();
    assert.equal(await root.locator("#dv-trv_enabled").isChecked(), true);
    await shot(page, root.locator("#tp-general .card").last(), "trv-devices");

    await root.locator("#tab-hysteresis").click();
    assert.equal(await root.locator("#p-trv_offset").inputValue(), "1");
    await root.locator('#tp-hysteresis .row:has(#p-trv_offset) [data-act="spin"][data-delta="1"]').click();
    assert.equal(await root.locator("#p-trv_offset").inputValue(), "1.5");
    assert.match(await root.locator("#h-trv_offset").innerText(), /22\.5 °C/);
    await shot(page, root.locator("#tp-hysteresis .row:has(#p-trv_offset)"), "trv-offset");

    await root.locator('[data-act="help"][data-help="trv_offset"]').click();
    await root.locator(".sheet").waitFor();
    assert.match(await root.locator("#sheetTitle").innerText(), /Radiator valve offset/);
    await shot(page, root.locator(".sheet"), "trv-offset-help");
    await root.locator('.sheet [data-act="sheet-close"]').click();

    await root.locator("#tab-inputs").click();
    await root.locator('[data-act="help"][data-help="in:trv_entities"]').click();
    await root.locator(".sheet svg").first().waitFor();
    await shot(page, root.locator(".sheet"), "trv-help");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
