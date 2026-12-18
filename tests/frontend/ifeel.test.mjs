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

const EMITTER = "infrared.living";
const SENT = "sensor.living_ifeel_temperature", LAST = "sensor.living_ifeel_last_sent", CONFIRMED = "binary_sensor.living_ifeel_confirmed";
const climate = (attributes = {}) => ({ entity_id:"climate.living", state:"heat", attributes:{ temperature:25, current_temperature:24.4, hvac_modes:["auto", "heat", "cool", "off"],
  hvac_action:"heating", ac_entity:"climate.ac", ac_mode:"heat", cool_target:27, override:true, ...attributes } });
const STATES = {
  "climate.living": climate(),
  "climate.ac": { entity_id:"climate.ac", state:"heat", attributes:{ friendly_name:"A/C", fan_mode:"auto" } },
  "sensor.temp": { entity_id:"sensor.temp", state:"24.4", attributes:{ unit_of_measurement:"°C" } },
  "binary_sensor.window": { entity_id:"binary_sensor.window", state:"off", attributes:{} },
  "sensor.ac_room": { entity_id:"sensor.ac_room", state:"21.4", attributes:{ unit_of_measurement:"°C" } },
  [SENT]: { entity_id:SENT, state:"23", attributes:{ unit_of_measurement:"°C" } },
  [LAST]: { entity_id:LAST, state:new Date(Date.now() - 42000).toISOString(), attributes:{} },
  [CONFIRMED]: { entity_id:CONFIRMED, state:"on", attributes:{} },
};
const GREE = { id:"gree", name:"Gree iFeel", built_in:true, minimum:1, maximum:50, step:1, temperatures:null, bits:16, checks:0, reports:true, command:null, needs_settings:false, error:null, data:null };
const ALL = { ...GREE, id:"r2", name:"TCL Bedroom", built_in:false, reports:false, needs_settings:true };
const COMMAND_ONLY = { ...ALL, id:"r3", name:"Command only", needs_settings:false };
const IFEEL = { remotes:[GREE], emitters:[{ entity_id:EMITTER, name:"Living room emitter" }], receivers:[], learning:false };
const TWO = { ...IFEEL, remotes:[GREE, ALL, COMMAND_ONLY], emitters:[...IFEEL.emitters, { entity_id:"infrared.bedroom", name:"Bedroom emitter" }] };
const ON = { ifeel_enabled:true, ifeel_remote:"gree", ifeel_emitter:EMITTER };
const room = (options = {}, id = "t1", title = "Living room") => ({ entry_id:id, title, loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.living", ifeel_temperature:SENT, ifeel_last_sent:LAST, ifeel_confirmed:CONFIRMED },
  options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", ac_entity:"climate.ac", ifeel_confirm_mode:"auto", ...options } });

async function open(thermostats, { attributes = {}, ifeel = IFEEL, states = {} } = {}){
  const state = {
    thermostats,
    candidates: {
      window_entity:[{ entity_id:"binary_sensor.window", name:"Window" }], temperature_entity:[{ entity_id:"sensor.temp", name:"Temperature" }],
      heater_entity:[], ac_entity:[{ entity_id:"climate.ac", name:"A/C" }], trv_entities:[], room_owners:[],
      ifeel_confirm:[{ entity_id:"climate.ac", name:"A/C" }, { entity_id:"sensor.ac_room", name:"A/C room temperature" }],
    },
    areas: [], settings: {}, ifeel,
  };
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width:900, height:1500 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(({ states, state }) => {
    window.__patches = [];
    window.__calls = [];
    window.__refuse = null;
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block"; el.style.height = "1500px";
    document.body.appendChild(el);
    el.hass = {
      states, themes:{},
      callApi: async (method, path, body) => {
        if (method === "GET") return JSON.parse(JSON.stringify(state));
        if (method === "PATCH") window.__patches.push(body); else window.__calls.push([method, path.replace("magnolia_thermostat/ifeel/", ""), body ?? null]);
        if (window.__refuse) throw { body:{ message:window.__refuse } };
        return { waiting:false };
      },
      callService: async () => {},
    };
  }, { states:{ ...STATES, "climate.living":climate(attributes), ...states }, state });
  const root = page.locator("magnolia-thermostat-panel");
  await root.locator("#statusCard").waitFor();
  return { browser, page, errors, root, patches: () => page.evaluate(() => window.__patches) };
}
const shot = async (loc, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await loc.screenshot({ path:`${SHOTS}/${name}.png` }); } };

test("checking iFeel shows its tab, fills in the only remote and emitter, and saves them", async () => {
  const { browser, errors, root, patches } = await open([room()]);
  try {
    assert.equal(await root.locator("#tab-ifeel").isVisible(), false);
    await root.locator("#tab-general").click();
    await shot(root.locator("#ifeelRow"), "ifeel-checkbox");
    await root.locator("#f-ifeel_enabled").check();
    await root.locator("#tab-ifeel").click();
    assert.equal(await root.locator("#f-ifeel_remote").inputValue(), "gree");
    assert.equal(await root.locator("#f-ifeel_emitter").inputValue(), EMITTER);
    assert.equal(await root.locator("#p-ifeel_interval").inputValue(), "2");
    assert.equal(await root.locator('[data-act="ifeel-test"]').isDisabled(), true);   // not saved yet
    assert.equal(await root.locator("#f-ifeel_heat_feedback").inputValue(), "tight");
    assert.equal(await root.locator("#f-ifeel_cool_feedback").inputValue(), "exact");
    const hint = await root.locator("#ifeelHint").innerText();
    assert.match(hint, /start at or below 24\.50 °C, eases off above 24\.75 °C and is made to stop at or above 25\.50 °C/);
    await root.locator('[data-act="save"]').click();
    await root.locator("#toastRoot").getByText("Saved").waitFor();
    assert.deepEqual(await patches(), [{ options:{ ifeel_enabled:true, ifeel_remote:"gree", ifeel_emitter:EMITTER } }]);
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
  const { browser, errors, root } = await open([room({ ...ON, ifeel_correction:0.2, ifeel_confirm:"climate.ac" })], { attributes:{ ifeel_temperature:23, ifeel_action:"start" } });
  try {
    await root.locator("#tab-ifeel").click();
    const live = await root.locator("#ifeelLive").innerText();
    assert.match(live, /24\.6 °C \(corrected \+0\.2\)/);
    assert.match(live, /25\.0 °C/);
    assert.match(live, /23\.0 °C/);
    assert.match(live, /Yes/);
    assert.match(live, /4\d s ago/);
    assert.match(live, /Gree iFeel/);
    assert.match(live, /This makes the A\/C heat/);
    await shot(root.locator("#tp-ifeel"), "ifeel-tab");
    await root.locator('#tp-ifeel .sechead [data-help="ifeel"]').click();
    const sheet = root.getByRole("dialog");
    await sheet.waitFor();
    await shot(sheet, "ifeel-help");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

// The panel's drawings must tell what ifeel.py's report() tells: heating, target 25, a step of 1.
test("every iFeel help has a drawing, and the sliders redraw it", async () => {
  const { browser, page, errors, root, patches } = await open([room(ON)]);
  try {
    await root.locator("#tab-ifeel").click();
    const sheet = root.getByRole("dialog");
    const slide = value => sheet.locator("#help-if").evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event("input", { bubbles:true, composed:true })); }, value);
    const keys = await root.locator("#tp-ifeel [data-help]").evaluateAll(els => [...new Set(els.map(e => e.dataset.help))]);
    assert.deepEqual([...keys].sort(), ["ifeel", "ifeel_ac", "ifeel_correction", "ifeel_emitter", "ifeel_interval", "ifeel_reduce", "ifeel_remote", "ifeel_start", "ifeel_stop", "ifeel_test", "in:ifeel_confirm"]);
    for (const key of keys) {
      await root.locator(`#tp-ifeel [data-help="${key}"]`).first().click();
      await sheet.waitFor();
      assert.ok(await sheet.locator(".hfig svg").count() > 0, key);
      assert.doesNotMatch(await sheet.innerHTML(), /NaN|undefined|Infinity/, key);
      if (key === "ifeel") for (const [at, told, does] of [[23, 23, "heats hard"], [24.5, 23, "heats hard"], [24.6, 24, "keeps its power up"], [24.8, 25, "eases off"], [25.4, 25, "eases off"], [25.5, 26, "stops"], [26.4, 27, "stops"]]) {
        await slide(at);
        const text = await sheet.locator("#hfig").textContent();
        assert.ok(text.includes(`told ${told} °C`) && text.includes(does), `${at}: ${text}`);
      }
      if (key === "ifeel_stop") { await slide(1); assert.match(await sheet.locator("#hfig").textContent(), /26/); assert.equal(await sheet.locator("#help-ifv").textContent(), "1 °C"); }
      await sheet.locator('[data-act="sheet-close"]').click();
    }
    assert.equal(await root.locator("#p-ifeel_stop").inputValue(), "0.5");   // trying changes nothing
    assert.deepEqual(await patches(), []);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the live card shows where the room is, with Tight feedback only", async () => {
  const gauge = async (options, attributes) => {
    const { browser, errors, root } = await open([room({ ...ON, ...options })], { attributes });
    try {
      await root.locator("#tab-ifeel").click();
      const svg = root.locator("#ifeelLive .ifgauge svg"), found = await svg.count() ? [await svg.getAttribute("aria-label"), await svg.textContent()] : null;
      assert.deepEqual(errors, []);
      return found;
    } finally { await browser.close(); }
  };
  const [heat, corrected, exact, cool, none] = await Promise.all([gauge({}), gauge({ ifeel_correction:-0.5 }), gauge({ ifeel_heat_feedback:"exact" }),
    gauge({ ifeel_cool_feedback:"tight" }, { ac_mode:"cool", current_temperature:27.6 }), gauge({}, { current_temperature:null })]);
  assert.equal(heat[0], "Target 25 °C, room 24.4 °C");
  assert.match(heat[1], /24\.5/);
  assert.equal(corrected[0], "Target 25 °C, room 23.9 °C");
  assert.equal(exact, null);
  assert.equal(cool[0], "Target 27 °C, room 27.6 °C");
  assert.match(cool[1], /27\.25/);   // mirrored: it reduces power above the target
  assert.equal(none, null);
});

test("it says why nothing is sent", async () => {
  const down = { [SENT]:{ entity_id:SENT, state:"unavailable", attributes:{} } }, off = { [SENT]:{ entity_id:SENT, state:"21", attributes:{ not_sent_because:"the A/C is off" } } };
  for (const [action, states, text] of [["no_sender", down, /Emitter unavailable[\s\S]*the IR emitter is unavailable/], ["idle", off, /21\.0 °C, waiting[\s\S]*Nothing is sent now: the A\/C is off/], ["idle", {}, /isn\u2019t running the A\/C\. The last temperature is repeated for 5 minutes at most/]]) {
    const { browser, root } = await open([room(ON)], { attributes:{ ifeel_temperature:null, ifeel_action:action }, states });
    try {
      await root.locator("#tab-ifeel").click();
      assert.match(await root.locator("#ifeelLive").innerText(), text);
    } finally { await browser.close(); }
  }
});

test("the remote, the emitter, the confirmation and the interval are set on the tab", async () => {
  const { browser, page, errors, root, patches } = await open([room()], { ifeel:TWO });
  try {
    await root.locator("#tab-general").click();
    await root.locator("#f-ifeel_enabled").check();
    assert.match(await root.locator("#h-ifeel_enabled").innerText(), /Choose the remote and the IR emitter/);   // there are two of each
    await root.locator("#tab-ifeel").click();
    assert.match(await root.locator("#h-ifeel_remote").innerText(), /Choose a remote/);
    assert.equal(await root.locator('[data-act="save"]').isDisabled(), true);
    assert.deepEqual(await root.locator("#f-ifeel_remote option").allInnerTexts(), ["Choose a remote", "Gree iFeel (built in)", "TCL Bedroom"]);   // not the one without a room temperature
    await root.locator("#f-ifeel_remote").selectOption("r2");
    assert.match(await root.locator("#h-ifeel_remote").innerText(), /read from this room\u2019s A\/C/);
    await root.locator("#f-ifeel_emitter").selectOption("infrared.bedroom");
    await root.locator("#f-ifeel_confirm_mode").selectOption("custom");
    await root.locator("#in-ifeel_confirm").fill("room temp");
    await root.locator(".sugg li").first().click();
    assert.match(await root.locator("#h-ifeel_confirm").innerText(), /shows 21\.4 °C now/);
    await root.locator("#p-ifeel_interval").fill("2.5");
    assert.match(await root.locator("#h-ifeel_interval").innerText(), /Whole numbers, between 1 and 9/);
    await root.locator("#p-ifeel_interval").fill("3");
    await shot(page, "ifeel-settings");
    await root.locator('[data-act="save"]').click();
    await root.locator("#toastRoot").getByText("Saved").waitFor();
    assert.deepEqual(await patches(), [{ options:{ ifeel_confirm:"sensor.ac_room", ifeel_confirm_mode:"custom", ifeel_interval:3, ifeel_enabled:true, ifeel_remote:"r2", ifeel_emitter:"infrared.bedroom" } }]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a test temperature is sent and stopped, and a refusal is shown", async () => {
  const { browser, page, errors, root } = await open([room(ON)]);
  try {
    await root.locator("#tab-ifeel").click();
    await root.locator("#f-ifeel_test").fill("18");
    await root.locator('[data-act="ifeel-test"]').click();
    await root.locator("#toastRoot").getByText("Sent 18 °C").waitFor();
    assert.equal(await root.locator("#f-ifeel_test").inputValue(), "18");
    await root.locator('[data-act="ifeel-test-stop"]').click();
    await root.locator("#toastRoot").getByText("Stopped").waitFor();
    assert.deepEqual(await page.evaluate(() => window.__calls), [["POST", "test/t1", { temperature:18 }], ["DELETE", "test/t1", null]]);
    await page.evaluate(() => { window.__refuse = "The IR emitter is unavailable"; });
    await root.locator('[data-act="ifeel-test"]').click();
    await root.locator(".banner").getByText("The IR emitter is unavailable").waitFor();
    await root.locator("#f-ifeel_remote").selectOption("");
    assert.equal(await root.locator('[data-act="ifeel-test"]').isDisabled(), true);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a deleted remote has to be replaced", async () => {
  const { browser, root } = await open([room({ ...ON, ifeel_remote:"gone" })]);
  try {
    await root.locator("#tab-ifeel").click();
    assert.match(await root.locator("#h-ifeel_remote").innerText(), /was deleted/);
    assert.match(await root.locator("#ifeelLive").innerText(), /Deleted/);
  } finally { await browser.close(); }
});

test("wrong values are refused, with a dot on the tab", async () => {
  const { browser, root } = await open([room(ON), room(ON, "t2", "Office")]);
  try {
    await root.locator("#tab-ifeel").click();
    assert.match(await root.locator("#h-ifeel_emitter").innerText(), /Office already sends this kind of report/);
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

test("automatic confirmation inherits the A/C and does not save a duplicate", async () => {
  const { browser, root, errors, patches } = await open([room(ON)]);
  try {
    await root.locator("#tab-ifeel").click();
    assert.equal(await root.locator("#f-ifeel_confirm_mode").inputValue(), "auto");
    assert.equal(await root.locator("#in-ifeel_confirm").isVisible(), false);
    assert.match(await root.locator("#h-ifeel_confirm").innerText(), /Inherited from Inputs.*climate.ac/);
    await root.locator("#f-ifeel_confirm_mode").selectOption("disabled");
    assert.match(await root.locator("#h-ifeel_confirm").innerText(), /without confirmation/);
    await root.locator('[data-act="save"]').click();
    await root.locator("#toastRoot").getByText("Saved").waitFor();
    assert.deepEqual(await patches(), [{ options:{ ifeel_confirm_mode:"disabled" } }]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
