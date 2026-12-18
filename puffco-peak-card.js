/* Puffco Peak dashboard card. Install as a Home Assistant JavaScript module. */
const ACTIVE = new Set(["preheating", "ready", "finishing"]);
const BOOSTABLE = new Set(["preheating", "ready"]);
const STARTABLE = new Set(["idle"]);
const UNKNOWN = new Set(["unknown", "unavailable", ""]);
const PROFILE_SLOTS = [1, 2, 3, 4];
// Chamber telemetry is not an exterior temperature or a safe-touch rating.
const WARM_C = 35;
const HOT_C = 45;
const MAX_TEMP_AGE_MS = 120000;
function durationSeconds(entity) {
  const value = Number(entity?.state);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = entity.attributes?.unit_of_measurement || "s";
  const multiplier = { ms: 0.001, s: 1, sec: 1, min: 60, h: 3600 }[unit];
  return multiplier ? value * multiplier : null;
}
function clock(seconds) {
  const value = Math.ceil(Math.max(0, seconds));
  return Math.floor(value / 60) + ":" + String(value % 60).padStart(2, "0");
}
function temperatureC(entity) {
  const value = Number(entity?.state);
  if (!Number.isFinite(value)) return null;
  const unit = entity.attributes?.unit_of_measurement;
  if (unit === "°C") return value;
  if (unit === "°F") return (value - 32) * 5 / 9;
  return null;
}
const PROFILE_FIELDS = {
  name: ["text", "Name"],
  temperature: ["number", "Temperature"],
  duration: ["number", "Duration"],
  boost_temperature: ["number", "Boost temperature"],
  boost_time: ["number", "Boost time"],
};
const DIAGNOSTICS = {
  chamber: "Chamber", charge_source: "Charge source",
  battery_temperature: "Battery temperature", battery_voltage: "Battery voltage",
  battery_current: "Battery current", heater_power: "Heater power",
  dabs_remaining: "Dabs remaining", dabs_per_day: "Dabs per day",
  total_heat_cycles: "Total cycles", total_heating_time: "Total heating time",
};
const ACTIONS = {
  start: ["Start", "mdi:play"],
  stop: ["Stop", "mdi:stop"],
  add_time: ["Add time", "mdi:timer-plus-outline"],
  add_temperature: ["Add temp", "mdi:thermometer-plus"],
  power_off: ["Power off", "mdi:power"],
};
const STYLE = `
  :host { display:block; color-scheme:dark; container-type:inline-size; }
  ha-card { color:#f4ead9; background:linear-gradient(155deg,#303027,#181b17 75%);
    border:1px solid #534b3a; border-radius:20px; overflow:hidden; }
  * { box-sizing:border-box; }
  [hidden] { display:none !important; }
  .shell { padding:20px; display:grid; gap:14px; }
  header,.row { display:flex; align-items:center; justify-content:space-between; gap:10px; }
  h2 { font-family:Georgia,serif; font-weight:normal; font-size:clamp(24px,6cqi,34px); line-height:1.1; margin:0; }
  .status { display:flex; align-items:center; gap:7px; color:#e7c28a; font-size:12px; text-align:right; }
  .lamp { width:9px; height:9px; border-radius:50%; background:#b3ad99; flex:none; }
  .lamp[data-mode=active] { background:#ffb35d; box-shadow:0 0 9px #f9a747aa; }
  .lamp[data-mode=idle] { background:#cadf98; }
  .lamp[data-mode=offline] { background:#eea295; }
  .session-controls { display:grid; gap:12px; background:#171b12; border:1px solid #66694f;
    border-radius:14px; padding:14px; }
  .dial-label,.label { font-size:11px; text-transform:uppercase; letter-spacing:.1em; color:#d4c4a7; }
  .readings { display:grid; grid-template-columns:1fr 1fr; gap:12px; padding:1px 3px; }
  .reading,.battery strong { color:#e7edaf; font:600 23px/1.2 ui-monospace,monospace;
    font-variant-numeric:tabular-nums; white-space:nowrap; }
  .reading small { font-size:.64em; margin-left:2px; }
  .target,.muted { color:#c8bea9; font-size:12px; }
  .battery { border-left:1px solid #565743; padding-left:12px; min-width:0; }
  #charge { display:flex; align-items:center; gap:4px; color:#cadf98; font-size:12px; }
  #charge[data-charging=true] { color:#ffb35d; }
  #charge ha-icon { --mdc-icon-size:14px; }
  progress { display:block; width:100%; height:7px; margin:5px 0; accent-color:#c4cf8c; }
  select,input { background:#20241c; color:#f4ead9; border:1px solid #625a45; border-radius:8px;
    font:inherit; padding:8px; width:100%; min-width:0; min-height:40px; }
  select:disabled,input:disabled,button:disabled { opacity:.47; cursor:default; }
  .profile-control { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:12px; }
  .session-controls .profile-control { grid-template-columns:minmax(0,1fr); gap:6px; }
  .preset-values { display:grid; grid-template-columns:1fr 1fr; margin:0;
    border-top:1px solid #4f523b; padding-top:10px; }
  .preset-values div { display:grid; align-content:start; gap:4px; min-width:0; }
  .preset-values div + div { border-left:1px solid #4f523b; padding-left:12px; }
  .preset-values dd { margin:0; color:#f4ead9; font:600 clamp(19px,7cqi,30px)/1.15 ui-monospace,monospace;
    overflow-wrap:anywhere; }
  .session-panel { display:grid; gap:9px; }
  .session-time { color:#ead7a7; font:600 clamp(25px,8cqi,36px)/1 ui-monospace,monospace; }
  .session-track { height:8px; border-radius:8px; overflow:hidden; background:#494637; }
  .session-fill { height:100%; width:100%; background:linear-gradient(90deg,#acb67d,#f3bc68);
    transform-origin:left; transition:transform .25s linear; }
  .thermal { display:grid; grid-template-columns:auto 1fr; align-items:center; gap:9px;
    padding:9px 11px; border:1px solid #575344; border-radius:10px; color:#ded5c1; }
  .thermal[data-level=warm] { border-color:#8c6c40; color:#f3ce91; }
  .thermal[data-level=hot] { border-color:#a55e51; color:#f5bbb0; }
  .thermal strong { display:block; font-size:13px; }
  .thermal .muted { display:block; margin-top:2px; }
  @media (prefers-reduced-motion:reduce) { .session-fill { transition:none; } }
  .actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  button { font:600 13px/1.2 system-ui,sans-serif; color:#f4ead9; background:#373a2e;
    border:1px solid #615a47; border-radius:10px; padding:9px 7px; min-height:42px; cursor:pointer;
    display:flex; align-items:center; justify-content:center; gap:7px; }
  button:not(:disabled):hover { filter:brightness(1.18); }
  .session-buttons { display:grid; gap:8px; }
  button.start { background:#d5b17d; border-color:#e5c499; color:#242117; }
  button.stop { background:#4b2926; border-color:#a16f63; }
  ha-icon { --mdc-icon-size:17px; }
  button:focus-visible,summary:focus-visible,select:focus-visible,input:focus-visible {
    outline:2px solid #edcb8c; outline-offset:2px; }
  details { border-top:1px solid #56503e; }
  summary { padding:10px 0; cursor:pointer; font-weight:600; color:#e7d6b6; }
  .secondary-controls .details { display:grid; gap:10px; margin:0 0 10px; }
  .details { display:grid; gap:10px; }
  .fields { display:grid; gap:9px; grid-template-columns:repeat(2,minmax(0,1fr)); }
  .fields label { display:grid; align-content:start; gap:4px; color:#eddfc5; font-size:12px; }
  .fields label:first-child { grid-column:1/-1; }
  .stats { display:grid; grid-template-columns:1fr 1fr; gap:7px 14px; margin:0; }
  .stats div { display:grid; gap:2px; }
  .stats dt { color:#c8bea9; font-size:12px; }
  .stats dd { margin:0; font-variant-numeric:tabular-nums; }
  #notice { margin:0; font-size:12px; color:#e8d2aa; }
  #notice:empty { position:absolute; }
  #notice[data-level=error] { color:#ffb6a9; }
  @container (max-width:310px) { .shell { padding:13px; } .session-controls { padding:11px; }
    .battery { padding-left:8px; } .profile-control { grid-template-columns:1fr; gap:5px; }
    button { gap:4px; } }
`;
const actionMarkup = Object.entries(ACTIONS).map(([key,[label,icon]]) =>
  `<button type="button" class="${key}" data-action="${key}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`);
