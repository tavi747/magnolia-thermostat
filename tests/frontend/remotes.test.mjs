// The iFeel remotes tab of the Settings screen: the list, a remote's page, the import and the learning wizard.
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

const GREE = { id:"gree", name:"Gree iFeel", built_in:true, minimum:1, maximum:50, step:1, temperatures:null, bits:16, checks:0, reports:true, command:null, needs_settings:false, error:null, data:null };
const COMMAND = { temperatures:Array.from({ length:16 }, (_, i) => i + 16), modes:["heat", "cool"], fans:["medium", "low"], ifeel:true, parts:6, bits:201, unknown:150,
  fields:[{ what:"set", where:"part 1, bits 9–12" }, { what:"ifeel", where:"part 2, bit 11" }, { what:"mode", where:"part 1, bits 1–4" }, { what:"fan", where:"part 1, bits 5–6" }, { what:"checksum", where:"part 2, bits 25–32" }] };
const TCL = { ...GREE, id:"r1", name:"TCL Elite", built_in:false, bits:32, checks:1, command:COMMAND, data:{ format:1, name:"TCL Elite" } };
const ALL = { ...TCL, id:"r2", name:"TCL Bedroom", bits:0, checks:0, reports:false, needs_settings:true, command:{ ...COMMAND, room:true } };
const IFEEL = {
  remotes:[GREE, TCL], learning:false,
  emitters:[{ entity_id:"infrared.living", name:"Living room emitter" }, { entity_id:"infrared.bedroom", name:"Bedroom emitter" }],
  receivers:[{ entity_id:"infrared.ear", name:"Living room receiver" }],
};
const room = (options = {}, id = "t1", title = "Living room") => ({ entry_id:id, title, loaded:true, area_id:null, device_id:null, entities:{ climate:"climate.living" },
  options:{ window_entity:"binary_sensor.window", temperature_entity:"sensor.temp", ac_entity:"climate.ac", ifeel_enabled:true, ifeel_remote:"gree", ifeel_emitter:"infrared.living", ...options } });
const shown = (set, at = null, mode = "heat", fan = "medium") => ({ set, ifeel:at !== null, mode, fan, room:at });
const LEARN = { step:"set", problem:null, suspect:null, receiver:"infrared.ear", heard:0, readable:0, last_heard:null, read:null, known:null, shown:shown(null),
  presses:[], needed:5, total:5, can_use_table:false, skipped:false, can_skip_report:false, reads_set:false, heard_set:null, command:null, profile:null };
const SETS = [22, 23, 24, 25, 26].map((t, i) => ({ id:i + 1, step:"set", ...shown(t) }));
const ON = [27, 28, 29].map((t, i) => ({ id:i + 6, step:"ifeel", ...shown(t, 21) }));
const PROFILE = { minimum:1, maximum:50, step:1, temperatures:null, bits:16, checks:0, reports:true };
const READS = { can_skip_report:true, reads_set:true, command:COMMAND };

