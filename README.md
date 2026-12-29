# Magnolia Thermostat

A Home Assistant custom integration that creates a virtual thermostat for each room. The thermostat drives the room's underfloor heating relay, its A/C, its radiator valves (TRVs), or any of them together, based on a master switch, the physical thermostat, a window sensor, the room temperature and (for the A/C) the outdoor temperature.

Each room is set up from the UI and becomes its own **device**, so you can put it in an area and show it with the standard thermostat card.

<img src="docs/images/panel-status.png" alt="The Thermostats page: the rooms on the left, the living room's status on the right">

## How it controls the relay

The relay is turned **on** only when all of these are true:

- the room temperature sensor has a numeric value
- heating is allowed: its master heating switch (`input_boolean`) is on. Without one, Settings decide (see [Heating and cooling allowed](#heating-and-cooling-allowed))
- the thermostat is in **Heat** or **Auto** mode, and **Underfloor heating** is on for it
- the physical thermostat's binary sensor is on (it is calling for heat), when one is set
- the window is closed, or was opened less than the grace time ago (default 60 s)
- there is heat demand

**When the master switch is not on**, the relay is switched off at once, and switched off again if anything turns it on, so it never stays on while the master is off. All settings can still be changed meanwhile.

**Heat demand** uses hysteresis around the target temperature:

- it turns on when the temperature is at or below `target - deviation`
- it turns off when the temperature is at or above `target + deviation`
- in between, it keeps its last value

<img src="docs/images/help-deviation.png" alt="The help for the deviation: the room temperature swinging between the two thresholds" width="420">

The last value is saved and restored when Home Assistant restarts.

The relay is switched only when its current state is `on` or `off` and differs from the desired state. A relay that is unavailable is left alone. When you give a thermostat another relay, or delete the thermostat, the old relay is switched off if it is on.

The thermostat re-evaluates whenever one of its inputs changes, when the window grace time ends, and every minute as a safety net.

## How it controls the A/C

A thermostat can also drive an A/C: any Home Assistant `climate` entity that heats and cools. A room can have the underfloor relay, the A/C, or both. Three switches on each thermostat (on its page under **Devices**, or the switch entities) choose what it may use:

- **Underfloor heating**: heat with the relay.
- **A/C heating**: heat with the A/C.
- **A/C cooling**: cool with the A/C.

For example, to heat the living room with the A/C only, turn off **Underfloor heating** for it.

<img src="docs/images/panel-devices.png" alt="The Devices section of a thermostat: Underfloor heating, A/C heating, A/C cooling, Radiator valves, A/C control and iFeel" width="560">

The thermostat's modes follow its devices: **Heat** when it can heat, **Cool** when it can cool, and **Auto** when it can do both. When the schedule turns a thermostat on, it uses Auto if it has it, else Heat (or Cool).

**A/C control.** Each thermostat with an A/C has an **A/C control** setting (on its page under **Devices**, or the `select.<name>_a_c_control` entity):

- **A/C regulates itself** (default, best for inverter A/Cs): while the thermostat may use it, the A/C stays on and the thermostat only sets its mode (heat or cool), setpoint and fan. The A/C holds the temperature with its own sensor. It is switched off only when the thermostat is off, the window is open, the master switch is off (for heating), or the outdoor temperature rules out its mode. In Auto, the A/C changes between heating and cooling only when the room crosses a threshold (below target − deviation: heat; above the cooling target + deviation: cool), and otherwise keeps its mode.
- **On/off by room sensor**: the room sensor switches the A/C on and off with the heat and cool demand, like the underfloor relay. The rest of this section describes when.

**Heating.** The A/C heats on the same heat demand as the relay, while the master heating switch is on, the window allows it, and the thermostat is in Heat or Auto. It doesn't wait for the physical thermostat's request.

**Cooling.** Cooling has its own hysteresis around a cooling target. In Cool mode that is the target itself. In Auto it is the target plus the **cooling offset** (default 2 °C), so heating and cooling never chase each other: with a target of 22 °C and a deviation of 0.3 °C, the A/C cools from 24.3 °C down to 23.7 °C. Cooling ignores the master *heating* switch, but stops while the window is open, and while the **master cool switch** (see [Setup](#setup)) is off.

**Auto: heating or cooling.** In Auto the thermostat picks the A/C's mode from the room temperature (below the target: heat; above target + offset: cool) and the outdoor temperature. The outdoor sensor is set in **Settings → General**, its two limits in **Settings → A/C**:

- the A/C starts **heating** only while it is colder outside than **A/C heats when outside is below** (default 20 °C)
- it starts **cooling** only while it is warmer outside than **A/C cools when outside is above** (default 18 °C)

Once running, the A/C keeps going until the room is comfortable, even if the outdoor reading crosses the limit. One rule is absolute: while it is colder outside than the heating limit, there is no cool demand and the A/C never cools, in any mode, and an A/C that is cooling is stopped. A **fallback outdoor sensor** (**Weather service temperature** in **Settings → General**, optional; for example a temperature sensor from a weather service) is used while the outdoor sensor has no reading. While neither has one (for example right after a restart), the last reading is used: it is kept across restarts. With no reading at all, the A/C may heat but never cools. Without an outdoor sensor, the room temperature alone decides. With no heating or cooling demand, an A/C that regulates itself starts in heat (it idles above the target); it starts cooling only on a cool demand. If an A/C goes to cool on its own (some do, for example after a restart) or by hand while cooling isn't allowed (colder outside than the heating limit, no outdoor reading yet, or the master cool switch off), the thermostat switches it back to heat when the room may be heated, or off otherwise, after its minimum run time; a mode the A/C leaves again is sent again at once. The underfloor heating doesn't look at the outdoor temperature, except to know whether heating is allowed when it has no master switch (see [Heating and cooling allowed](#heating-and-cooling-allowed)).

<img src="docs/images/help-outdoor-limits.png" alt="The help for the outdoor limits: when the A/C may heat and when it may cool" width="420">

**Average outdoor temperature.** With **Use average temperature** ticked (**Settings → General**), the outdoor limits are compared with the average outdoor temperature over the last **Number of days to record** (1–30, default 3) instead of the reading of the moment, so a warm winter afternoon doesn't switch the A/C to cooling. The own outdoor sensor counts first, and the weather service (the fallback sensor) while it has no reading; time with neither is left out. Each reading counts for as long as it lasted. The average starts from Home Assistant's recorder history, so it is right at once, also after a restart; the recorder keeps 10 days by default (`purge_keep_days`), and a longer average fills in as days pass. Until there is any reading, the reading of the moment decides. The average shows on each A/C room's status page and as the card field `outdoor_average` ("6.4 °C / 3 days").

**Compressor protection.** Two settings keep the A/C's compressor from short cycling:

- **A/C minimum run time** (default 2 minutes, from 1 to 5): once the A/C runs, the thermostat switches it off no sooner than this after it started (or last changed mode), even when the window opens or the thermostat is turned off. If the room needs the A/C again meanwhile, it simply keeps running. The Thermostats page shows *A/C: heat · stops 14:05* while it waits.
- **A/C restart delay** (default 5 minutes, from 2 to 60): after the A/C goes off, whether the thermostat stopped it or it was switched off by hand, the thermostat starts it again no sooner than this after it went off. When the window closes 2 minutes after the A/C stopped, the A/C starts 3 minutes later on its own. The Thermostats page shows *A/C: off · restarts 14:05*, and the dashboard card counts down to it.
- **Open window**: the A/C never starts while the window is open, even within its grace time, since a start would commit it to its minimum run time with the window open. An A/C that is already running keeps going through the grace time, then stops (after its minimum run time). It starts again once the window is closed and the restart delay is over.

On the thermostat's **Hysteresis** tab, the **?** after the temperature summary (shown when the room has an A/C) opens a timeline of how the window grace time, the minimum run time and the restart delay combine, with the room's own values.

After Home Assistant restarts, the A/C counts as having just started or stopped.

**Pause between A/C commands.** Cloud integrations such as Gree and TCL can miss commands sent back to back. When a period starts, the thermostat sends the A/C's mode, setpoint, fan and panel light one at a time, **Pause between A/C commands** apart (**Settings → A/C**, default 10 seconds, from 0 to 20; 0 sends them without a pause). It then checks that the A/C reports the setpoint, fan and light it was sent, and sends a missing one again, checking every 2 minutes, up to 5 times. Once the A/C reports it, a change made on the A/C's remote is left alone until the next period.

**Wait after a restart.** After Home Assistant restarts, A/C integrations can take a while to report their units correctly. For **Wait after a restart** (**Settings → A/C**, default 2 minutes, from 0 to 5; 0 turns it off), counted from when Home Assistant has started, the thermostat sends no command to any A/C or its panel light. After the wait, it also waits until the A/C's integration has fully loaded and the A/C reports a state. A panel light that isn't available yet doesn't hold the A/C: it gets its state once it is. Then it compares the A/C's mode, setpoint, fan and light with the period in effect and sends only what differs; if the A/C changes a setting on its own after a mode change, the 2-minute check corrects it. The underfloor heating isn't held. Reloading the integration doesn't start the wait.

**iFeel.** An A/C measures the air at its own unit, often high on the wall. Many have *iFeel* (also *I Feel* or *Follow me*): they work with a temperature they are sent instead. With **iFeel** ticked (on the thermostat's page under **Devices**, only for an A/C that regulates itself), an **iFeel** tab appears, and the thermostat tells the A/C a temperature while it runs it. It works the temperature out every minute and sends it by infrared, the way the A/C's own remote does, so it needs an infrared emitter in Home Assistant (an `infrared` entity, for example of a Shelly IR Controller) with a clear view of the A/C. The A/C's mode, setpoint, fan and light are sent as before.

The tab shows the room, the target, the temperature sent and whether the A/C confirmed it, and these settings:

<img src="docs/images/panel-ifeel.png" alt="The iFeel tab of the living room: the room at 21.4 °C, the target 22 °C, 19 °C sent to the A/C and confirmed, and where the room is between starting and stopping">

| Setting | Default | Meaning |
|---|---|---|
| Remote | – | How the A/C's own remote sends the temperature: a built-in one (Gree), or one you learned (see [iFeel remotes](#ifeel-remotes)). |
| IR emitter | – | The infrared entity that sends it. |
| Confirmation | Use configured A/C | Uses the A/C from Inputs automatically. Choose another entity showing the temperature the A/C works with, or disable confirmation if no such reading is available. Existing settings are preserved: a matching entity becomes automatic, a different one becomes custom, and an empty setting stays disabled. |
| Repeat every | 2 min | How often an unchanged temperature is sent again, from 1 to 9 minutes. |
| While heating, While cooling | Tight, Exact | **Exact**: the A/C is told the room's temperature, and starts and stops by its own margins. **Tight**: it is told the temperature that makes it do what the room needs, as below. |
| Start this far short of the target | 0.5 °C | The A/C is told it is cold enough (hot enough, when cooling) to start. The further the room is from the target, the more it is told. |
| Reduce power this far short of the target | 0.25 °C | Until here a running A/C keeps its power up; closer to the target it is told its own setpoint, and eases off. |
| Stop this far past the target | 0.5 °C | The A/C is told to stop. |
| Room sensor correction | 0 °C | Added to the room sensor's reading, for iFeel only. |
| The A/C starts this far from its setpoint, and stops this far past it | 2 °C, 1 °C | The A/C's own margins, which Tight uses. Measured on a Gree Fairy while heating; cooling hasn't been measured yet, which is why it starts as Exact. |

Turn iFeel on in the A/C with its remote first, then take the remote's batteries out or turn iFeel off on it: it sends its own temperature too. The feedback follows the setpoint the thermostat sent, so a setpoint changed on the remote isn't cancelled. When the thermostat stops telling the A/C a temperature (it stops the A/C, the room sensor has no reading, or iFeel is unticked), the A/C goes back to its own sensor after a while: the last temperature is repeated for 5 minutes at most, and a Gree Fairy then waits about 11 more.

**Test** on the same tab sends a temperature by hand, to see whether the A/C reacts. The thermostat's device gets the sensors *iFeel temperature* and *iFeel last sent*, and with a confirmation entity the binary sensor *iFeel confirmed by A/C*.

#### iFeel remotes

**Settings → iFeel remotes** lists the remotes that the rooms can choose from. A Gree remote is built in. For another one, select **Learn a remote** and follow the steps: you press buttons on the A/C's own remote, pointed at an infrared receiver in Home Assistant, and enter what it shows. If the remote shows °F, set it to °C while learning, because the temperatures are entered in °C. Nothing is sent to the A/C while learning, unless you try it at the end. You can leave the page and come back for up to 2 hours.

<img src="docs/images/settings-remotes.png" alt="Settings, iFeel remotes tab: the built-in Gree remote and a learned TCL remote, with Learn a remote and Import a remote">

A remote's page shows what was decoded and which rooms use it. A learned remote can be renamed, sent a command with, deleted once no room uses it, and copied as text to **Import a remote** in another Home Assistant.

<img src="docs/images/settings-remote.png" alt="A learned remote's page: what it sends, where each setting sits in the command, and which thermostats use it">

Some remotes send the room temperature only together with the mode, set temperature and fan speed. Those three are then read from the room's A/C, and nothing is sent while the A/C is off.

**Coming from the separate Magnolia iFeel integration.** Its remotes are taken over when this version starts, and so are the remote, emitter, confirmation entity and interval of each A/C whose number a thermostat used. Check the rooms' iFeel tabs, then remove that integration. It gets no temperature from the thermostat any more, and stops sending by itself.

**Setpoint and fan.** The A/C gets the target (rounded to its step and kept within its range) and the fan speed of the schedule period in effect (see below). Both are sent when the A/C starts, whenever they change, and at the start of each schedule period, so a change made on the A/C's remote lasts until the next period.

**Panel light.** With an A/C panel light input, the light is set to the period's state (on or off) at the start of each schedule period, and again when the thermostat starts the A/C, since many A/Cs reset their display when they start. A temperature set to *Light unchanged* leaves it alone. A change made by hand lasts until then.

**Hand-started A/C.** The thermostat switches the A/C off only if it switched it on itself, so an A/C you start by hand is left alone while the thermostat has no demand, until the current schedule period ends. While the thermostat does have demand, and at the start of each period, it takes the A/C over: the A/C gets the period's mode, setpoint and fan, or, with On/off control, is switched off when the room needs nothing. While the room is Away, an A/C started by hand (with its remote or its app) is taken over at once: it gets the away settings, or is switched off, after its minimum run time. (While Override is on, an A/C started by hand is not taken over.) To use the A/C by hand for a while, turn the thermostat's A/C switches off, or turn on Override and set it to Off. With both A/C switches off, the thermostat stops an A/C it had started and then leaves the A/C alone, also when it cools in heating weather.

## How it controls the radiator valves

A room can have thermostatic radiator valves (TRVs): any valve Home Assistant shows as a `climate` entity (Zigbee, Z-Wave, Tado, Netatmo, ...), up to 10 per room. They work beside the underfloor heating and the A/C.

**Each valve regulates itself**, with its own sensor. The thermostat only tells it what to do:

- While the room **may heat** (Heat or Auto mode, heating allowed, window closed or within its grace time), each valve is set to **heat**, with the target plus the **radiator valve offset** as its setpoint (rounded to the valve's step and kept within its range).
- Otherwise (Off or Cool mode, the master switch, the outdoor temperature or the season not allowing heating, an open window), each valve is turned **off**. A valve with no Off mode gets its lowest setpoint instead.
- The valves don't wait for the physical thermostat's request or the room sensor. The schedule, Away and Override change the target, and the valves follow.

**Valve offset.** A valve measures next to its hot radiator, so held at the room's target it closes too soon. The offset (from −5 to +5 °C, default 0) is added to the target for the valves' setpoint.

**Changes on the valve.** A mode or setpoint is sent when it changes here and at the start of each schedule period, so a change made on the valve itself lasts until then. A command the valve doesn't report is sent again, like for the A/C. After a restart, only what differs is sent.

<img src="docs/images/panel-valves.png" alt="Two radiator valves on the Inputs tab, each with its live state" width="560">

## Installation

### HACS

[![Open your Home Assistant instance and open this repository in HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=tavi747&repository=magnolia-thermostat&category=integration)

1. Select the button above. If it doesn't work for you, open **HACS**, go to the **⋮** menu and choose **Custom repositories**. Add `https://github.com/tavi747/magnolia-thermostat` with the type **Integration**.
2. Search for **Magnolia Thermostat** in HACS and select **Download**.
3. Restart Home Assistant.

HACS tells you when a new release is available.

### Manual

Copy `custom_components/magnolia_thermostat` into your Home Assistant `config/custom_components/` folder, then restart Home Assistant.

Requires Home Assistant 2026.12 or newer.

### Upgrading from Custom Thermostat (0.6.0 and earlier)

This integration used to be called Custom Thermostat (`custom_thermostat`). Home Assistant treats Magnolia Thermostat as a new integration, so:

1. Note your thermostats' settings, then delete them and remove the old integration in HACS. Delete `config/custom_components/custom_thermostat` if it is still there.
2. Install Magnolia Thermostat and restart Home Assistant.
3. Add the integration as described in [Setup](#setup), then add your thermostats again on the **Thermostats** page or with **Add entry**.
4. In your dashboards, change `custom:custom-thermostat-card` to `custom:magnolia-thermostat-card`. Entity IDs may also have changed, so check automations that use them.

## Setup

Go to **Settings → Devices & services → Add integration → Magnolia Thermostat** and select **Submit**. This adds the **Thermostats panel** entry, which puts the **Thermostats** page in the sidebar. The page stays there even when you have no thermostats.

Then add one thermostat per room: on the **Thermostats** page, or on the integration's page with **Add entry**. If you already had thermostats before the panel entry existed, it is added for you the next time Home Assistant starts.

The gear button at the top of the **Thermostats** page opens **Settings**, which has these tabs: **General**, **A/C**, **Weekly Schedule**, **Override Calendar**, **Manage day profiles** and **iFeel remotes**.

On **General**, the **master heat switch** is the `input_boolean` of every thermostat that has none of its own: they heat only while it is on. The **master cool switch** is one `input_boolean` for all thermostats: while it is off (or unavailable), no A/C cools, and an A/C that is cooling stops. Both are optional. Below them are the outdoor temperature sensor, the weather service that stands in for it, and the average outdoor temperature (see [How it controls the A/C](#how-it-controls-the-ac)).

<img src="docs/images/settings-general.png" alt="Settings, General tab: the master switches and the outdoor temperature">

### When a room sensor stops reporting

A sensor with an empty battery can keep showing its last temperature, and a room could keep heating because of it. Under **Room sensors**, **General** sets two things for all thermostats:

- **Room sensor time limit** (default 6 hours, from 0 to 48; 0 means no limit): how long a room sensor may report nothing. The same temperature reported again counts as a report.
- **After that**: *Stop heating and cooling* (default) keeps the underfloor heating and the A/C off until the sensor reports again, as when the sensor is unavailable. Radiator valves measure for themselves and keep working. *Only notify me* keeps using the last reading.

Either way there is a notification in Home Assistant, which goes away once the sensor reports, and a warning on the thermostat's page. The climate entity's `sensor_stale_since` attribute holds the time of the last report meanwhile, for automations.

Many battery sensors report only when the temperature changes, and combined sensors (such as a *min/max* helper) only when one of theirs does, so in a steady room hours can pass without a report. Don't set the limit too short. A combined sensor also keeps reporting while only one of its sensors has stopped, so the limit doesn't notice that. After a Home Assistant restart the time starts again.

### Reminder of a manual override

A room left on **Override** keeps the temperature you set, also after everyone has left. While all of a room's [owners](#room-owners) are away and its Override is on, they get a notification on their phones, repeated until Override is off or one of them is back. The notification then goes away. Under **Manual override**, **General** sets two things for all thermostats:

- **Notify every** (default 60 minutes, up to 1440; 0 means never). The first notification comes after the room's own away delay.
- **Also notify administrators** (on by default): every active Home Assistant administrator, not only the room owners.

The phones need the Home Assistant companion app, signed in as that person or used as one of their device trackers. When none of them has it, the notification appears in Home Assistant instead. The climate entity's `override_reminder_at` attribute holds the time of the next one.

### Heating and cooling allowed

Whether heating, and cooling, may run at all is decided by the first of these that is set:

1. **A master switch.** Heating: the thermostat's own, else the master heat switch on **General**. Cooling: the master cool switch. It runs while the switch is on.
2. **The outdoor sensor** (or its fallback, or its last reading; or its average over the last days while **Use average temperature** is on). Heating runs while it is colder outside than the heating limit, cooling while it is warmer than the cooling limit (and never below the heating limit). Once allowed, each stays allowed until the outdoor temperature is 0.5 °C past its limit, so a reading that hovers at a limit doesn't switch it on and off. Before the first reading ever, heating is allowed and cooling isn't.
3. **The season** on **General**: *Heating*, *Cooling* or *Off* (default *Heating*), chosen by hand. It is shown only while something needs it.

The climate entity's `heat_allowed` and `cool_allowed` attributes show the result, and `heat_source` and `cool_source` what decided it (`switch`, `outdoor` or `season`).

The **A/C** tab holds the two outdoor limits that Auto uses and, when a room has an A/C, the pause between A/C commands and the wait after a restart (see [How it controls the A/C](#how-it-controls-the-ac)).

<img src="docs/images/settings-ac.png" alt="Settings, A/C tab: the outdoor limits, and how commands are sent to the A/Cs">

The **Weekly Schedule** and **Override Calendar** tabs hold the heating schedule, one plan for all thermostats:

- **Temperatures**: Active (22 °C), Sleep (19 °C), Away (15 °C) and Off, each with its own color. Change their temperatures and colors, or add your own. Temperatures are set here only: every thermostat uses them, custom schedules included. Each temperature also has an **A/C fan** speed for its periods: Auto, Quiet, Low, Medium, High, or Unchanged (the A/C keeps its own setting). By default Sleep uses Low. Each temperature, Off included, also sets the **A/C panel light**: Light on, Light off, or Light unchanged (the default). Each A/C names its fan speeds its own way; the thermostat uses a speed with a matching name (such as `low`, `mid`, `silent`), else picks from the A/C's speeds in order: Low and Quiet the slowest, Medium the middle one, High the fastest.
- **Week schedule**: a 24-hour bar per weekday. Drag a handle to move a switch time (15-minute steps), click a period to change its temperature, double-click it to split it. Double-click a handle (or press Delete on it) to remove that switch: pick whether the joined period keeps the left or the right temperature. Each day's **Profile** menu applies a saved day profile or saves the day as one; **Copy to** copies the day to other days.
- **Override Calendar** (its own tab): pick dates in the calendar (click for one day, Shift-click for a range, Ctrl-click for separate days) and choose the profile they follow instead of the week, for holidays or trips. Overrides that are over are no longer shown, and their day profile no longer counts as used.

  Rooms with a custom schedule have their own calendar. When you save a change to the global overrides, it is copied there too, for today and later:
  - A new override is copied to every room, over what the room had on those dates.
  - A changed or removed override changes in the rooms that still have the copy. A room whose copy you changed or removed on its own page keeps what it has.
  - **Copy to all rooms**, then **Save**, copies every coming override again, over the rooms' own changes on those dates. Their overrides on other dates stay.

<img src="docs/images/settings-temperatures.png" alt="The temperatures: Active, Sleep, Away, Off and a custom Eco, each with its A/C fan and light">

<img src="docs/images/settings-week.png" alt="The week schedule: one 24-hour bar per weekday">

<img src="docs/images/settings-overrides.png" alt="The Override Calendar with Christmas, New Year and a ski trip marked">

The **Manage day profiles** tab lists the day profiles. Edit each one like a day of the week, rename it, or delete it, and add new ones as a copy of a profile or a weekday (up to 30). Weekdays that show a profile change along with it. Deleting a profile that a weekday or an override uses, including an override in a thermostat's custom schedule, asks which profile they should use instead. Each profile shows where it is used: the weekdays and coming overrides of the global schedule, and the rooms with a custom schedule that use it. A room counts while one of its weekdays still has the profile's periods, or a coming override uses it; change the day there and it no longer counts. Those weekdays are copies: they keep their periods when the profile is changed or deleted. **All day off** is always Off all day and can't be removed (it can be renamed), so there is always a profile to fall back to; schedules saved before it existed get it automatically.

<img src="docs/images/settings-profiles.png" alt="The Manage day profiles tab">

Every thermostat follows the schedule: at each switch time it takes that period's temperature (and its A/C fan speed), and an **Off** period turns it off. While Override is on, the A/C still uses the fan speed of the current period. A thermostat with **Custom schedule** turned on (on its page, on the **Weekly Schedule** tab) follows its own week and overrides instead, edited the same way. While Custom schedule is off, the thermostat's **Override Calendar** tab is greyed out: it follows the global override calendar in **Settings**. Its own week and overrides stay saved, but are not used until Custom schedule is turned on again. A custom schedule holds only the schedule: temperatures and day profiles are shared, and come from **Settings**. On a thermostat the temperatures are shown but not edited, with a link to **Settings**; a temperature made with **New temperature…** in a period's menu, or a day saved as a profile, is saved to **Settings** right away. Deleting a temperature in **Settings** turns its periods Off, in custom schedules too. Custom schedules from older versions keep working: their own temperatures and profiles are moved to **Settings** once. One that matches a temperature or profile already there is merged with it; any other is added, with the room's name when its name is taken (for example *Active (Bedroom)* for a different Active temperature), so each room keeps doing what it did. When a saved schedule change alters the period that is active now (its temperature, target, fan or panel light), each thermostat following that schedule applies it at once as if the period had just started, so the A/C gets the new setpoint, fan and light; Override is left as it is.

While a thermostat follows its schedule, its target temperature and mode cannot be changed by hand. Turn on its **Override** switch (on its page, on the dashboard card, or the `switch.<name>_override` entity) to control it by hand; the schedule, [Away](#away) and the [empty room](#empty-room) lowering are ignored until you turn Override off again, and then they apply at once.

### Away

Each thermostat has an **Away** switch (`switch.<name>_away`, the house button on the dashboard card, or the Away switch next to Override on its page in the **Thermostats** panel; both are hidden while the thermostat is off, unless the room is away already). Turn it on when the room's occupant leaves: the thermostat uses its **away temperature** (its target, A/C fan and panel light) instead of the period in effect, and stays there however the schedule changes, until you turn Away off again. The away temperature is the schedule's **Away** temperature unless you choose another one under **Room owners → While away** on the thermostat's General tab (for example Sleep, or Off to turn heating off). Any temperature from **Settings** can be chosen; if the chosen one is removed, it uses Away again. Like an Away period, it turns on a thermostat that the schedule had turned off.

For example, Bedroom North is Active from 08:00 to 22:30. Its occupant leaves at 11:30 and presses Away: the room goes to 15 °C at once. Back at 16:00, they press Away again and the room returns to Active.

- **Override comes first.** While Override is on, the target and mode you set by hand stay, whether Away is turned on by you, an automation or the room owners. Away is remembered and takes effect once you turn Override off, if it is still on then. Meanwhile the owners are [reminded](#reminder-of-a-manual-override).
- Turning Away **off** returns the thermostat to its schedule at once: it applies the period in effect now as if it had just started, so the A/C gets that period's setpoint, fan and light. **Apply schedule** turns Away off too.
- Away is remembered across restarts. The climate entity's `away_source` attribute tells who set it last (`manual` for the switch, the card and automations, `presence` for the room owners) and `away_since` when.

#### Empty room

A room with a **presence sensor** can save energy while nobody is in it. Once the sensor has seen nobody for **Room empty for** (10 minutes by default), the heating target is lowered by **Lower temp by, room empty** (2 °C by default), and the A/C's cooling target raised by as much. The radiator valves and iFeel follow the lowered target. When someone is detected again, the target goes back at once, or, with **Someone back for** set (0 minutes by default), only once the sensor has seen someone for that long: someone passing through, or a pet, then doesn't heat the room back up. If the sensor sees nobody again before then, the target stays lowered. All three settings are on the thermostat's **Hysteresis** tab, shown only while the room has a presence sensor.

It happens only in the periods whose temperature has **React to room presence** checked, on its card under **Settings → Temperatures** (shown once a thermostat has a presence sensor). A presence sensor may miss someone asleep or sitting still, so leave it unchecked for a temperature like **Sleep**: the room then never goes below the temperature you set. New temperatures react; in schedules saved before this setting existed, **Sleep** and **Away** don't and the others do. **Off** never does.

- The thermostat still shows the target you set: the lowering is in the climate entity's `presence_setback` attribute (°C, 0 while not lowered), with `presence_reacts` (whether the period in effect reacts; false while Override is on) `presence_setback_at` (while the room is empty and the delay runs, when the target drops) and `presence_resume_at` (while someone is back and **Someone back for** runs, when the target goes back).
- A presence sensor that is unavailable or unknown counts as someone being there.
- A Home Assistant restart doesn't start the delays over: while the sensor shows what it showed before, a lowered target stays lowered and a countdown carries on (the climate entity keeps `presence_state` and `presence_since` for that). If the sensor changed meanwhile, the delay counts from the restart. While the sensor is still unavailable or unknown after the start, the room goes on as the sensor showed before the restart, for up to 30 minutes.
- It never applies while Override is on: the target you set by hand is kept. It applies while the room is Away if the away temperature reacts to room presence.

#### Room owners

On a thermostat's **General** tab, under **Room owners**, check the people (Home Assistant `person` entities) who use the room. Each shows whether they are home now. A person with no device tracker is not offered, since their home state cannot be followed. A room owner who loses their last tracker stays listed and checked, marked *No tracker · Away paused*: Away isn't turned on by itself until they have a tracker again or you uncheck them and save. Then, **when all room owners are away**:

- **Turn on "Away" mode automatically** (on by default): Away turns on once the last of them has left home and the delay below is over. A person in another zone counts as away; one whose state is unknown or unavailable counts as neither, and nothing happens until it is known. If one of them comes back during the delay, Away stays off. In a room with a presence sensor, Away also [waits until the room is empty](#away-and-the-presence-sensor). Untick it for a room that should only go Away when you say so.
- **Delay (minutes)** (0 to 30, with − and + buttons; only while the box above is ticked): 0 means no delay.
- **Turn Away off when one of them is back** (on by default): the schedule resumes, however Away was turned on.

<img src="docs/images/panel-room-owners.png" alt="Room owners on a thermostat's General tab, with the Away settings" width="560">

Rooms keep their setting when updating: those saved by 0.6.47 or 0.6.48, which had no checkbox, have it ticked, and a delay longer than 30 minutes becomes 30. The ? next to the delay shows both on timelines.

The owners act only when they come and go. Turning Away off by hand while they are all out lasts until one of them is back and they all leave again; turning it on by hand while someone is home works as before. After a restart, Away stays as it was, and if it was still to be turned on, it still is. Choosing room owners while they are all out turns Away on (after the delay).

##### Away and the presence sensor

Someone can be in the room while its owners look away: a phone that is off, or a guest. In a room with a **presence sensor**, Away therefore isn't turned on by itself while the sensor detects someone. It turns on once the delay above is over **and** the sensor has seen nobody for **Room empty for** (10 minutes by default, on the **Hysteresis** tab), so a sensor that misses someone for a moment doesn't turn Away on.

- A presence sensor that is unavailable or unknown counts as someone being there: Away waits until it works again.
- Only turning Away on automatically waits. The Away switch, the card and automations turn it on at once.
- Once Away is on, someone detected in the room doesn't turn it off.

The climate entity has the attributes `room_owners`, `owners_home` (those at home) and `away_at` (while they are all out and Away waits out its delay, when it turns on), `away_waits_for_room` (while Away waits for the room to be empty) and `owners_left_at` (when the last one left, until Away turns on). The thermostat's page shows them on its status, for example *Home: Alex* or *All room owners away · Away at 14:05* (or *Away once the room is empty*).

To return a thermostat to its schedule right away, press **Apply schedule** (on its page, next to Override, or the `button.<name>_apply_schedule` entity, also usable in automations). It turns Override off and applies the period that is active now as if it had just started: the thermostat takes the period's target and mode, and the A/C gets the period's mode, setpoint and fan, taking over an A/C set by hand (with On/off control it is switched off instead when the room needs nothing).

Each thermostat has these fields:

| Field | Description |
|---|---|
| Room name | Name of the device and the thermostat. `Kitchen` gives `climate.kitchen`. |
| Area | The area the device is placed in when it is created (optional). |
| Master heating switch (optional) | An `input_boolean`: the thermostat heats only while it is on. Without it, Settings decide (see [Heating and cooling allowed](#heating-and-cooling-allowed)). |
| Physical thermostat request (optional) | A `binary_sensor` that is on when the wall thermostat calls for heat. When set, the relay runs only while the wall thermostat calls for heat **and** the room wants heat. Leave it empty and the thermostat drives the relay directly, by the room temperature and the deviation. |
| Window sensor | A `binary_sensor` that is on when the window is open. |
| Presence sensor (optional) | A `binary_sensor` that is on when someone is in the room. Shown on the device and the card, and lowers the target while the room is empty (see [Empty room](#empty-room)). |
| Lower temp by, room empty | With a presence sensor: how much the target drops once the room has been empty for the delay below. From 0 (never) to 10 °C. Default 2 °C. |
| Room empty for | With a presence sensor: how long nobody must be detected first. From 0 to 120 minutes. Default 10 min. |
| Room temperature sensor | A temperature `sensor`. |
| Underfloor heating relay (optional) | The `switch` or `light` that drives the underfloor heating. |
| A/C (optional) | The `climate` entity of the room's A/C. A thermostat needs a relay, an A/C or a radiator valve. |
| A/C panel light (optional) | A `switch` or `light` that turns the A/C's own panel light (display) on and off. Each schedule temperature turns it on, off, or leaves it as it is. Used while A/C heating or A/C cooling is on. |
| Radiator valves (optional) | The `climate` entities of the room's thermostatic radiator valves, up to 10. On the Thermostats page, add one line per valve. See [How it controls the radiator valves](#how-it-controls-the-radiator-valves). |
| Underfloor heating, A/C heating, A/C cooling, Radiator valves | Which devices the thermostat may use. All on by default. |
| Radiator valve offset | Added to the target for the valves' setpoint. From −5 to +5 °C. Default 0 °C. |
| Cooling offset | In Auto, the A/C cools to the target plus this. Default 2 °C. |
| A/C restart delay | Compressor protection: the thermostat switches the A/C on no sooner than this after it last went off, for example when the window closes again. From 2 to 60 minutes. Default 5 min. |
| A/C minimum run time | Compressor protection: once started, the A/C runs at least this long before the thermostat switches it off. From 1 to 5 minutes. Default 2 min. |
| A/C control | A/C regulates itself (default), or On/off by room sensor. |
| iFeel, and its remote, IR emitter and feedback settings | Tell the A/C which temperature to work with (see [How it controls the A/C](#how-it-controls-the-ac)). Off by default. |
| Allowed deviation | Distance from the target to each threshold. Default 0.3 °C. |
| Window grace time | How long heating may continue after the window opens. Default 60 s. |
| Underfloor heating: Power, Current, Voltage, Energy today, Energy this month (optional) | Measurements of the underfloor heating circuit. The energy sensors reset daily and monthly. Each one appears as a sensor on the thermostat's device. |
| A/C: Power, Current, Voltage, Energy today, Energy this month (optional) | The same measurements for the A/C. |
| Totals (checkbox), then Power, Current, Energy today, Energy this month (optional) | For a room with more than one heating device, such as underfloor heating and an A/C: turn on **Totals** and choose your own helpers that add up the devices' measurements (for example a sum helper of the two power sensors). They appear as *Total* sensors, and the dashboard card's Power, Current, Energy and Cost tiles use them. While Totals is off, their sensors are removed and the chosen helpers are kept. |

A measurement or temperature input accepts a sensor with the matching device class, or a sensor with no device class whose unit fits (for example W or kW for power, kWh for energy). Helpers that add up sensors often have no device class. A temperature sensor may report °C, °F or K; without a unit its value counts as °C.

Home Assistant may be set to °C or °F. The thermostat works in °C and converts what it reads from and sends to the A/C and the radiator valves. Its page, its settings and its own attributes (such as `cool_target` and `outdoor_temperature`) are always in °C; the climate entity's temperatures and the dashboard card follow Home Assistant's unit.

To change any of these later (except the name and area), open the entry and select **Configure**, or use the **Thermostats** page in the sidebar.

The thermostat starts in **Off** mode with a target of 22 °C. After that, it remembers its mode and target temperature across restarts.

## Entities

Each room's device has these entities:

| Entity | Purpose |
|---|---|
| `climate.<room>` | Mode (Auto, Heat, Cool or Off, as its devices allow), target temperature (5–35 °C, 0.1 steps), current temperature, and the current action (heating, cooling, idle or off). With an A/C it also has the attributes `ac_mode` (what it wants the A/C to do), `ac_owned`, `cool_target`, `fan_level`, `ac_light` (the period's panel light: `on`, `off` or none) and `outdoor_temperature`, and while the average is used `outdoor_average`, `outdoor_average_days` and `outdoor_average_since` (when its history starts). With radiator valves: `trv_entities`, `trv_heat` (whether the valves may heat now) and `trv_setpoint`. |
| Heat demand, Cool demand (binary sensors) | The hysteresis memories: on while the room needs heat, or cooling. Cool demand exists only with an A/C. |
| Master switch, Thermostat request, Window, Presence, Underfloor heating relay (binary sensors) | Show the state of each input entity on the device page. The `source_entity` attribute names the entity each one shows. |
| Underfloor heating, A/C heating, A/C cooling, Radiator valves (configuration switches) | Which devices the thermostat may use. They exist only for the devices that are set. |
| A/C control (configuration select) | A/C regulates itself, or On/off by room sensor. Exists only with an A/C. |
| Apply schedule (button) | Turns Override off and applies the current schedule period now, including the A/C's settings. |
| Away (switch) | On while nobody is in the room: the thermostat uses its away temperature until it is turned off. The room owners can turn it on and off. See [Away](#away). |
| Deviation, Window grace time, Cooling offset, Radiator valve offset, A/C restart delay, A/C minimum run time (configuration numbers) | The thermostat's parameters. Changes apply immediately, without reloading the thermostat. The A/C ones exist only with an A/C, the valve offset only with radiator valves. |
| Underfloor, A/C and Total power, current, voltage, energy this month and energy today (sensors) | Show the optional measurement inputs, with the source's unit. They exist only for the inputs that are set. The energy sensors have no state class, so they don't appear a second time in the Energy dashboard: use the original sensors there. |

## Dashboard card

The integration includes a dashboard card. It is loaded automatically, so you don't need to add a resource: edit a dashboard, select **Add card**, and choose **Magnolia Thermostat**.

```yaml
type: custom:magnolia-thermostat-card
entity: climate.bathroom
```

The screenshots below show the card's icon view (`view: icons`) for a living room with underfloor heating and an A/C:

| | |
|---|---|
| <img src="docs/images/card-icons.png" alt="The card's icon view: underfloor heating and A/C heating, window closed" width="400"> | <img src="docs/images/card-icon-styles.png" alt="The same card with the status and presence shown as icons" width="400"> |
| **Heating.** Both the underfloor heating and the A/C heat (red, with their power), the window is closed. At the top: Alex, the room owner at home; *Presence*, flashing red because someone is in the room; and the status, *Heating*. Below the tiles, − / + around the target, then the power and Away buttons. | **Status and presence as icons.** The same room with **Heating / cooling status style** and **Presence indicator style** set to an icon in the card's editor: the motion sensor icon flashes red while someone is in the room, and the flame flashes red while heating (a snowflake, light blue, while cooling). |
| <img src="docs/images/card-countdowns.png" alt="The card counting down to the lowered target and to the A/C's restart" width="400"> | <img src="docs/images/card-empty-room.png" alt="The card showing the lowered target while the room is empty" width="400"> |
| **Countdowns.** Nobody has been in the room for a little while, so *Presence* is grey. The hourglass counts down to when the thermostat lowers the target ([Empty room](#empty-room)). The orange A/C chip counts down to when the A/C starts heating again, once its restart delay is over (blue when it will cool). The underfloor heating is *Ready*: it may heat, but the relay is off. | **Room empty.** The countdown has ended: the chip shows the lowered target, 20.0°, flashing light red until someone is back. The target tile and the − / + keep the schedule's 22.0°, which comes back when someone returns. The A/C regulates itself at the lower target, so it is *idle*. |

The card shows:

- **Status**: *Heating* while the relay or the A/C heats, *Cooling* while the A/C cools. Otherwise *Idle*, *Off*, *Master off* or *Relay unavailable*. With **Heating / cooling status style** set to an icon in the card's editor, it is a flame that flashes red while heating, or a snowflake that flashes light blue while cooling. While neither runs, the icon is grey and follows the mode: the flame in Heat, the snowflake in Cool. In Auto or while off, it is the snowflake when only cooling is allowed now (by the season, switches or outdoor temperature), else the flame. The tooltip has the status in words. The flame turns orange when the relay is unavailable. Change the colors with `--ct-status-heat` and `--ct-status-cool`.
- **Window indicator**: *Window open* or *Window closed*, from the thermostat's window sensor.
- **A/C countdown**: the time left until the A/C starts, while the room wants it but its restart delay holds it back. Orange when it will heat, blue when it will cool. It sits next to the empty room countdown. Select it to open the A/C. While it shows on a narrow card, a closed window and the presence indicator shrink to make room.
- **Presence indicator**: flashes red while the presence sensor detects someone, grey while it doesn't. Shown as a dot with the word *Presence*, or as an icon alone (**Presence indicator style** in the card's editor). Select it to open the sensor. The flashing stops with `animations: false` or when your device asks for reduced motion.
- **Animation**: an underfloor heating scene. While the master switch is on, a soft light pulse travels along the pipe and the thermostat's LED breathes. While the relay is on, hot water flows through the pipe, the floor glows and heat rises from it. When the window opens, it swings open and cold air flows in. The animation pauses when the card is off screen, and stays still when your device asks for reduced motion.
- **Tiles**: the values you choose.
- **Icon view** (`view: icons`): instead of the animation, three icons, each colored by what it is doing and flashing softly while it runs. Select an icon to open its entity.
  - **Underfloor**: the heating relay's own icon. Red and flashing while the relay is on; faded red while the thermostat could heat but the relay is off (*Ready*); grey when off. With `floor_power_threshold`, it flashes only while the thermostat's underfloor power sensor reads above that.
  - **A/C**: the A/C's own icon. Red when it heats, blue when it cools, teal when it dries, grey-blue for fan only; grey when off. It flashes while its power is above `ac_power_threshold`, and is faded (*idle*) below it. The power sensor is `ac_power_entity`, else the thermostat's A/C power sensor, else the one on the A/C's device. Without one, the A/C's own action (heating, cooling...) decides.
  - **Window**: the window sensor's own icon. Blue and flashing while open, grey when closed. The window chip in the header is hidden in this view.

  An icon whose device the thermostat doesn't have is hidden. Change an icon with `icons`, for example `icons: {floor: mdi:heating-coil}`. Change the colors with the CSS variables `--ct-icon-heat`, `--ct-icon-cool`, `--ct-icon-dry` and `--ct-icon-fan`.
- **− / +** around the target, on a row of their own, to change the target temperature. Quick taps are sent as a single change.
- **Buttons** on the row below: a power button to turn the thermostat on (Auto when it has it, else Heat) or off, and the Override, Apply schedule and Away buttons that apply.
- **Away** (the house button): turns the room's [Away](#away) switch on or off. It is filled while the room is away, and the target shows the away temperature's name, such as *Away · until you're back*. It follows the [room owners](#room-owners) too: while they are all out and Away is off, it is outlined, with a clock that pulses while Away waits out its delay or for the room to be empty (its tooltip says which, and when it turns on). It is hidden while the thermostat is off (unless the room is away already).
- **Room owners** (the chip at the top, next to Presence): who of the room's owners is home (*Alex*, or *3 home*), or *All away*, in the Away color. Its tooltip lists each owner's state; select it to open the first owner at home. Hidden when the room has no owners.
- **Empty room** (the chip to the left of the room owners): once the presence sensor sees nobody, it counts down until the thermostat lowers its target (see [Empty room](#empty-room)). At 0:00 it shows the lowered target, flashing in light red, until someone is back. Hidden while someone is in the room, in periods that don't react to room presence, and with `show_presence: false`. The flashing stops with `animations: false` or when your device asks for reduced motion.
- **Apply schedule** (the calendar button next to Override): turns Override off and applies the current schedule period now, including the A/C's mode, setpoint and fan. It appears when the thermostat has the Apply schedule button entity.

The card finds the window, relay, master switch and measurement sensors on the thermostat's device, so `entity` is the only required option. Select a tile or the window indicator to open its entity.

| Option | Default | Description |
|---|---|---|
| `entity` | | The `climate` entity of a Magnolia Thermostat. Required. |
| `name` | entity name | Card title. |
| `view` | `graphical` | `graphical`: the animated scene. `icons`: the icon view. |
| `ac_power_entity` | power sensor on the A/C's device | The A/C's power sensor, for the icon view. |
| `ac_power_threshold` | `50` | The A/C counts as running above this power, in W. |
| `floor_power_threshold` | | When set, the underfloor heating counts as running only while the relay is on and the underfloor power sensor reads above this, in W. |
| `icons` | | Replace the icon view's icons. Keys: `floor`, `ac`, `window`. |
| `fields` | `temperature`, `target`, `fan`, `power`, `energy_month`, `cost_month`, `window` | Tiles to show, in this order. A tile whose entity doesn't exist is hidden. |
| `step` | `0.5` | Target change per tap of − or +. |
| `decimals` | `2` | Most decimals shown on numeric tiles, from 0 to 2. Values above 2 are treated as 2. A sensor's own display precision is used when it is lower. |
| `show_status`, `show_window`, `show_request`, `show_presence`, `show_owners`, `show_controls`, `show_apply`, `show_away`, `animations` | `true` | Show or hide each part. `show_owners` is the room owners chip, `show_apply` the Apply schedule button, `show_away` the Away button. |
| `status_style` | `text` | The heating / cooling status: `text` is a dot with the status in words, `icon` a flame or a snowflake. |
| `presence_style` | `text` | The presence indicator: `text` is a dot with the word *Presence*, `icon` an icon alone. |
| `price` | | Price per kWh, for the cost tiles. |
| `price_entity` | | Entity holding the price per kWh. Used instead of `price`. |
| `currency` | Home Assistant's currency | Shown with the cost. |
| `humidity_entity` | | A humidity sensor, for the `humidity` tile. |
| `labels` | | Replace tile labels, for example `labels: {energy_month: Month}`. |
| `entities` | | Override a detected entity, for example `entities: {window: binary_sensor.bathroom_window}`. Keys: `master`, `thermostat_request`, `window`, `presence`, `heater`, `heat_demand`, `cool_demand`, `power`, `current`, `voltage`, `energy_month`, `energy_today` (the underfloor heating's), `ac_power`, `ac_current`, `ac_voltage`, `ac_energy_month`, `ac_energy_today`, `total_power`, `total_current`, `total_energy_month`, `total_energy_today`, `deviation`, `away` (the switch or `input_boolean` the Away button toggles). |

Available fields: `temperature`, `target`, `humidity`, `fan` (the A/C's fan speed, as the A/C names it; *Off* while the A/C is off), `ac` (the A/C's mode and fan), `outdoor`, `outdoor_average` (the average outdoor temperature and its days, while it is used), `cool_demand`, `power`, `current`, `energy_today`, `energy_month`, `cost_today`, `cost_month` (the room's: the total when set, else the underfloor heating's, else the A/C's), `floor_power`, `floor_energy_today`, `floor_energy_month`, `ac_power`, `ac_current`, `ac_energy_today`, `ac_energy_month`, `voltage` (the underfloor heating's), `window`, `relay`, `master`, `thermostat_request`, `heat_demand`, `mode`, `thresholds` (the temperatures where the relay turns on and off).

All options can be set in the card's visual editor.

## Thermostats page

The **Thermostats** page in the sidebar is visible to administrators. It lists every thermostat with its current state. On a wide screen, the button at the top of the list collapses it to a strip of status dots (hover one for its room) and expands it again; the page remembers your choice. For each one, you can:

- see the room temperature, change the target temperature, and switch between its modes (Auto, Heat, Cool, Off)
- turn Override and [Away](#away) on or off, and apply the schedule
- choose which devices it uses (underfloor heating, A/C heating, A/C cooling, radiator valves), its cooling offset and its radiator valve offset
- add and remove radiator valves on the Inputs tab, one line per valve, each with its live state (shown while Radiator valves is checked under Devices; unchecked, the valve list and offset are hidden and kept as saved)
- see the live state of each input entity, and change which entity is used
- change the deviation and window grace time, with a preview of the resulting thresholds
- rename it, move it to another area, or delete it

You can also create new thermostats there.

<img src="docs/images/panel-hysteresis.png" alt="A thermostat's Hysteresis tab, with a preview of the thresholds">

Changing an input entity reloads that thermostat. The heat demand and the target temperature are kept.

## Migrating from the blueprint

The integration does the same job as the *Underfloor heating thermostat with window and hysteresis* blueprint. In the blueprint's terms:

- The **room heating switch** becomes the thermostat's Heat/Off mode.
- The **target temperature helper** becomes the thermostat's target temperature.
- The **hysteresis memory** helper is now kept inside the integration.

To migrate a room:

1. Disable the room's blueprint automation, so the two don't fight over the relay.
2. Add the room in this integration.
3. Set the thermostat's mode and target temperature.
4. When it works as expected, delete the automation and the room's helpers.