const fieldsMarkup = Object.entries(PROFILE_FIELDS).map(([key,[domain,label]]) =>
  `<label><span>${label}<span data-unit="${key}"></span></span><input
    name="${key}" type="${domain === "text" ? "text" : "number"}" autocomplete="off"></label>`).join("");
const statMarkup = Object.entries(DIAGNOSTICS).map(([key,label]) =>
  `<div data-stat-row="${key}"><dt>${label}</dt><dd data-stat="${key}">—</dd></div>`).join("");
const html = `<style>${STYLE}</style><ha-card><section class="shell">
  <header><h2 id="title"></h2><div class="status"><span class="lamp" id="lamp"></span><span id="status"></span></div></header>
  <section class="session-controls" aria-label="Session controls">
    <label class="profile-control" id="profile-control"><span class="label">Heat profile</span><select id="profile"></select></label>
    <dl class="preset-values" id="preset-values" aria-label="Selected profile settings">
      <div><dt class="label">Preset temperature</dt><dd id="preset-temp">—</dd></div>
      <div><dt class="label">Preset duration</dt><dd id="preset-duration">—</dd></div>
    </dl>
    <section class="session-panel" id="session-panel" aria-label="Estimated session timer" hidden>
      <div class="row"><span class="label" id="timer-label"></span><span class="session-time" id="timer-value"></span></div>
      <div class="session-track" id="timer-track" role="progressbar" aria-label="Estimated session time remaining"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="session-fill" id="timer-fill"></div></div>
    </section>
    <div class="session-buttons">
      ${actionMarkup[0]}
      ${actionMarkup[1]}
      <div class="actions" id="boost-actions" hidden>${actionMarkup.slice(2,4).join("")}</div>
    </div>
  </section>
  <div class="thermal" id="thermal" hidden>
    <ha-icon id="thermal-icon" icon="mdi:thermometer" aria-hidden="true"></ha-icon>
    <div><strong id="thermal-label"></strong><span class="muted" id="thermal-note"></span></div>
  </div>
  <section class="readings" aria-label="Live readings">
    <div>
      <div class="dial-label">Chamber</div>
      <div class="reading"><span id="temp"></span><small id="temp-unit"></small></div>
      <div class="muted" id="cool-reading" hidden>Cool reading</div>
      <div class="target" id="target" hidden></div>
    </div>
    <div class="battery">
      <div class="dial-label">Battery</div><strong id="battery"></strong>
      <progress id="battery-bar" max="100" aria-label="Battery charge"></progress>
      <div id="charge" hidden>
        <ha-icon id="charge-icon" aria-hidden="true"></ha-icon>
        <span id="charge-label"></span>
      </div>
    </div>
  </section>
  <div class="secondary-controls">
    <details><summary>Device settings</summary><div class="details">
      <div class="actions"><button type="button" id="lantern"></button><button type="button" id="stealth"></button></div>
      <form id="brightness-form" class="row"><label for="brightness">LED brightness</label><input id="brightness" type="number" style="max-width:100px"><button type="submit" id="brightness-save">Set</button></form>
      ${actionMarkup[4]}
    </div></details>
    <details><summary>Edit heat profiles</summary><div class="details">
      <label class="profile-control"><span class="label">Profile slot</span><select id="slot">
        <option value="1">Slot 1</option><option value="2">Slot 2</option><option value="3">Slot 3</option><option value="4">Slot 4</option>
      </select></label>
      <form id="profile-form" class="details"><div class="fields">${fieldsMarkup}</div>
        <div class="row"><button type="button" id="discard">Discard edits</button><button type="submit" id="save">Save profile</button></div>
      </form>
    </div></details>
    <details><summary>Diagnostics</summary><div class="details">
      <dl class="stats">${statMarkup}</dl><div class="muted" id="no-stats" hidden>No diagnostic readings available.</div>
    </div></details>
  </div>
  <p id="notice" role="status" aria-live="polite"></p>
</section></ha-card>`;