async function open({ ifeel = {}, learn = null, size = { width:1100, height:1250 }, title = "Living room" } = {}){
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:size, deviceScaleFactor: SHOTS ? 1.5 : 1 });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content: PANEL });
  await page.evaluate(({ state, learn }) => {
    Object.assign(window, { __calls:[], __state:state, __learn:learn || { step:null }, __answers:{} });   // "POST learn" -> an error message, or a value
    const el = document.createElement("magnolia-thermostat-panel");
    el.style.display = "block";
    document.body.appendChild(el);
    const copy = x => JSON.parse(JSON.stringify(x));
    el.hass = {
      themes:{}, callService: async () => {},
      states:{ "climate.living":{ entity_id:"climate.living", state:"heat", attributes:{ temperature:22, current_temperature:21, hvac_modes:["heat", "off"] } } },
      callApi: async (method, path, body) => {
        path = path.replace("magnolia_thermostat/", "").replace("ifeel/", "");
        if (method === "GET") return copy(path === "state" ? window.__state : window.__learn);
        window.__calls.push(body === undefined ? [method, path] : [method, path, body]);
        const a = window.__answers[`${method} ${path}`];
        if (typeof a === "string") throw { body:{ message:a } };
        if (method === "DELETE" && path === "learn") window.__learn = { step:null };
        return copy(a ?? (path.startsWith("learn") ? window.__learn : {}));
      },
    };
  }, { state:{ thermostats:[room({}, "t1", title)], candidates:{}, areas:[], settings:{ ac_heat_below:20, ac_cool_above:18 }, ifeel:{ ...IFEEL, ...ifeel } }, learn });
  const root = page.locator("magnolia-thermostat-panel");
  await root.locator("#railList .dev").first().waitFor();
  await root.locator("#settingsBtn").click();
  await root.locator("#tab-remotes").click();
  return { browser, page, errors, root, tab:root.locator("#tp-remotes"), calls: () => page.evaluate(() => window.__calls),
    // The wizard's next state, as the answer to a request and for the polls after it.
    step: (action, state) => page.evaluate(([a, s]) => { window.__answers["POST " + a] = window.__learn = s; }, [action, state]) };
}
const shot = async (page, name) => { if (SHOTS) { mkdirSync(SHOTS, { recursive:true }); await page.waitForTimeout(350); await page.screenshot({ path:`${SHOTS}/${name}.png` }); } };
const it = (name, options, run) => test(name, async () => {
  const ui = await open(options);
  try { await run(ui); assert.deepEqual(ui.errors, []); } finally { await ui.browser.close(); }
});
// Something is heard, as the page's next poll tells it.
const hear = (page, more = {}) => page.evaluate(m => { window.__learn = { ...window.__learn, heard:1, readable:1, last_heard:new Date().toISOString(), ...m }; }, more);

it("lists the remotes, and who uses them", { ifeel:{ remotes:[GREE, TCL, ALL, { ...TCL, id:"r4", name:"Broken", error:"no segments" }] } }, async ({ page, root, tab }) => {
  const list = await tab.innerText();
  assert.match(list, /Gree iFeel\s+Built in · used by 1 thermostat/);
  assert.match(list, /TCL Elite\s+Learned · not used/);
  assert.match(list, /Broken\s+Can\u2019t be used/);
  await shot(page, "remotes-list");
  await tab.locator('[data-act="r-open"][data-id="gree"]').click();
  assert.equal(await tab.locator('[data-act="r-ask-delete"], #r-name').count(), 0);   // built in
  await shot(page, "remotes-built-in");
  await tab.locator('[data-act="r-list"]').click();
  await tab.locator('[data-act="r-open"][data-id="r2"]').click();
  assert.match(await tab.locator(".facts").first().innerText(), /Sent together with all settings/);
  await tab.locator('[data-act="r-list"]').click();
  await tab.locator('[data-act="r-open"][data-id="gree"]').click();
  await tab.locator('[data-act="r-room"]').click();
  assert.equal(await root.locator("#tp-ifeel").isVisible(), true);
  await root.locator('#h-ifeel_remote [data-act="remotes"]').click();   // and back, from the thermostat
  await tab.locator('[data-act="r-learn"]').waitFor();
});

it("renames a remote, keeping what is typed when it is refused", {}, async ({ page, root, tab, calls }) => {
  await tab.locator('[data-act="r-open"][data-id="r1"]').click();
  assert.equal(await tab.locator("#r-save").isDisabled(), true);
  await shot(page, "remotes-learned");
  await tab.locator("#r-name").fill("TCL");
  await page.evaluate(() => { window.__answers["PATCH remotes/r1"] = "It no longer exists"; });
  await tab.locator("#r-save").click();
  await root.locator(".banner").getByText("It no longer exists").waitFor();
  assert.equal(await tab.locator("#r-name").inputValue(), "TCL");
  await page.evaluate(() => { window.__answers = {}; window.__state.ifeel.remotes[1].name = "TCL"; });
  await tab.locator("#r-save").click();
  await root.locator("#toastRoot").getByText("Remote saved").waitFor();
  assert.equal(await tab.locator("#r-title").innerText(), "TCL");
  assert.equal(await tab.locator("#r-save").isDisabled(), true);
  assert.deepEqual(await calls(), [["PATCH", "remotes/r1", { name:"TCL" }], ["PATCH", "remotes/r1", { name:"TCL" }]]);
});

