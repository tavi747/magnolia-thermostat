// iFeel: the checkbox on the General tab, and the tab it opens, with the live status
// and the feedback settings.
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

const NUMBER = "number.living_ifeel";
const climate = (attributes = {}) => ({ entity_id:"climate.living", state:"heat", attributes:{ temperature:25, current_temperature:24.4, hvac_modes:["auto", "heat", "cool", "off"],
  hvac_action:"heating", ac_entity:"climate.ac", ac_mode:"heat", cool_target:27, override:true, ...attributes } });
const STATES = {
  "climate.living": climate(),
  "climate.ac": { entity_id:"climate.ac", state:"heat", attributes:{ friendly_name:"A/C", fan_mode:"auto" } },
  "sensor.temp": { entity_id:"sensor.temp", state:"24.4", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
  [NUMBER]: { entity_id:NUMBER, state:"23", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.living_confirmed": { entity_id:"binary_sensor.living_confirmed", state:"on", attributes:{} },
};
const ENTITIES = {
  [NUMBER]: { device_id:"d1", platform:"magnolia_ifeel" },
  "binary_sensor.living_confirmed": { device_id:"d1", platform:"magnolia_ifeel" },
  "number.boiler": { device_id:"d2", platform:"mqtt" },
};
const ON = { ifeel_enabled:true, ifeel_entity:NUMBER };
const room = (options = {}, id = "t1", title = "Living room") => ({ entry_id:id, title, loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.living" },
  options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", ac_entity:"climate.ac", ...options } });

async function open(thermostats, climateAttributes){
  const state = {
    thermostats,
    candidates: {
      window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }], temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
      heater_entity:[], ac_entity:[{ entity_id:"climate.ac", name:"A/C" }], trv_entities:[], room_owners:[],
      ifeel_entity:[{ entity_id:"number.boiler", name:"Boiler setpoint" }, { entity_id:NUMBER, name:"Living room iFeel temperature" }],
    },
    areas: [], settings: {},
  };
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1500 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(({ states, entities, state }) => {
    window.__patches = [];
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1500px";
    document.body.appendChild(el);
    el.hass = {
      states, entities, themes:{},
      callApi: async (method, path, body) => {
        if (method === "GET") return JSON.parse(JSON.stringify(state));
        window.__patches.push(body);
        return {};
      },
      callService: async () => {},
    };
  }, { states:{ ...STATES, "climate.living":climate(climateAttributes) }, entities:ENTITIES, state });
  const root = page.locator("magnolia-thermostat-panel");
  await root.locator("#statusCard").waitFor();
  return { browser, page, errors, root, patches: () => page.evaluate(() => window.__patches) };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };

test("checking iFeel shows its tab, fills in the only number, and saves both", async () => {
  const { browser, errors, root, patches } = await open([room()]);
  try {
    assert.equal(await root.locator("#tab-ifeel").isVisible(), false);
    await root.locator("#tab-general").click();
    await shot(root.locator("#ifeelRow"), "ifeel-checkbox");
    await root.locator("#f-ifeel_enabled").check();
    await root.locator("#tab-ifeel").click();
    assert.equal(await root.locator("#in-ifeel_entity").inputValue(), NUMBER);
    assert.equal(await root.locator("#f-ifeel_heat_feedback").inputValue(), "tight");
    assert.equal(await root.locator("#f-ifeel_cool_feedback").inputValue(), "exact");
    const hint = await root.locator("#ifeelHint").innerText();
    assert.match(hint, /start at or below 24\.50 °C, eases off above 24\.75 °C and is made to stop at or above 25\.50 °C/);
    await root.locator('[data-act="save"]').click();
    await root.locator("#toastRoot").getByText("Saved").waitFor();
    assert.deepEqual(await patches(), [{ options:{ ifeel_entity:NUMBER, ifeel_enabled:true } }]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("unchecking it again leaves nothing to save", async () => {
  const { browser, root } = await open([room()]);
  try {
    await root.locator("#tab-general").click();
    await root.locator("#f-ifeel_enabled").check();
    await root.locator("#f-ifeel_enabled").uncheck();
    assert.equal(await root.locator("#tab-ifeel").isVisible(), false);
    assert.equal(await root.locator('[data-act="save"]').count(), 0);
  } finally { await browser.close(); }
});

test("the tab shows what is sent, what it does and whether the A/C confirmed it", async () => {
  const { browser, errors, root } = await open([room({ ...ON, ifeel_correction:0.2 })], { ifeel_temperature:23, ifeel_action:"start" });
  try {
    await root.locator("#tab-ifeel").click();
    const live = await root.locator("#ifeelLive").innerText();
    assert.match(live, /24\.6 °C \(corrected \+0\.2\)/);
    assert.match(live, /25\.0 °C/);
    assert.match(live, /23\.0 °C/);
    assert.match(live, /Yes/);
    assert.match(live, /This makes the A\/C heat/);
    await shot(root.locator("#tp-ifeel"), "ifeel-tab");
    await root.locator('#tp-ifeel .sechead [data-help="ifeel"]').click();
    const sheet = root.getByRole("dialog");
    await sheet.waitFor();
    await shot(sheet, "ifeel-help");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("it says why nothing is sent", async () => {
  const { browser, root } = await open([room(ON)], { ifeel_temperature:null, ifeel_action:"no_sender" });
  try {
    await root.locator("#tab-ifeel").click();
    assert.match(await root.locator("#ifeelLive").innerText(), /Nothing[\s\S]*the iFeel number is unavailable/);
  } finally { await browser.close(); }
});

test("wrong values are refused, with a dot on the tab", async () => {
  const { browser, root } = await open([room(ON), room(ON, "t2", "Office")]);
  try {
    await root.locator("#tab-ifeel").click();
    assert.match(await root.locator("#h-ifeel_entity").innerText(), /Already used by Office/);
    await root.locator("#p-ifeel_reduce").fill("0.8");
    assert.match(await root.locator("#h-ifeel_reduce").innerText(), /At most/);
    assert.equal(await root.locator("#tab-ifeel").getAttribute("data-err"), "1");
    assert.equal(await root.locator('[data-act="save"]').isDisabled(), true);
  } finally { await browser.close(); }
});

test("an A/C switched on and off by the room sensor has no iFeel", async () => {
  const { browser, root } = await open([room({ ...ON, ac_control:"on_off" })]);
  try {
    await root.locator("#tab-general").click();
    assert.equal(await root.locator("#tab-ifeel").isVisible(), false);
    assert.equal(await root.locator("#f-ifeel_enabled").isDisabled(), true);
    await root.locator("#f-ac_control").selectOption("setpoint");
    assert.equal(await root.locator("#tab-ifeel").isVisible(), true);
  } finally { await browser.close(); }
});