class PuffcoPeakCard extends HTMLElement {
  static getStubConfig() { return { title: "Puffco Peak" }; }
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = html;
    this.profileSlot = "1";
    this.dirty = new Map();
    this.pending = new Set();
    this.get("profile").addEventListener("change", (e) => this.selectProfile(e.target.value));
    this.get("slot").addEventListener("change", (e) => {
      if (this.dirty.size && !window.confirm("Discard unsaved profile edits?")) {
        e.target.value = this.profileSlot;
        return;
      }
      this.profileSlot = e.target.value;
      this.dirty.clear();
      this.update();
    });
    this.shadowRoot.querySelectorAll("[data-action]").forEach((el) =>
      el.addEventListener("click", () => this.press(el.dataset.action)));
    for (const [id, domain, key] of [["lantern","light","lantern"],["stealth","switch","stealth_mode"]]) {
      this.get(id).addEventListener("click", () => {
        const state = this.entity(domain, key);
        if (!this.live(state) || !this.online()) return;
        this.run(id, "Setting " + id, () =>
          this.call(domain, state.state === "on" ? "turn_off" : "turn_on", state));
      });
    }
    this.get("brightness-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const state = this.entity("number", "led_brightness");
      const value = this.get("brightness").valueAsNumber;
      if (this.live(state) && this.online() && Number.isFinite(value)) {
        this.run("brightness", "Setting brightness", () => this.call("number", "set_value", state, { value }));
      }
    });
    const form = this.get("profile-form");
    form.addEventListener("input", (e) => {
      if (!(e.target.name in PROFILE_FIELDS)) return;
      const [domain] = PROFILE_FIELDS[e.target.name];
      const state = this.entity(domain, `profile_${this.profileSlot}_${e.target.name}`);
      if (state?.state === e.target.value) this.dirty.delete(e.target.name);
      else this.dirty.set(e.target.name, e.target.value);
      this.update();
    });
    form.addEventListener("submit", (e) => { e.preventDefault(); this.saveProfile(); });
    this.get("discard").addEventListener("click", () => {
      this.dirty.clear();
      this.shadowRoot.activeElement?.blur();
      this.update();
    });
  }
  setConfig(config) {
    if (config.prefix !== undefined && (typeof config.prefix !== "string" || !/^[a-z0-9_]+$/.test(config.prefix))) {
      throw new Error("prefix must be a Home Assistant entity ID prefix");
    }
    this.config = { title: "Puffco Peak", prefix: "puffco_peak", ...config };
    this.update();
  }
  set hass(hass) { this._hass = hass; this.update(); }
  connectedCallback() {
    this.clockInterval ??= window.setInterval(() => {
      if (!this.config) return;
      this.updateTimer();
      this.updateThermal();
    }, 1000);
  }
  disconnectedCallback() {
    window.clearInterval(this.clockInterval);
    this.clockInterval = undefined;
  }
  getCardSize() { return 9; }
  get(id) { return this.shadowRoot.getElementById(id); }
  entity(domain, key) {
    const id = `${domain}.${this.config?.prefix || "puffco_peak"}${key ? "_" + key : ""}`;
    return this._hass?.states?.[id];
  }
  live(entity) { return Boolean(entity && !UNKNOWN.has(entity.state)); }
  online() { return this.live(this.entity("sensor", "operating_state")); }
  mode() { return this.entity("sensor", "operating_state")?.state || ""; }
  format(entity) {
    if (!this.live(entity)) return "—";
    return [entity.state.replaceAll("_"," "),entity.attributes?.unit_of_measurement].filter(Boolean).join(" ");
  }
  text(id, value) {
    const element = this.get(id);
    if (element.textContent !== value) element.textContent = value;
  }
  notice(message, level = "info") {
    this.text("notice", message);
    this.get("notice").dataset.level = level;
  }
  call(domain, service, entity, data = {}) {
    return this._hass.callService(domain, service, { entity_id: entity.entity_id, ...data });
  }
  async run(key, label, callback) {
    if (this.pending.has(key)) return;
    this.pending.add(key);
    this.notice(label + "…");
    this.update();
    try {
      await callback();
      this.notice(label + " · request sent");
    } catch (error) {
      this.notice(error?.message || String(error), "error");
    } finally {
      this.pending.delete(key);
      this.update();
    }
  }
  canPress(action) {
    const state = this.entity("button", action);
    if (!state || state.state === "unavailable" || this.pending.has(action)) return false;
    if (action === "stop") return true;
    if (!this.online() || this.pending.has("stop")) return false;
    if (action === "start") {
      const profile = this.entity("select","heat_profile");
      return STARTABLE.has(this.mode()) && this.live(profile)
        && (profile.attributes?.options || []).includes(profile.state)
        && !this.pending.size;
    }
    if (action === "add_time" || action === "add_temperature") {
      return BOOSTABLE.has(this.mode()) && !this.pending.size;
    }
    return !this.pending.size;
  }
  press(action) {
    if (!this.canPress(action)) return;
    const profile = this.entity("select", "heat_profile");
    if (action === "start" &&
      !window.confirm(`Start heating with “${profile.state}”? Confirm that you are beside the Peak.`)) return;
    if (action === "power_off" && !window.confirm("Power off the Peak?")) return;
    return this.run(action, ACTIONS[action][0], () => this.call("button", "press", this.entity("button", action)));
  }
  selectProfile(option) {
    const profile = this.entity("select", "heat_profile");
    if (this.canEdit() && this.live(profile) && (profile.attributes?.options || []).includes(option)) {
      this.run("profile", "Selecting profile", () =>
        this.call("select", "select_option", profile, { option }));
    }
  }
  canEdit() { return this.online() && !ACTIVE.has(this.mode()) && !this.pending.size; }
  syncInput(input, state) {
    if (this.shadowRoot.activeElement !== input) input.value = this.live(state) ? state.state : "";
    if (input.type === "number") {
      for (const key of ["min", "max", "step"]) {
        const val = state?.attributes?.[key];
        if (Number.isFinite(val)) input.setAttribute(key, String(val));
        else if (key === "step") input.step = "any";
        else input.removeAttribute(key);
      }
    } else {
      for (const [prop,key] of [["minlength","min"],["maxlength","max"]]) {
        const val = state?.attributes?.[key];
        if (Number.isInteger(val) && val >= 0) input.setAttribute(prop, String(val));
        else input.removeAttribute(prop);
      }
    }
  }
  saveProfile() {
    if (!this.canEdit() || !this.dirty.size) return;
    const fields = this.get("profile-form").elements;
    const edits = [...this.dirty].map(([key, raw]) => {
      const [domain] = PROFILE_FIELDS[key];
      const input = fields.namedItem(key);
      const entity = this.entity(domain, `profile_${this.profileSlot}_${key}`);
      if (!this.live(entity) || !input.checkValidity() || (domain === "number" && !raw.trim())) return null;
      return { key, domain, entity, value: domain === "number" ? Number(raw) : raw };
    });
    if (edits.some((edit) => !edit)) {
      this.notice("Check the profile fields and their allowed ranges.", "error");
      return;
    }
    return this.run("save", "Saving profile", async () => {
      for (const { key, domain, entity, value } of edits) {
        try {
          await this.call(domain, "set_value", entity, { value });
          this.dirty.delete(key);
        } catch (error) {
          throw new Error("Stopped at " + PROFILE_FIELDS[key][1] + ". Earlier changes may have been saved. " + (error?.message || error));
        }
      }
    });
  }
  selectedSlot() {
    const profile = this.entity("select", "heat_profile");
    if (!this.live(profile)) return null;
    const options = profile.attributes?.options || [];
    if (options.filter((name) => name === profile.state).length !== 1) return null;
    const matching = PROFILE_SLOTS.filter((slot) =>
      this.entity("text", `profile_${slot}_name`)?.state === profile.state);
    if (matching.length === 1) return matching[0];
    if (matching.length > 1) return null;
    // The integration emits all four options in slot order. Refuse conflicting
    // names if a partially loaded or renamed profile no longer lines up.
    if (options.length !== PROFILE_SLOTS.length) return null;
    const compatible = PROFILE_SLOTS.every((slot) => {
      const name = this.entity("text", `profile_${slot}_name`);
      return !this.live(name) || name.state === options[slot - 1];
    });
    return compatible ? options.indexOf(profile.state) + 1 : null;
  }
  updatePreset() {
    const slot = this.selectedSlot();
    const temperature = slot && this.entity("number", `profile_${slot}_temperature`);
    const duration = slot && this.entity("number", `profile_${slot}_duration`);
    const seconds = durationSeconds(duration);
    this.text("preset-temp", this.format(temperature));
    this.text("preset-duration", seconds === null ? "—" : clock(seconds));
  }
  syncSession() {
    const mode = this.mode();
    if (!ACTIVE.has(mode)) {
      this.session = undefined;
      return;
    }
    const transition = Date.parse(this.entity("sensor", "operating_state")?.last_changed);
    if (!this.session || (mode === "preheating" && this.session.mode !== mode)) {
      this.session = {
        mode, slot: this.selectedSlot(), started: null, duration: null, boost: null,
        added: 0, observedBoosts: new Set(),
      };
    }
    const session = this.session;
    session.mode = mode;
    session.slot ??= this.selectedSlot();
    if (session.slot) {
      session.duration ??= durationSeconds(this.entity("number", `profile_${session.slot}_duration`));
      session.boost ??= durationSeconds(this.entity("number", `profile_${session.slot}_boost_time`));
    }
    if (mode === "preheating" && Number.isFinite(transition)) session.preheatStarted ??= transition;
    if (mode === "ready" && Number.isFinite(transition)) session.started ??= transition;
    const boostStamp = Date.parse(this.entity("button", "add_time")?.state);
    const since = session.preheatStarted ?? session.started;
    if (BOOSTABLE.has(mode) && Number.isFinite(boostStamp) && Number.isFinite(since) &&
        boostStamp >= since && session.boost && !session.observedBoosts.has(boostStamp)) {
      session.observedBoosts.add(boostStamp);
      session.added += session.boost;
    }
  }
  updateTimer() {
    const session = this.session;
    this.get("session-panel").hidden = !session;
    if (!session) return;
    const total = session.duration === null ? null : session.duration + session.added;
    let label = "Estimated time left";
    let remaining = null;
    if (session.mode === "preheating") {
      label = "Preheating · timer queued";
      remaining = total;
    } else if (session.mode === "finishing") {
      label = "Finishing";
      remaining = total === null ? null : 0;
    } else if (total !== null && session.started !== null) {
      remaining = Math.max(0, total - Math.max(0, (Date.now() - session.started) / 1000));
      if (remaining === 0) label = "Estimate elapsed · device still active";
    } else {
      label = "Session time unavailable";
    }
    this.text("timer-label", label);
    this.text("timer-value", remaining === null ? "—" : clock(remaining));
    const track = this.get("timer-track");
    const fraction = remaining === null || !total ? null : Math.min(1, remaining / total);
    track.hidden = fraction === null;
    if (fraction === null) return;
    track.setAttribute("aria-valuenow", String(Math.round(fraction * 100)));
    this.get("timer-fill").style.transform = `scaleX(${fraction})`;
  }
  updateThermal() {
    const entity = this.entity("sensor", "heater_temperature");
    const celsius = temperatureC(entity);
    const sampleTime = Date.parse(entity?.last_reported || entity?.last_updated);
    const fresh = this.online() && celsius !== null && Number.isFinite(sampleTime)
      && Date.now() - sampleTime <= MAX_TEMP_AGE_MS;
    let level = "unknown", label = "Heat status unavailable",
      note = "Let the chamber cool fully before handling.";
    if (ACTIVE.has(this.mode()) || (fresh && celsius >= HOT_C)) {
      level = "hot";
      label = "Hot · avoid touching the chamber";
      note = "Let it cool fully before handling.";
    } else if (fresh && celsius >= WARM_C) {
      level = "warm";
      label = "Warm chamber reading";
      note = "Give it more time to cool before handling.";
    } else if (fresh) {
      level = "cool";
      label = "Cool chamber reading";
      note = "Check the device before handling. This is a chamber reading only.";
    }
    this.get("thermal").dataset.level = level;
    this.get("thermal").hidden = level === "cool";
    this.get("cool-reading").hidden = level !== "cool";
    this.get("thermal-icon").setAttribute("icon", level === "hot" ? "mdi:alert-outline" : "mdi:thermometer");
    this.text("thermal-label", label);
    this.text("thermal-note", note);
  }
  updateCharge() {
    const state = this.entity("sensor", "charge_state")?.state;
    const source = this.entity("sensor", "charge_source")?.state;
    const charging = source !== "not_charging" && (state === "charging" || state === "topping_up");
    let status;
    if (source === "usb") status = [charging ? "Charging via USB" : "Plugged in", "mdi:power-plug"];
    else if (source === "qi") status = [charging ? "Charging wirelessly" : "On wireless charger", "mdi:battery-charging-wireless"];
    else if (source === "power_dock") status = [charging ? "Charging on dock" : "On dock", "mdi:battery-charging-wireless"];
    else if (source === "not_charging") status = ["On battery", "mdi:battery"];
    else if (charging) status = ["Charging", "mdi:flash"];

    const line = this.get("charge");
    line.hidden = !status;
    line.dataset.charging = String(charging);
    if (!status) return;
    this.text("charge-label", status[0]);
    this.get("charge-icon").setAttribute("icon", charging ? "mdi:flash" : status[1]);
  }
  update() {
    if (!this.config) return;
    this.updatePreset();
    this.syncSession();
    this.updateTimer();
    this.updateThermal();
    const mode = this.mode();
    const active = ACTIVE.has(mode);
    const online = this.online();
    const modeLabel = mode === "ready" ? "Session running" : mode.replaceAll("_", " ");
    this.text("title", this.config.title);
    this.text("status", online ? modeLabel.charAt(0).toUpperCase() + modeLabel.slice(1) : "Offline");
    this.get("lamp").dataset.mode = active ? "active" : online ? "idle" : "offline";
    const temp = this.entity("sensor", "heater_temperature");
    const chamberValue = Number(temp?.state);
    const chamberKnown = this.live(temp) && Number.isFinite(chamberValue);
    this.text("temp", chamberKnown ? String(Math.round(chamberValue)) : "—");
    this.text("temp-unit", chamberKnown ? temp.attributes?.unit_of_measurement || "" : "");
    const target = this.entity("sensor", "target_temperature");
    this.get("target").hidden = !active || !this.live(target);
    this.text("target", "Live target " + this.format(target));
    const battery = this.entity("sensor", "battery");
    const batteryValue = Number(battery?.state);
    const batteryKnown = this.live(battery) && Number.isFinite(batteryValue);
    this.text("battery", batteryKnown ? Math.round(batteryValue) + "%" : "—");
    const meter = this.get("battery-bar");
    meter.hidden = !batteryKnown;
    if (!meter.hidden) meter.value = Math.min(100,Math.max(0,batteryValue));
    this.updateCharge();
    const profile = this.entity("select", "heat_profile");
    const options = profile?.attributes?.options || [];
    const list = this.get("profile");
    const signature = JSON.stringify(options);
    if (signature !== this.profileSignature) {
      list.replaceChildren(new Option("Select profile", ""), ...options.map((value) => new Option(value,value)));
      list.options[0].disabled = true;
      this.profileSignature = signature;
    }
    list.disabled = !this.canEdit() || !this.live(profile) || !options.length;
    if (this.shadowRoot.activeElement !== list && !this.pending.has("profile")) {
      list.value = options.includes(profile?.state) ? profile.state : "";
    }
    this.get("profile-control").hidden = active;
    this.get("preset-values").hidden = active;
    this.get("boost-actions").hidden = !BOOSTABLE.has(mode);
    const startButton = this.shadowRoot.querySelector('[data-action="start"]');
    const stopButton = this.shadowRoot.querySelector('[data-action="stop"]');
    startButton.hidden = active;
    // Keep Stop available if telemetry disappears while the device may be heating.
    stopButton.hidden = STARTABLE.has(mode) && !this.pending.has("start") && !this.pending.has("stop");
    this.shadowRoot.querySelectorAll("[data-action]").forEach((button) => {
      button.disabled = !this.canPress(button.dataset.action);
    });
    for (const [id,domain,key,label] of [["lantern","light","lantern","Lantern"],["stealth","switch","stealth_mode","Stealth"]]) {
      const entity = this.entity(domain,key);
      const button = this.get(id);
      button.disabled = !online || !this.live(entity) || this.pending.has(id);
      this.text(id, label + (this.live(entity) ? " · " + entity.state : " · —"));
      button.setAttribute("aria-pressed", String(entity?.state === "on"));
    }
    const brightness = this.entity("number","led_brightness");
    const brightnessInput = this.get("brightness");
    this.syncInput(brightnessInput, brightness);
    brightnessInput.disabled = !online || !this.live(brightness) || this.pending.has("brightness");
    this.get("brightness-save").disabled = brightnessInput.disabled;
    const form = this.get("profile-form");
    for (const [key,[domain]] of Object.entries(PROFILE_FIELDS)) {
      const state = this.entity(domain, `profile_${this.profileSlot}_${key}`);
      const input = form.elements.namedItem(key);
      this.syncInput(input, state);
      if (this.dirty.has(key) && this.shadowRoot.activeElement !== input) input.value = this.dirty.get(key);
      input.disabled = !this.canEdit() || !this.live(state);
      const unit = state?.attributes?.unit_of_measurement;
      this.shadowRoot.querySelector(`[data-unit="${key}"]`).textContent = unit ? ` (${unit})` : "";
    }
    this.get("slot").disabled = this.pending.has("save");
    this.get("save").disabled = !this.canEdit() || !this.dirty.size;
    this.get("discard").disabled = !this.dirty.size || this.pending.has("save");
    let available = 0;
    for (const key of Object.keys(DIAGNOSTICS)) {
      const state = this.entity("sensor", key);
      const row = this.shadowRoot.querySelector(`[data-stat-row="${key}"]`);
      row.hidden = !this.live(state);
      if (!row.hidden) available++;
      row.querySelector("dd").textContent = this.format(state);
    }
    this.get("no-stats").hidden = Boolean(available);
  }
}
if (!customElements.get("puffco-peak-card")) {
  customElements.define("puffco-peak-card", PuffcoPeakCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type:"puffco-peak-card", name:"Puffco Peak", description:"Puffco Peak status, controls and profile settings." });
}