it("deletes a remote after asking", {}, async ({ page, root, tab, calls }) => {
  await tab.locator('[data-act="r-open"][data-id="r1"]').click();
  await tab.locator('[data-act="r-ask-delete"]').click();
  assert.match(await root.locator(".sheet").innerText(), /Delete TCL Elite\?/);
  assert.deepEqual(await calls(), []);
  await page.evaluate(() => { window.__state.ifeel.remotes.pop(); });
  await root.locator('[data-act="r-do-delete"]').click();
  await root.locator("#toastRoot").getByText("Remote deleted").waitFor();
  assert.equal(await tab.locator(".rrow").count(), 1);
  assert.deepEqual(await calls(), [["DELETE", "remotes/r1"]]);
});

it("does not delete a remote that is in use", { ifeel:{ remotes:[{ ...TCL, id:"gree" }] } }, async ({ root, tab }) => {
  await tab.locator('[data-act="r-open"]').click();
  await tab.locator('[data-act="r-ask-delete"]').click();
  await root.locator(".banner").getByText("It is used by Living room").waitFor();
  assert.equal(await root.locator(".sheet").count(), 0);
});

it("imports a remote", {}, async ({ page, root, tab, calls }) => {
  await tab.locator('[data-act="r-import"]').click();
  assert.equal(await tab.locator("#r-go").isDisabled(), true);
  await tab.locator("#r-data").fill('{"format":1}');
  await shot(page, "remotes-import");
  await page.evaluate(() => { window.__answers["POST remotes"] = "This is not a valid remote: no segments"; });
  await tab.locator("#r-go").click();
  await root.locator(".banner").getByText("not a valid remote").waitFor();
  assert.equal(await tab.locator("#r-data").inputValue(), '{"format":1}');
  await page.evaluate(() => { window.__answers["POST remotes"] = { id:"r1" }; });
  await tab.locator("#r-go").click();
  await root.locator("#toastRoot").getByText("Remote imported").waitFor();
  assert.equal(await tab.locator("#r-title").innerText(), "TCL Elite");
  assert.deepEqual((await calls()).at(-1), ["POST", "remotes", { data:'{"format":1}', name:"" }]);
});

it("sends a command by hand", { ifeel:{ remotes:[ALL] } }, async ({ root, tab, calls }) => {
  await tab.locator('[data-act="r-open"]').click();
  await tab.locator("#rc-mode").selectOption("cool");
  await tab.locator("#rc-ifeel").selectOption("on");
  await tab.locator("#rc-room").fill("25");
  await tab.locator('[data-act="r-send"]').click();
  await root.locator("#toastRoot").getByText("Command sent").waitFor();
  assert.equal(await tab.locator("#rc-mode").inputValue(), "cool");   // kept
  assert.deepEqual(await calls(), [["POST", "remotes/r2/send", { emitter:"infrared.living", mode:"cool", fan:"medium", set:22, ifeel:true, room:25 }]]);
});

