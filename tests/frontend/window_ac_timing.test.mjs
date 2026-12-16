// The Hysteresis tab: with an A/C, a ? after the band text opens the combined
// timeline of the window grace time, the A/C minimum run time and its restart delay.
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

test("with an A/C, the band text's ? shows how the window and A/C times combine", async () => {
  const { browser, errors, root } = await open(state({ window_grace:120, ac_min_run:3, ac_restart_delay:5 }));
  try {
    await root.locator("#tab-hysteresis").click();
    const btn = root.locator('#bandHint [data-act="help"][data-help="timing"]');
    await btn.waitFor();
    await shot(root.locator("#bandHint"), "timing-button");
    await btn.click();
    const sheet = root.getByRole("dialog");
    await sheet.waitFor();
    const text = await sheet.innerText();
    assert.match(text, /Window and A\/C timing/);
    assert.match(text, /120 s/);
    assert.match(text, /start \+3 min/);
    assert.match(text, /off \+5 min/);
    assert.equal(await sheet.locator("svg").count(), 2);
    await shot(sheet, "timing-help");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("without an A/C, the band text has no timing ?", async () => {
  const { browser, errors, root } = await open(state({ ac_entity:"" }));
  try {
    await root.locator("#tab-hysteresis").click();
    await root.locator("#bandHint").waitFor();
    assert.match(await root.locator("#bandHint").innerText(), /heating starts/);
    assert.equal(await root.locator('#bandHint [data-help="timing"]').count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