it("learns a remote from start to end", {}, async ({ page, root, tab, calls, step }) => {
  const keep = tab.locator("#rl-go");
  await tab.locator('[data-act="r-learn"]').click();
  assert.equal(await keep.isDisabled(), true);   // no mode and fan yet
  assert.match(await tab.innerText(), /If the remote shows °F, set it to °C while learning, because the temperatures are entered in °C/);
  await tab.locator("#rl-mode").selectOption("heat");
  await tab.locator("#rl-fan").selectOption("medium");
  await shot(page, "learn-1-prepare");
  await step("learn", LEARN);
  await keep.click();
  await tab.locator("#rl-set").fill("22");
  assert.equal(await keep.isDisabled(), true);   // nothing heard
  // Heard while the user types: the field keeps its text.
  await hear(page, { heard:2, readable:2 });
  await tab.locator(".heard").getByText("Heard 2 signals").waitFor();
  assert.equal(await tab.locator("#rl-set").inputValue(), "22");
  await step("learn/capture", { ...LEARN, presses:SETS.slice(0, 2), needed:3, shown:shown(23) });
  await keep.click();
  await tab.getByText("3 more to go").waitFor();
  assert.equal(await tab.locator("#rl-set").inputValue(), "24");   // one further
  assert.equal(await tab.locator(".tchip").count(), 2);
  await shot(page, "learn-2-set");
  // Leaving and coming back goes on where it was.
  await tab.locator('[data-act="r-list"]').click();
  await tab.locator('[data-act="r-learn"]').getByText("Set temperature: 2 of 5").click();
  await step("learn/forget", { ...LEARN, presses:SETS.slice(1, 2), needed:4, shown:shown(23) });
  await tab.locator(".tchip .cx").first().click();
  await tab.getByText("4 more to go").waitFor();
  await hear(page);
  await tab.locator(".heard").getByText("Heard 1 signal").waitFor();
  await step("learn/capture", { ...LEARN, step:"ifeel", presses:SETS, needed:3, total:3, shown:shown(26), ...READS });
  await tab.locator("#rl-set").press("Enter");
  await tab.getByText("Turn iFeel on").waitFor();
  assert.equal(await tab.locator("#rl-set").count(), 0);   // read from the signal
  assert.equal(await tab.locator("#rl-room").isVisible(), false);
  await hear(page, { heard_set:27 });
  await tab.locator(".heard").getByText("set to 27 °C").waitFor();
  await shot(page, "learn-3-ifeel");
  await step("learn/capture", { ...LEARN, step:"room", presses:[...SETS, ...ON], needed:0, total:0, shown:shown(29, 21), ...READS });
  await keep.click();
  await tab.getByText("Hold the remote in your hand").waitFor();
  await hear(page, { heard_set:30 });
  await tab.locator(".heard").getByText("set to 30 °C").waitFor();
  const presses = [...SETS, ...ON, { id:9, step:"room", ...shown(30, 24) }];
  const options = { ...LEARN, step:"options", presses, needed:0, total:0, shown:shown(30, 24), command:COMMAND, profile:PROFILE };
  await step("learn/capture", options);
  await keep.click();
  await tab.getByText("are decoded").waitFor();
  await hear(page);
  await tab.locator(".heard").getByText("isn\u2019t known yet").waitFor();
  await tab.locator("#rl-mode").selectOption("cool");
  await step("learn/capture", { ...options, presses:[...presses, { id:10, step:"options", ...shown(null, 24, "cool") }], shown:shown(30, 24, "cool") });
  await keep.click();
  await tab.locator(".tchip").getByText("Cool · medium").waitFor();
  await shot(page, "learn-5-options");
  await step("learn/go", { ...options, step:"done" });
  await tab.locator('[data-act="learn-go"][data-step="done"]').click();
  await tab.getByText("It works.").waitFor();
  await hear(page, { read:shown(19, 24, "cool", "low") });
  await tab.locator(".heard").getByText("Cool · 19 °C · fan low · iFeel on · room 24 °C").waitFor();
  await tab.locator('[data-act="learn-try"]').click();
  await root.locator("#toastRoot").getByText("Sent 30 °C").waitFor();
  await tab.locator("#rc-mode").selectOption("cool");
  await tab.locator('[data-act="learn-try-command"]').click();
  await root.locator("#toastRoot").getByText("Command sent").waitFor();
  await tab.locator("#rl-name").fill("TCL Elite");
  await shot(page, "learn-6-save");
  await page.evaluate(() => { window.__answers["POST learn/save"] = { id:"r1" }; window.__learn = { step:null }; });
  await keep.click();
  await root.locator("#toastRoot").getByText("Choose it on a thermostat\u2019s iFeel tab").waitFor();
  assert.equal(await tab.locator("#r-title").innerText(), "TCL Elite");
  assert.deepEqual(await calls(), [
    ["POST", "learn", { receiver:"infrared.ear", mode:"heat", fan:"medium" }], ["POST", "learn/capture", { step:"set", set:22 }], ["POST", "learn/forget", { id:1 }],
    ["POST", "learn/capture", { step:"set", set:24 }], ["POST", "learn/capture", { step:"ifeel", room:null }], ["POST", "learn/capture", { step:"room", room:null }],
    ["POST", "learn/capture", { step:"options", mode:"cool", fan:"medium" }], ["POST", "learn/go", { step:"done" }],
    ["POST", "learn/try", { emitter:"infrared.living", temperature:30 }],
    ["POST", "learn/try_command", { emitter:"infrared.living", mode:"cool", fan:"medium", set:22, ifeel:false }], ["POST", "learn/save", { name:"TCL Elite" }],
  ]);
});

const KNOWN = { ...LEARN, step:"ifeel", presses:SETS, shown:shown(26), heard:1, readable:1, last_heard:new Date().toISOString(), known:{ name:"Gree iFeel", temperature:23 } };
it("says when a remote is already known", { ifeel:{ learning:true }, learn:KNOWN }, async ({ tab }) => {
  await tab.locator('[data-act="r-learn"]').click();
  await tab.locator("#heard").getByText("This is already known").waitFor();
});

const SKIPPED = { ...LEARN, step:"options", presses:SETS, needed:0, total:0, shown:shown(26), command:{ ...COMMAND, ifeel:false, linked:false, some_fans:{ dry:["auto"] } }, profile:{ ...PROFILE, reports:false } };
it("learns only the command", { ifeel:{ learning:true }, learn:{ ...LEARN, step:"ifeel", presses:SETS, needed:3, total:3, shown:shown(26), ...READS } }, async ({ page, tab, step }) => {
  await tab.locator('[data-act="r-learn"]').click();
  await step("learn/skip_report", SKIPPED);
  await tab.getByText("Skip iFeel and room temperature").click();
  await tab.getByText("Not every combination is known yet.").waitFor();
  assert.match(await tab.locator(".facts").innerText(), /Only with fan auto/);
  await step("learn/go", { ...SKIPPED, step:"done", heard:1, readable:1, last_heard:new Date().toISOString(), heard_skipped_ifeel:true });
  await tab.locator('[data-act="learn-go"][data-step="done"]').click();
  await tab.locator("#heard").getByText("You skipped iFeel").waitFor();
  assert.equal(await tab.locator("#rl-go").isDisabled(), true);
  await shot(page, "learn-command-only");
});

const RANGE = { ...LEARN, problem:"range", presses:SETS, needed:0, shown:shown(22), wanted_set:24, command:{ ...COMMAND, temperatures:[16, 17, 18, 19, 20, 21, 22, 23] } };
it("asks for the one set temperature that is missing", { ifeel:{ learning:true }, learn:RANGE }, async ({ tab, calls, step }) => {
  await tab.locator('[data-act="r-learn"]').click();
  await tab.getByText("One more press, please: 24 °C.").waitFor();
  assert.equal(await tab.locator("#rl-set").inputValue(), "24");
  await step("learn/accept_range", { ...RANGE, step:"ifeel", problem:null, needed:3, total:3, wanted_set:null, ...READS });
  await tab.getByText("Go on with 16 to 23 °C only").click();
  await tab.getByText("Turn iFeel on").waitFor();
  assert.deepEqual((await calls()).at(-1), ["POST", "learn/accept_range", {}]);
});

const FAILED = { ...LEARN, problem:"no_rule", presses:SETS, suspect:3, needed:0, shown:shown(26), can_use_table:true };
it("points at the wrong press, shows the captures, and ends after asking", { ifeel:{ learning:true }, learn:FAILED }, async ({ page, root, tab, calls }) => {
  await tab.locator('[data-act="r-learn"]').click();
  await tab.getByText("Use only the captured temperatures").waitFor();
  assert.equal(await tab.locator(".tchip[data-bad]").innerText(), "24 °C");
  await shot(page, "learn-no-rule");
  await page.evaluate(() => { window.__answers["POST learn/captures"] = { captures:{ presses:[1] } }; });
  await tab.locator('[data-act="learn-captures"]').click();
  assert.equal(await root.locator("#capt").inputValue(), '{"presses":[1]}');
  await root.locator(".sheet").press("Escape");
  await tab.locator('[data-act="learn-ask-end"]').click();
  await root.locator('[data-act="learn-end"]').click();
  await tab.locator('[data-act="learn-start"]').waitFor();
  assert.deepEqual((await calls()).at(-1), ["DELETE", "learn"]);
});

it("says when the session has ended elsewhere", { ifeel:{ learning:true }, learn:LEARN }, async ({ page, root, tab }) => {
  await tab.locator('[data-act="r-learn"]').click();
  await page.evaluate(() => { window.__learn = { step:null }; });
  await root.locator(".banner").getByText("has ended").waitFor();
  await tab.locator('[data-act="learn-start"]').waitFor();
});

const INSIDE = { ...LEARN, step:"room", problem:"inside", presses:[...SETS, ...ON], needed:0, total:0, shown:shown(29, 21), command:COMMAND, can_skip_report:true, reads_set:true, room_inside:21 };
it("works on a phone", { ifeel:{ learning:true }, learn:INSIDE, size:{ width:390, height:844 } }, async ({ page, root, tab }) => {
  const overflows = () => root.locator("#dscroll").evaluate(e => e.scrollWidth > e.clientWidth);
  await shot(page, "phone-remotes");
  assert.equal(await overflows(), false);
  await tab.locator('[data-act="r-learn"]').click();
  await tab.getByText("it was found: 21 °C").waitFor();
  assert.equal(await root.locator("#tab-remotes").evaluate(e => e.getBoundingClientRect().right <= innerWidth), true);   // the tab bar follows
  assert.equal(await tab.locator('[data-do="skip_report"]').innerText(), "Go on without it");
  await shot(page, "phone-learn");
  assert.equal(await overflows(), false);
  // The page's back button goes up one level first.
  await root.locator('#dhead [data-act="back"]').click();
  await tab.locator('[data-act="r-import"]').waitFor();
  assert.equal(await root.locator("#stage").getAttribute("data-screen"), "detail");
  await root.locator('#dhead [data-act="back"]').click();
  assert.equal(await root.locator("#stage").getAttribute("data-screen"), "list");
});

const BAD = "<img src=x onerror=window.__bad=1>";
it("shows hostile names as text", { title:BAD, ifeel:{ remotes:[{ ...TCL, id:"gree", name:BAD }] } }, async ({ page, root, tab }) => {
  await tab.locator('[data-act="r-open"]').click();
  await tab.locator('[data-act="r-ask-delete"]').click();
  await root.locator(".banner").waitFor();
  assert.equal(await root.locator("img").count(), 0);
  await tab.locator('[data-act="r-room"]').click();
  await root.locator("#f-ifeel_remote").waitFor();
  assert.equal(await root.locator("img").count(), 0);
  assert.equal(await page.evaluate(() => window.__bad), undefined);
});
