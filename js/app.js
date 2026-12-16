import { LEVELS, KNOWN_AREAS } from "./courses.js";
import { evaluate, STATUSES } from "./rules.js";
import { pool, buildPool, courseById, coursesIn, inFolder, courseData, offeringText, offeringLabel, safeUrl, HP_KEYS, cleanReq, EDITABLE } from "./pool.js";
import { P, setProgram, PROGRAMS, PROGRAM_LIST, planYears, programOf } from "./programs.js";
import { FIRST_VERSION, LATEST_VERSION, OLD_COURSES } from "./versions.js";
import { PROFILES } from "./program-i.js";
import * as store from "./store.js";
import { guideHTML } from "./guide.js";
import { eligibility } from "./prereq.js";
import { distFor, DIST_SOURCE } from "./grade-dist.js";

const $ = (sel, root = document) => root.querySelector(sel);
const app = $("#app");
const dlg = $("#dlg");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const initials = (name) => (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const MAX_ROWS = 6;
const { MIN_YEARS, MAX_YEARS } = store;
const THICK_ROWS = 3;
const GRADES = ["3", "4", "5", "G", "VG"];

const ICONS = {
  lock: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>`,
};

const state = {
  user: null,
  plan: store.emptyPlan(),
  mates: [],      // andra studenter i samma program
  allMates: [],   // alla andra studenter
  friends: [],    // user_id för vänner (studenter från andra program som också visas)
  admin: false,   // får godkänna förfrågningar om konto
  requests: null,
  poolRows: { courseRows: [], folderRows: [] },
  grades: {},
  ratings: { mine: {}, all: [] }, // omdömen om kurser: mine per kurs-id, all utan namn
  view: sessionGet("es-view") || "plan",
  year: Number(sessionGet("es-year")) || 4,
  summer: Number(sessionGet("es-summer")) || null, // vald sommar (sommaren efter år N) eller null
  scope: "all",
  picker: null,
  pickerQuery: "",
  pickerTab: "rec", // kursväljarens flik: "rec", ett mapp-id eller "all"
  mateQuery: "",
  poolFolder: "programplanen",
  poolQuery: "",
  poolArea: "",
  poolLevel: "",
  poolSem: "",
  listLevel: "", // filter under Mina kurser
  listArea: "",
  poolSort: sessionGet("es-pool-sort") || "plan",
  // På mobil visas ett halvår i taget. Från början det halvår som pågår nu (jan–jun är VT).
  half: sessionGet("es-half") || (new Date().getMonth() < 6 ? "vt" : "ht"),
  saveState: "",
};

function sessionGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
function sessionSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* ignorera */ } }
const editorName = () => state.plan.name?.trim() || state.user?.email || "Okänd";

// ---------- Program ----------
// Ord för de andra studenterna i ens program: "ESare", "I-studenter" eller "studenter".
const who = () => (P().id === "none" ? "studenter" : P().people);
const Who = () => who()[0].toUpperCase() + who().slice(1);
const one = () => ({ ES: "ESare", I: "I-student" })[P().id] || "student";
const whoN = (n) => `${n} ${n === 1 ? one() : who()}`;

// Byter färger, logga och texter efter programmet.
function applyProgram(id) {
  const prog = setProgram(id, state.plan.start_year);
  document.documentElement.dataset.program = prog.id;
  try { localStorage.setItem("es-program", prog.id); } catch { /* ignorera */ }
  $("#brand-icon").src = prog.icon;
  $("#favicon").href = prog.icon;
  $("#brand-name").textContent = prog.id === "none" ? "Civilingenjör" : prog.name;
  document.title = `${prog.short ? prog.short + " " : ""}Masterplanering`;
  $("#tab-people").textContent = Who();
  const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  $("#footer").innerHTML = `${prog.studyPlanUrl
    ? `Kraven bygger på ${link(prog.eduPlanUrl, "utbildningsplanen")} och ${link(prog.studyPlanUrl, "studieplanen")} för ${esc(prog.code)}, giltiga från HT 2026. `
    : ""}Sidan är ett hjälpmedel. Det är Examensenheten som avgör om du får ut din examen.${prog.section ? ` · ${link(prog.section.url, prog.section.name)}` : ""}`;
  return prog;
}
const savedProgram = () => { try { return localStorage.getItem("es-program") || "ES"; } catch { return "ES"; } };

// Studenter i samma program visas, och vänner från andra program (eget upplägg: alla).
const isFriend = (m) => state.friends.includes(m.user_id);
const otherProgram = (m) => P().id !== "none" && m.program !== P().id;
function filterMates() {
  state.mates = state.allMates.filter((m) => !otherProgram(m) || isFriend(m));
}
const progLabel = (m) => programOf(m.program).name;

async function toggleFriend(m) {
  const add = !isFriend(m);
  try {
    if (add) await store.addFriend(state.user, m.user_id);
    else await store.removeFriend(state.user, m.user_id);
  } catch (e) {
    alert((add ? "Kunde inte lägga till vännen: " : "Kunde inte ta bort vännen: ") + e.message);
    return;
  }
  state.friends = add ? [...state.friends, m.user_id] : state.friends.filter((x) => x !== m.user_id);
  filterMates();
  if (state.view === "mates") renderMates();
  openPerson(m.user_id);
}

// Byter program och bygger om kurspoolen. fresh: nytt konto. setup: { start, now: { y, p }, markDone }
// från steget där man väljer startår; då fylls alla obligatoriska kurser i enligt studieplanerna
// för startåret. Kurser före perioden man läser nu blir klara (om man vill), kurser i perioden
// pågående och senare kurser planerade.
function chooseProgram(id, fresh, setup = null) {
  state.plan.program = id;
  if (setup) state.plan.start_year = setup.start;
  applyProgram(id);
  filterMates();
  buildPool(state.poolRows.courseRows, state.poolRows.folderRows);
  state.poolFolder = "programplanen";
  if (fresh) {
    delete state.plan.isNew;
    if (setup) {
      const now = setup.now.y * 10 + setup.now.p;
      const status = (y, period, span) => {
        if (y * 10 + period + span - 1 < now) return setup.markDone ? "done" : "planned";
        if (y * 10 + period <= now) return "ongoing";
        return "planned";
      };
      for (let y = 1; y <= 5; y++) fillMandatory(y, status, true);
    }
    state.view = "plan";
    state.year = setup ? Math.min(5, Math.max(1, setup.now.y)) : 1;
    state.summer = null;
  }
  changed();
  $("#tabs").hidden = false;
  render();
}

// Var i utbildningen man är just nu, räknat från startåret och dagens datum.
// Läsperioder ungefär: P1 aug–okt, P2 nov–mitten av jan, P3 jan–mars, P4 april–juli.
function studyPosition(start) {
  const d = new Date();
  const m = d.getMonth() + 1;
  const ay = m >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  const p = m >= 7 && m <= 10 ? 1 : m >= 11 || (m === 1 && d.getDate() < 20) ? 2 : m <= 3 ? 3 : 4;
  const y = ay - start + 1;
  if (y < 1) return { y: 1, p: 0 };
  if (y > 5) return { y: 5, p: 4 };
  return { y, p };
}
const academicYearNow = () => { const d = new Date(); return d.getMonth() + 1 >= 7 ? d.getFullYear() : d.getFullYear() - 1; };

// Text om vilken studieplan varje årskurs följer: "år 1 följer planen från HT 2023, år 2 från HT 2024 …"
function versionsText(start) {
  const v = planYears(start);
  const groups = [];
  v.forEach((ver, i) => {
    const g = groups[groups.length - 1];
    if (g && g.ver === ver) g.to = i + 1; else groups.push({ ver, from: i + 1, to: i + 1 });
  });
  const part = (g, i) => `${i === 0 ? "År" : "år"} ${g.from}${g.to > g.from ? "–" + g.to : ""}${i === 0 ? " följer studieplanen" : ""} från HT ${g.ver}`;
  const parts = groups.map(part);
  const text = parts.length > 1 ? parts.slice(0, -1).join(", ") + " och " + parts[parts.length - 1] : parts[0];
  return text + "." + (start < FIRST_VERSION ? ` Sidan har inte studieplanerna från före ${FIRST_VERSION}, så de första åren följer ${FIRST_VERSION} års plan. Kontrollera att rätt kurser blir ifyllda.` : "");
}

const SEM = (p) => (p <= 2 ? "HT" : "VT");

// Steg 2 för ett nytt konto: startår, var man är nu och om tidigare kurser ska bli klara.
function renderSetup(id) {
  const prog = PROGRAMS[id];
  const ayNow = academicYearNow();
  const years = [];
  for (let y = Math.max(ayNow, LATEST_VERSION); y >= 2018; y--) years.push(y);
  // Inget år är förvalt: den som inte väljer får annars innevarande år och fel obligatoriska kurser.
  let start = null;
  let nowTouched = false;
  const nowOptions = (pos) => `
    <option value="1:0" ${pos.p === 0 ? "selected" : ""}>Jag har inte börjat än</option>
    ${[1, 2, 3, 4, 5].map((y) => [1, 2, 3, 4].map((p) => `<option value="${y}:${p}" ${pos.y === y && pos.p === p ? "selected" : ""}>År ${y}, period ${p} (${SEM(p)})</option>`).join("")).join("")}`;
  app.innerHTML = `
    <div class="card choose">
      <div class="setup-head"><img src="${esc(prog.logo)}" alt=""><div><h1>Din studiegång</h1><p class="muted" style="margin:0">${esc(prog.full)}</p></div></div>
      <p>De obligatoriska kurserna ändras lite varje år, och varje årskurs följer studieplanen som gällde det läsåret. Välj när du började så fyller vi i rätt kurser för din årskull.</p>
      <div class="warn-box" role="note"><strong>Fyll i rätt startår.</strong> Det avgör vilka obligatoriska kurser som läggs in, till exempel vilken Strömningsmekanik du läser och vilket år Ekonomistyrning ligger. Välj året du började på programmet, inte året du skapar kontot. Byter du startår senare flyttas inte kurserna som redan ligger i planen.</div>
      <form id="setup-form" class="setup-form">
        <label class="field">Vilket år började du på programmet?
          <select name="start" required><option value="" selected disabled>Välj år</option>${years.map((y) => `<option>${y}</option>`).join("")}</select>
        </label>
        <p class="muted small" id="setup-versions"></p>
        <label class="field">Vilken period läser du nu?
          <select name="now" disabled><option>Välj startår först</option></select>
        </label>
        <label class="check"><input type="checkbox" name="done" checked> Markera obligatoriska kurser före den här perioden som klara</label>
        <p class="muted small" style="margin:0">Kurser i perioden du läser nu blir <em>Läser nu</em> och senare kurser blir <em>Planerad</em>. Har du tagit uppehåll eller läst i en annan takt kan du flytta och ändra kurserna efteråt.</p>
        <div class="dlg-foot">
          <button type="button" class="btn" id="setup-back">Byt program</button>
          <button type="submit" class="btn primary">Skapa min plan</button>
        </div>
      </form>
    </div>`;
  const form = $("#setup-form");
  form.start.onchange = () => {
    start = Number(form.start.value);
    $("#setup-versions").textContent = versionsText(start);
    form.now.disabled = false;
    if (!nowTouched) form.now.innerHTML = nowOptions(studyPosition(start));
  };
  form.now.onchange = () => { nowTouched = true; };
  app.onclick = (ev) => { if (ev.target.closest("#setup-back")) renderChooseProgram(); };
  form.onsubmit = (ev) => {
    ev.preventDefault();
    if (!form.start.value) return form.start.reportValidity();
    const [y, p] = form.now.value.split(":").map(Number);
    chooseProgram(id, true, { start: Number(form.start.value), now: { y, p }, markDone: form.done.checked });
  };
}

function renderChooseProgram() {
  $("#tabs").hidden = true;
  app.innerHTML = `
    <div class="card choose">
      <h1>Vilket program går du?</h1>
      <p class="muted">Programmet styr examenskraven och vilka kurser som rekommenderas. I nästa steg väljer du när du började, så fyller vi i de obligatoriska kurserna. Du kan byta program senare under Min plan.</p>
      <div class="prog-cards">
        ${PROGRAM_LIST.map((p) => `
          <button class="prog-card" data-choose="${esc(p.id)}">
            <img src="${esc(p.logo)}" alt="">
            <strong>${esc(p.name)}</strong>
            <span>${esc(p.full)} (${esc(p.code)})</span>
          </button>`).join("")}
        <button class="prog-card" data-choose="none">
          <span class="prog-none" aria-hidden="true">${ICONS.plus}</span>
          <strong>Fyll i själv</strong>
          <span>Inget program. Du lägger in alla kurser själv och sidan kontrollerar bara de allmänna kraven för civilingenjörsexamen.</span>
        </button>
      </div>
    </div>`;
  app.onclick = (ev) => {
    const b = ev.target.closest("[data-choose]");
    if (!b) return;
    if (b.dataset.choose === "none") chooseProgram("none", true);
    else renderSetup(b.dataset.choose);
  };
}

// ---------- Start och inloggning ----------

async function start() {
  $("#demo-banner").hidden = !store.DEMO;
  applyProgram(savedProgram());
  try {
    state.user = await store.getUser();
  } catch (e) {
    return showError(e);
  }
  // Länk för att återställa lösenordet: visa "välj nytt lösenord" innan något annat.
  state.recovery = store.RECOVERY_LINK && !!state.user;
  await store.onAuthChange(async (user, event) => {
    if (event === "PASSWORD_RECOVERY") { state.user = user; state.recovery = true; renderUser(); $("#tabs").hidden = true; return renderLogin("reset"); }
    const changed = (user?.id || null) !== (state.user?.id || null);
    state.user = user;
    if (changed) await afterLogin();
  });
  await afterLogin();
}

async function afterLogin() {
  renderUser();
  if (!state.user || state.recovery) {
    $("#tabs").hidden = true;
    return renderLogin(state.recovery ? "reset" : "login");
  }
  $("#tabs").hidden = false;
  try {
    const [plan, mates, poolRows, grades, admin, friends, ratings] = await Promise.all([
      store.loadMyPlan(state.user), store.loadClassmates(state.user), store.loadPool(), store.loadGrades(state.user), store.isAdmin(state.user),
      store.loadFriends(state.user),
      store.loadRatings(state.user).catch((e) => { console.warn("Kunde inte läsa omdömen:", e.message); return { mine: {}, all: [] }; }),
    ]);
    // Utan namn syns man inte för andra. Namnet tas från skolmailen (fornamn.efternamn.xxxx@…)
    // eller, för andra adresser, från förfrågan som administratören godkände.
    if (!plan.name.trim()) {
      const name = store.nameFromEmail(state.user.email) || await store.requestedName(state.user);
      if (name) {
        plan.name = name;
        if (!plan.isNew) store.saveMyPlan(state.user, plan).catch((e) => console.warn("Kunde inte spara namnet:", e.message));
      }
    }
    Object.assign(state, { plan, allMates: mates, poolRows, grades, admin, friends, ratings, requests: null });
    applyProgram(plan.program);
    filterMates();
    buildPool(poolRows.courseRows, poolRows.folderRows);
  } catch (e) {
    return showError(e);
  }
  if (state.summer && !state.plan.summers.includes(state.summer)) state.summer = null;
  if (state.year > state.plan.years) state.year = state.plan.years;
  $("#tab-admin").hidden = !state.admin;
  if (state.admin) refreshRequests();
  if (state.view === "admin" && !state.admin) state.view = "plan";
  // Nytt konto: välj program först. År 1–3 fylls sedan i med de obligatoriska kurserna som klara.
  if (state.plan.isNew) return renderChooseProgram();
  render();
}

function showError(e) {
  console.error(e);
  app.innerHTML = `<div class="card msg err">Något gick fel: ${esc(e.message || e)}</div>`;
}

function renderUser() {
  const el = $("#user");
  if (!state.user || store.DEMO) { el.innerHTML = ""; return; }
  el.innerHTML = `<span class="muted hide-sm">${esc(state.user.email)}</span> <button class="btn small" id="logout">Logga ut</button>`;
  $("#logout").onclick = async () => { await flushSaves(); await store.signOut(); state.user = null; state.admin = false; $("#tab-admin").hidden = true; afterLogin(); };
}

// Inloggning med e-post och lösenord. Lägen: login, signup, forgot, reset (nytt lösenord från
// mejllänk) och request (begär konto utan skolmail).
function renderLogin(mode = "login", message = "", email = "") {
  const msg = message ? `<div class="msg ${message.startsWith("!") ? "err" : "ok"}">${esc(message.replace(/^!/, ""))}</div>` : "";
  const remember = (() => { try { return localStorage.getItem("es-remember") !== "0"; } catch { return true; } })();
  const T = {
    login: ["Logga in", "Logga in med din e-post och ditt lösenord.", "Logga in"],
    signup: ["Skapa konto", `Använd din skolmail (@${store.SCHOOL_DOMAIN}).`, "Skapa konto"],
    forgot: ["Glömt lösenordet?", "Ange din e-post så skickar vi en länk där du kan välja ett nytt lösenord.", "Skicka länk"],
    reset: ["Välj nytt lösenord", "Skriv ditt nya lösenord två gånger.", "Spara lösenord"],
    request: ["Begär ett konto", "Har du inte tillgång till din skolmail? Skicka en förfrågan med en annan adress. När vi har sett att du studerar vid Uppsala universitet godkänns adressen och du får ett mejl. Sedan skapar du kontot och väljer lösenord själv.", "Skicka förfrågan"],
  }[mode];
  const pw = (name, label, auto) => `<label class="field">${label}<input type="password" name="${name}" required minlength="8" autocomplete="${auto}"></label>`;
  const requestLink = `<button class="linkish request-link" data-mode="request">Jag har inte tillgång till min skolmail</button>`;
  app.innerHTML = `
    <div class="card login">
      <img src="${esc(P().logo)}" alt="" class="login-logo">
      <h1>${T[0]}</h1>
      <p class="muted">${T[1]}</p>
      <form id="login-form" novalidate>
        ${mode === "request" ? `<label class="field">Namn<input name="name" required maxlength="80" autocomplete="name"></label>` : ""}
        ${mode !== "reset" ? `<label class="field">${mode === "signup" ? "Skolmail" : "E-post"}<input type="email" name="email" required autocomplete="email" value="${esc(email)}" ${mode === "signup" ? `placeholder="fornamn.efternamn.1234@${store.SCHOOL_DOMAIN}"` : ""}></label>` : ""}
        ${mode === "request" ? `
          <label class="field">Program<select name="program">${PROGRAM_LIST.map((p) => `<option value="${esc(p.id)}" ${p.id === P().id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}<option value="annat">Annat program</option></select></label>
          <label class="field">Meddelande (valfritt)<textarea name="message" rows="3" maxlength="500" placeholder="Till exempel vilket år du började, eller varför du inte kommer åt skolmailen."></textarea></label>` : ""}
        ${mode === "login" ? pw("password", "Lösenord", "current-password") : ""}
        ${mode === "signup" || mode === "reset" ? pw("password", mode === "reset" ? "Nytt lösenord (minst 8 tecken)" : "Lösenord (minst 8 tecken)", "new-password") + pw("password2", "Upprepa lösenordet", "new-password") : ""}
        ${mode === "login" || mode === "signup" ? `<label class="check"><input type="checkbox" name="remember" ${remember ? "checked" : ""}> Kom ihåg mig på den här enheten</label>` : ""}
        ${msg}
        <button class="btn primary" type="submit">${T[2]}</button>
      </form>
      <div class="login-links">
        ${mode === "login" ? `<button class="linkish" data-mode="forgot">Glömt lösenordet?</button><button class="linkish" data-mode="signup">Skapa konto</button>` : ""}
        ${mode === "signup" || mode === "forgot" || mode === "request" ? `<button class="linkish" data-mode="login">Tillbaka till inloggningen</button>` : ""}
      </div>
      ${mode === "login" || mode === "signup" ? `<div class="login-links">${requestLink}</div>` : ""}
    </div>`;

  app.onclick = (ev) => {
    const b = ev.target.closest("[data-mode]");
    if (b) renderLogin(b.dataset.mode, "", $('#login-form [name="email"]')?.value || "");
  };
  const form = $("#login-form");
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const em = String(fd.get("email") || "").trim().toLowerCase();
    const p1 = String(fd.get("password") || "");
    const p2 = String(fd.get("password2") || "");
    const keep = fd.get("remember") === "on";
    const fail = (m) => renderLogin(mode, "!" + m, em);
    if (mode !== "reset" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) return fail("Skriv en giltig e-postadress.");
    if ((mode === "signup" || mode === "reset") && p1.length < 8) return fail("Lösenordet måste vara minst 8 tecken.");
    if ((mode === "signup" || mode === "reset") && p1 !== p2) return fail("Lösenorden är inte likadana.");
    if (mode === "login" && !p1) return fail("Skriv ditt lösenord.");
    if (mode === "request" && !String(fd.get("name") || "").trim()) return fail("Skriv ditt namn.");
    if (mode === "request" && store.isSchoolEmail(em)) return fail("Det är en skolmail. Välj Skapa konto i stället, så behövs ingen förfrågan.");
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      if (mode === "login") {
        await store.signIn(em, p1, keep);
        if (store.DEMO) { state.user = await store.getUser(); await afterLogin(); }
      } else if (mode === "signup") {
        const ready = await store.signUp(em, p1, keep);
        if (!ready) renderLogin("login", "Kolla din mejl och klicka på länken för att bekräfta adressen. Sedan kan du logga in.", em);
        else if (store.DEMO) { state.user = await store.getUser(); await afterLogin(); }
      } else if (mode === "forgot") {
        await store.sendPasswordReset(em);
        renderLogin("login", "Om det finns ett konto med den adressen har vi skickat en länk för att välja nytt lösenord.", em);
      } else if (mode === "reset") {
        await store.updatePassword(p1);
        state.recovery = false;
        history.replaceState(null, "", location.pathname);
        await afterLogin();
      } else if (mode === "request") {
        await store.requestAccess({ name: fd.get("name"), email: em, program: fd.get("program"), message: fd.get("message") });
        renderLogin("login", "Tack! Förfrågan är skickad. När adressen är godkänd får du ett mejl. Välj då Skapa konto och använd samma adress.", em);
      }
    } catch (e) {
      fail(e.message);
    }
  };
}

// ---------- Sparande ----------

let saveTimer = null;
function changed() {
  state.saveState = "Sparar…";
  updateSaveState();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    if (!state.user) return;
    try {
      await store.saveMyPlan(state.user, state.plan);
      state.saveState = store.DEMO ? "Sparat i webbläsaren" : "Sparat";
    } catch (e) {
      state.saveState = "Kunde inte spara: " + e.message;
    }
    updateSaveState();
  }, 600);
}
function updateSaveState() {
  const el = $("#save-state");
  if (el) el.textContent = state.saveState;
}

// Sparar direkt om något väntar (vid utloggning eller när sidan stängs).
async function flushSaves() {
  const tasks = [];
  if (saveTimer && state.user) { clearTimeout(saveTimer); saveTimer = null; tasks.push(store.saveMyPlan(state.user, state.plan)); }
  if (gradeTimer && state.user) { clearTimeout(gradeTimer); gradeTimer = null; tasks.push(store.saveGrades(state.user, state.grades)); }
  await Promise.allSettled(tasks);
}
addEventListener("pagehide", () => { flushSaves(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSaves(); });

let gradeTimer = null;
function gradesChanged() {
  clearTimeout(gradeTimer);
  gradeTimer = setTimeout(() => {
    gradeTimer = null;
    if (state.user) store.saveGrades(state.user, state.grades).catch((e) => alert("Kunde inte spara betyg: " + e.message));
  }, 400);
}

// ---------- Hjälpfunktioner för planen ----------

const itemCourse = (it) => (it.code ? courseById(it.code) : null);
const itemName = (it) => itemCourse(it)?.name ?? it.custom?.name ?? (it.snap?.name ? `${it.snap.name} (borttagen ur kurspoolen)` : "Borttagen kurs");
const itemHp = (it) => itemCourse(it)?.hp ?? (Number(it.custom?.hp ?? it.snap?.hp) || 0);
// Kopia av kursens grunddata, så att planen fungerar även om kursen tas bort ur poolen.
const snapOf = (c) => ({ name: c.name, hp: c.hp, level: c.level, teknik: c.teknik });
const rowsOf = (y) => state.plan.rows[y] ?? 3;
const yearItems = (y) => state.plan.items.filter((it) => it.year === y && !it.summer);
const summerItems = (y) => state.plan.items.filter((it) => it.summer && it.year === y).sort((a, b) => a.row - b.row);
const summerHp = (y) => summerItems(y).reduce((s, it) => s + itemHp(it), 0);
const nextSummerRow = (y) => Math.max(-1, ...summerItems(y).map((it) => it.row)) + 1;
const periodText = (it) => (it.summer ? "sommar" : `P${it.period}${it.span > 1 ? "–" + (it.period + it.span - 1) : ""}`);
const whenText = (it) => (it.summer ? `Sommaren efter år ${it.year}` : `År ${it.year} · ${periodText(it)}`);
const yearHp = (y) => yearItems(y).reduce((s, it) => s + itemHp(it), 0);
const thickRowsOf = (y) => Math.min(THICK_ROWS, rowsOf(y));
// Antal rader en kurs tar = studietakt. En rad är 5 hp per period (normal takt är 3 rader).
// Kurser under 10 hp tar alltid en rad. 3 rader = "tjock" kurs som fyller hela perioden.
function heightFor(c, span) {
  if (c.thick) return THICK_ROWS;
  const hp = Number(c.hp) || 0;
  if (hp < 10) return 1;
  return Math.max(1, Math.min(THICK_ROWS, Math.round(hp / (span * 5))));
}
// Fält för ett nytt objekt i planen utifrån kursens höjd
const sizeFields = (c, span) => {
  const h = heightFor(c, span);
  return h >= THICK_ROWS ? { thick: true } : { thick: false, ...(h > 1 ? { h } : {}) };
};
const itemH = (it) => (it.thick ? thickRowsOf(it.year) : it.h || 1);

function cellsOf(it) {
  const rows = it.thick ? [...Array(thickRowsOf(it.year)).keys()] : [...Array(it.h || 1).keys()].map((i) => it.row + i);
  const cells = [];
  for (const r of rows) for (let p = it.period; p < it.period + it.span; p++) cells.push(`${r}:${p}`);
  return cells;
}

function occupied(y, ignoreId) {
  const map = new Map();
  for (const it of yearItems(y)) if (it.id !== ignoreId) for (const c of cellsOf(it)) map.set(c, it);
  return map;
}

function placementError(y, period, row, span, thick, ignoreId, h = 1) {
  if (period + span - 1 > 4) return `Kursen går över ${span} perioder och får inte plats från period ${period}.`;
  if (!thick && row + h > rowsOf(y)) return `Kursen tar ${h} rader (högre studietakt) och får inte plats från rad ${row + 1}.`;
  const occ = occupied(y, ignoreId);
  const rows = thick ? [...Array(thickRowsOf(y)).keys()] : [...Array(h).keys()].map((i) => row + i);
  for (const r of rows) for (let p = period; p < period + span; p++) {
    const other = occ.get(`${r}:${p}`);
    if (other) return `Platsen är upptagen av ${itemName(other)} (period ${p}).`;
  }
  return null;
}

const placedWhere = (id) => state.plan.items.find((it) => it.code === id);

function matesFor(id) {
  return state.mates.map((m) => ({ m, it: m.items.find((x) => x.code === id) })).filter((x) => x.it);
}

// ---------- Navigering ----------

function render() {
  document.querySelectorAll("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.view === state.view));
  app.onclick = null;
  if (state.view === "plan") renderPlan();
  else if (state.view === "pool") renderPool();
  else if (state.view === "grades") renderGrades();
  else if (state.view === "guide") renderGuide();
  else if (state.view === "admin" && state.admin) renderAdmin();
  else renderMates();
}

$("#tabs").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-view]");
  if (!b) return;
  state.view = b.dataset.view;
  sessionSet("es-view", state.view);
  render();
  scrollTo(0, 0);
  if (state.view === "admin" && state.admin) refreshRequests();
});

// ---------- Guide ----------

function renderGuide() {
  app.innerHTML = guideHTML(P());
  app.onclick = (ev) => {
    const a = ev.target.closest('a[href^="#g-"]');
    if (!a) return;
    ev.preventDefault();
    document.querySelector(a.getAttribute("href"))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
}

function showGuide() {
  state.view = "guide";
  sessionSet("es-view", "guide");
  render();
  scrollTo(0, 0);
}

const guideSeen = () => { try { return localStorage.getItem("es-guide-seen") === "1"; } catch { return true; } };
const markGuideSeen = () => { try { localStorage.setItem("es-guide-seen", "1"); } catch { /* ignorera */ } };

// ---------- Min plan ----------

function renderPlan() {
  const y = state.year;
  app.innerHTML = `
    ${guideSeen() ? "" : `
      <div class="welcome card">
        <div><strong>Ny här?</strong> Läs <em>Börja här</em> i guiden. Det är fyra steg och tar en minut.</div>
        <div class="toolbar"><button class="btn small primary" id="open-guide">Läs guiden</button><button class="btn small ghost" id="hide-welcome">Dölj</button></div>
      </div>`}
    <div class="plan-layout">
      <div class="stack">
        <div class="card profile">
          <label class="field">Namn (syns för andra ${who()})
            <input id="p-name" value="${esc(state.plan.name)}" maxlength="80" placeholder="För- och efternamn">
          </label>
          <div class="warn-box small" id="no-name-warn" ${state.plan.name?.trim() ? "hidden" : ""}><strong>Fyll i ditt namn.</strong> Utan namn syns du inte för andra ${who()}, och ingen kan söka fram dig.</div>
          <label class="field">Startår
            <input id="p-year" type="number" min="2010" max="2040" value="${esc(state.plan.start_year ?? "")}" placeholder="t.ex. 2022">
          </label>
          <label class="field">Program
            <select id="p-program">${[...PROGRAM_LIST, PROGRAMS.none].map((p) => `<option value="${esc(p.id)}" ${p.id === P().id ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
          </label>
          <label class="check" title="Kurserna du läser just nu syns alltid för andra ${who()}."><input id="p-hide-done" type="checkbox" ${state.plan.hide_done ? "checked" : ""}> Dölj min plan och avklarade kurser</label>
        </div>

        <nav class="year-tabs" aria-label="Välj år eller sommar">${yearTabs()}</nav>

        <section class="card year-card" id="year-card">${state.summer ? summerCard(state.summer) : yearCard(y)}</section>
      </div>
      <aside class="sidebar card" id="reqs"></aside>
    </div>`;

  renderReqs();
  bindPlan();
}

// Årsflikar med ett plus mellan åren för att lägga till en sommar.
function yearTabs() {
  const sel = state.summer;
  let html = "";
  const last = state.plan.years;
  for (let n = 1; n <= last; n++) {
    const on = !sel && n === state.year;
    html += `<button data-year="${n}" class="${on ? "active" : ""}" aria-current="${on}"><span>År ${n}</span><small>${yearHp(n)} hp</small></button>`;
    if (n === last) break;
    if (state.plan.summers.includes(n)) {
      const son = sel === n;
      html += `<button data-summer="${n}" class="sum-tab ${son ? "active" : ""}" aria-current="${son}" title="Sommaren mellan år ${n} och ${n + 1}"><span class="sum-full">Sommar</span><span class="sum-short" aria-hidden="true">☀</span><small>${summerHp(n)} hp</small></button>`;
    } else {
      html += `<button data-add-summer="${n}" class="add-summer" title="Lägg till sommar mellan år ${n} och ${n + 1}" aria-label="Lägg till sommar mellan år ${n} och ${n + 1}">${ICONS.plus}</button>`;
    }
  }
  if (last < MAX_YEARS) html += `<button data-add-year class="add-year" title="Lägg till ett år (paus eller deltidsstudier)" aria-label="Lägg till år ${last + 1}">${ICONS.plus}<span>År</span></button>`;
  return html;
}

function summerCard(y) {
  const items = summerItems(y);
  return `
    <header class="year-head">
      <h2>Sommar</h2>
      <span class="year-hp">mellan år ${y} och ${y + 1} · ${summerHp(y)} hp</span>
    </header>
    <p class="muted small" style="margin-top:0">Sommaren har bara en period. Här kan du bara lägga sommarkurser.</p>
    <div class="summer-list">
      ${items.map((it) => {
        const icon = it.status === "done" ? ICONS.lock : it.status === "ongoing" ? ICONS.clock : "";
        const e = eligOf(it);
        return `<button class="pill ${it.status}" data-item="${esc(it.id)}" title="${esc(itemName(it))} – ${STATUSES[it.status]}${offPeriod(it) ? ". " + esc(offNote(it)) : ""}${esc(eligTitle(e))}">${lamp(e)}${offPeriod(it) ? WARN : icon}<span class="pill-name">${esc(itemName(it))}</span><span class="hp">${itemHp(it)} hp</span></button>`;
      }).join("")}
      <button class="slot summer-add" id="add-summer-course">${ICONS.plus} Lägg till sommarkurs</button>
    </div>
    <div class="year-actions">
      <span class="spacer"></span>
      <button class="btn small ghost danger" id="remove-summer">Ta bort sommaren</button>
    </div>`;
}

function yearCard(y) {
  const rows = rowsOf(y);
  const items = yearItems(y);
  const occ = occupied(y);
  const ht = 2 * y - 1, vt = 2 * y;

  let cells = "";
  for (let r = 0; r < rows; r++) {
    for (let p = 1; p <= 4; p++) {
      cells += occ.has(`${r}:${p}`)
        ? `<div class="slot taken" data-in="${p <= 2 ? "ht" : "vt"}" style="grid-row:${r + 1};grid-column:${p}"></div>`
        : `<button class="slot" data-in="${p <= 2 ? "ht" : "vt"}" style="grid-row:${r + 1};grid-column:${p}" data-slot="${r}:${p}" aria-label="Lägg till kurs i period ${p}, rad ${r + 1}">${ICONS.plus}<span class="slot-text" aria-hidden="true">Tryck här för att lägga till en kurs</span></button>`;
    }
    const lockedByThick = items.some((it) => it.thick) && r < THICK_ROWS;
    cells += `<button class="row-del" style="grid-row:${r + 1};grid-column:5" data-del-row="${r}" ${rows <= 1 || lockedByThick ? "disabled" : ""} title="Ta bort rad" aria-label="Ta bort rad ${r + 1}">${ICONS.trash}</button>`;
  }

  const pills = items.map((it) => {
    const rowSpan = itemH(it);
    const e = eligOf(it);
    const icon = it.status === "done" ? ICONS.lock : it.status === "ongoing" ? ICONS.clock : "";
    const name = itemName(it);
    return `
      <button class="pill ${it.status} ${it.thick ? "thick" : rowSpan > 1 ? "tall" : ""}" data-item="${esc(it.id)}" data-in="${it.period + it.span - 1 <= 2 ? "ht" : it.period >= 3 ? "vt" : "both"}"
        style="grid-row:${(it.thick ? 0 : it.row) + 1} / span ${rowSpan};grid-column:${it.period} / span ${it.span}"
        title="${esc(name)} – ${STATUSES[it.status]}${offPeriod(it) ? ". " + esc(offNote(it)) : ""}${esc(eligTitle(e))}">
        ${lamp(e)}${offPeriod(it) ? WARN : icon}<span class="pill-name">${esc(name)}</span><span class="hp">${itemHp(it)} hp</span>
      </button>`;
  }).join("");

  return `
    <header class="year-head">
      <h2>År ${y}</h2>
      <span class="year-hp">${yearHp(y)} hp</span>
    </header>
    <div class="half-switch" role="group" aria-label="Visa hösten eller våren">
      <button type="button" data-half="ht" class="${state.half === "ht" ? "active" : ""}">HT · period 1–2</button>
      <button type="button" data-half="vt" class="${state.half === "vt" ? "active" : ""}">VT · period 3–4</button>
    </div>
    <div class="grid-scroll">
      <div class="ygrid-wrap" data-half="${state.half}">
        <div class="terms">
          <span data-in="ht" style="grid-column:1 / span 2">HT · termin ${ht}</span>
          <span data-in="vt" style="grid-column:3 / span 2">VT · termin ${vt}</span>
        </div>
        <div class="periods">${[1, 2, 3, 4].map((p) => `<span data-in="${p <= 2 ? "ht" : "vt"}" style="grid-column:${p}">Period ${p}</span>`).join("")}</div>
        <div class="ygrid" style="grid-template-rows:repeat(${rows}, var(--row-h))">${cells}${pills}</div>
      </div>
    </div>
    <div class="year-actions">
      <button class="btn small" id="add-row" ${rows >= MAX_ROWS ? "disabled" : ""}>${ICONS.plus} Lägg till rad (utökad studietakt)</button>
      <span class="spacer"></span>
      <button class="btn small ghost" id="fill-year">Fyll i obligatoriska kurser</button>
      ${items.length ? `<button class="btn small ghost" id="done-year">Markera året som klart</button>
      <button class="btn small ghost danger" id="clear-year">Töm året</button>` : ""}
      ${y === state.plan.years && y > MIN_YEARS ? `<button class="btn small ghost danger" id="remove-year">Ta bort år ${y}</button>` : ""}
    </div>
`;
}

// Vid byte av år: visa årsflikarna och året högst upp, så att sidan inte hamnar mitt i rutnätet.
function showYearTop() {
  const nav = document.querySelector(".year-tabs");
  if (!nav) return;
  const top = nav.getBoundingClientRect().top + scrollY - (document.querySelector("header")?.offsetHeight || 0) - 8;
  if (Math.abs(scrollY - top) > 4) scrollTo({ top: Math.max(0, top), behavior: "instant" });
}

function bindPlan() {
  $("#p-name").oninput = (e) => {
    state.plan.name = e.target.value;
    $("#no-name-warn").hidden = !!state.plan.name.trim();
    changed();
  };
  $("#p-year").oninput = (e) => {
    const y = Number(e.target.value);
    state.plan.start_year = Number.isInteger(y) && y >= 2010 && y <= 2040 ? y : null;
    changed();
  };
  // Startåret avgör vilka studieplaner som gäller, så kurspoolen och kraven räknas om.
  $("#p-year").onchange = () => {
    setProgram(P().id, state.plan.start_year);
    buildPool(state.poolRows.courseRows, state.poolRows.folderRows);
    renderPlan();
  };
  $("#p-hide-done").onchange = (e) => { state.plan.hide_done = e.target.checked; changed(); };
  $("#p-program").onchange = (e) => {
    const to = PROGRAMS[e.target.value];
    if (!to || to.id === P().id) return;
    const ok = confirm(`Byta till ${to.name}? Examenskraven, programplanen och vilka studenter du ser under fliken för ditt program byts. Kurserna i din plan ligger kvar.`);
    if (!ok) { e.target.value = P().id; return; }
    chooseProgram(to.id, false);
  };

  app.onclick = (ev) => {
    const t = ev.target;
    if (t.closest("#open-guide")) { markGuideSeen(); return showGuide(); }
    const hb = t.closest("[data-half]");
    if (hb && hb.tagName === "BUTTON") {
      state.half = hb.dataset.half;
      sessionSet("es-half", state.half);
      $(".ygrid-wrap").dataset.half = state.half;
      document.querySelectorAll(".half-switch button").forEach((b) => b.classList.toggle("active", b === hb));
      return;
    }
    if (t.closest("#hide-welcome")) { markGuideSeen(); return renderPlan(); }
    const yb = t.closest("[data-year]");
    if (yb) { state.year = Number(yb.dataset.year); selectSummer(null); renderPlan(); return showYearTop(); }
    const sb = t.closest("[data-summer]");
    if (sb) { selectSummer(Number(sb.dataset.summer)); renderPlan(); return showYearTop(); }
    const ab = t.closest("[data-add-summer]");
    if (ab) {
      const n = Number(ab.dataset.addSummer);
      state.plan.summers = [...new Set([...state.plan.summers, n])].sort();
      selectSummer(n);
      changed();
      return renderPlan();
    }
    if (t.closest("[data-add-year]")) {
      const n = state.plan.years + 1;
      if (n > MAX_YEARS) return;
      state.plan.years = n;
      state.plan.rows[n] = 3;
      state.year = n;
      selectSummer(null);
      changed();
      return renderPlan();
    }
    if (t.closest("#remove-year")) {
      const n = state.plan.years;
      if (n <= MIN_YEARS) return;
      // Året och sommaren före det försvinner
      const list = state.plan.items.filter((it) => it.year === n || (it.summer && it.year === n - 1));
      if (list.length && !confirm(`Ta bort år ${n} och ${plural(list.length, "kurs", "kurser")} (${list.map(itemName).join(", ")})?`)) return;
      state.plan.items = state.plan.items.filter((it) => !list.includes(it));
      state.plan.summers = state.plan.summers.filter((x) => x < n - 1);
      delete state.plan.rows[n];
      state.plan.years = n - 1;
      state.year = n - 1;
      selectSummer(null);
      changed();
      return renderPlan();
    }
    if (t.closest("#add-summer-course")) return openPicker({ year: state.summer, period: 1, row: nextSummerRow(state.summer), summer: true });
    if (t.closest("#remove-summer")) {
      const n = state.summer;
      const list = summerItems(n);
      if (list.length && !confirm(`Ta bort sommaren och ${plural(list.length, "kurs", "kurser")} (${list.map(itemName).join(", ")})?`)) return;
      state.plan.items = state.plan.items.filter((it) => !list.includes(it));
      state.plan.summers = state.plan.summers.filter((x) => x !== n);
      selectSummer(null);
      changed();
      return renderPlan();
    }

    const slot = t.closest("[data-slot]");
    if (slot) {
      const [row, period] = slot.dataset.slot.split(":").map(Number);
      return openPicker({ year: state.year, period, row });
    }
    const pill = t.closest("[data-item]");
    if (pill) return openItem(pill.dataset.item);

    const del = t.closest("[data-del-row]");
    if (del && !del.disabled) return deleteRow(state.year, Number(del.dataset.delRow));

    if (t.closest("#add-row")) {
      state.plan.rows[state.year] = Math.min(MAX_ROWS, rowsOf(state.year) + 1);
      changed();
      return renderPlan();
    }
    if (t.closest("#fill-year")) { fillMandatory(state.year, "planned"); return renderPlan(); }
    if (t.closest("#done-year")) {
      yearItems(state.year).forEach((it) => (it.status = "done"));
      changed();
      return renderPlan();
    }
    if (t.closest("#clear-year")) {
      if (!confirm(`Ta bort alla kurser i år ${state.year}?`)) return;
      state.plan.items = state.plan.items.filter((it) => it.year !== state.year || it.summer);
      state.plan.rows[state.year] = 3;
      changed();
      return renderPlan();
    }
  };
}

function selectSummer(n) {
  state.summer = n;
  sessionSet("es-summer", n || "");
  sessionSet("es-year", state.year);
}

function deleteRow(y, r) {
  const victims = yearItems(y).filter((it) => !it.thick && it.row <= r && r < it.row + (it.h || 1));
  if (victims.length && !confirm(`Raden innehåller ${victims.map(itemName).join(", ")}. Ta bort raden och kurserna?`)) return;
  state.plan.items = state.plan.items.filter((it) => !victims.includes(it));
  for (const it of yearItems(y)) if (!it.thick && it.row > r) it.row--;
  state.plan.rows[y] = rowsOf(y) - 1;
  changed();
  renderPlan();
}

function addItem(y, period, row, fields, status = "planned") {
  const it = { id: "i" + uid(), year: y, period, row: fields.thick ? 0 : row, status, ...fields };
  state.plan.items.push(it);
  changed();
  return it;
}

// Lägger in årets obligatoriska kurser (enligt studieplanen) på första lediga plats.
// status: "done"/"planned"/… eller en funktion (år, period, antal perioder) → status
function fillMandatory(y, status, silent = false) {
  const st = (period, span) => (typeof status === "function" ? status(y, period, span) : status);
  const groupsTaken = new Set(state.plan.items.map((it) => courseById(it.code)?.oneOf).filter(Boolean));
  const list = [];
  for (const c of pool.courses) {
    if (!c.inStudyPlan || c.type !== "obl" || c.year !== y || placedWhere(c.id) || !(c.oblPeriods?.length || c.offerings.length)) continue;
    if (c.oneOf) {
      if (groupsTaken.has(c.oneOf)) continue;
      groupsTaken.add(c.oneOf);
    }
    // Perioderna enligt studentens studieplan, annars kursens första tillfälle
    const periods = c.oblPeriods?.length ? c.oblPeriods : c.offerings[0].periods;
    list.push({ c, period: periods[0], span: periods.length });
  }
  list.sort((a, b) => (b.c.thick ? 1 : 0) - (a.c.thick ? 1 : 0) || a.period - b.period || b.span - a.span);

  const skipped = [];
  for (const { c, period, span } of list) {
    if (c.thick) {
      if (placementError(y, period, 0, span, true)) skipped.push(c.name);
      else addItem(y, period, 0, { code: c.id, span, thick: true, snap: snapOf(c) }, st(period, span));
      continue;
    }
    let row = [...Array(rowsOf(y)).keys()].find((r) => !placementError(y, period, r, span, false));
    if (row === undefined) {
      if (rowsOf(y) >= MAX_ROWS) { skipped.push(c.name); continue; }
      state.plan.rows[y] = rowsOf(y) + 1;
      row = rowsOf(y) - 1;
    }
    addItem(y, period, row, { code: c.id, span, thick: false, snap: snapOf(c), ...sizeFields(c, span) }, st(period, span));
  }
  if (skipped.length && !silent) alert(`Fick inte plats med: ${skipped.join(", ")}. Flytta eller ta bort kurser och försök igen.`);
}

// ---------- Kursväljare ----------

function openPicker(ctx) {
  state.picker = ctx;
  state.pickerQuery = "";
  state.pickerTab = "rec";
  renderPicker();
  if (!dlg.open) dlg.showModal();
  $("#pick-q")?.focus();
}

// Äldre kurser som har bytts ut mot en ny kurs (gammal kod → ny kod). Kurspar där den ena
// bara finns i äldre studieplaner, och Strömningsmekanik där båda ligger i samma grupp.
const REPLACED = (() => {
  const old = new Set(Object.values(OLD_COURSES).flat().map(([code]) => code));
  const out = { "1FA529": "1EL016" };
  for (const [a, b] of PROGRAM_LIST.flatMap((p) => p.pairs)) {
    if (old.has(b) && !old.has(a)) out[b] = a;
    else if (old.has(a) && !old.has(b)) out[a] = b;
  }
  return out;
})();
const replacedBy = (c) => { const id = REPLACED[c.code || c.id] || REPLACED[c.id]; return id ? courseById(id) || { name: id, code: id } : null; };
// Samma kurs vid UU och SLU (t.ex. examensarbetet): bara en av dem ska läsas.
const uuSluTwin = (c) => c.oneOf && pool.courses.find((x) => x.id !== c.id && x.oneOf === c.oneOf && x.name.replace(" (SLU)", "") === c.name.replace(" (SLU)", ""));

function courseTags(c) {
  const rep = replacedBy(c);
  const twin = !rep && uuSluTwin(c);
  return `
    <span>${esc(c.code || "")}${c.uni === "SLU" ? " · SLU" : ""}</span><span>${c.hp} hp</span>
    <span class="tag ${String(c.level).startsWith("A") ? "adv" : ""}">${esc(c.level)}</span>
    ${c.type === "obl" ? `<span class="tag obl">Obligatorisk</span>` : ""}
    ${c.type === "ts" ? `<span class="tag ts">Teknik och system</span>` : ""}
    ${c.profile ? `<span class="tag ts" title="Profilering">${esc(c.profile === "both" ? "Båda profileringarna" : PROFILES[c.profile])}</span>` : ""}
    ${rep ? `<span class="tag replaced">Kursen ges ej. Utbytt av ${esc(rep.name)}${rep.code ? ` (${esc(rep.code)})` : ""}</span>` : ""}
    ${twin ? `<span class="tag">Finns vid både UU och SLU, läs en av dem</span>` : ""}`;
}

// "i år 5, period 1–2" eller "på sommaren efter år 3"
const placeText = (it) => (it.summer ? `på sommaren efter år ${it.year}`
  : `i år ${it.year}, period ${it.period}${it.span > 1 ? "–" + (it.period + it.span - 1) : ""}`);

// Var kursen hamnar om man klickar på (år, period, rad). Kursen läggs alltid i de
// perioder den faktiskt ges; klickar man i period 2 på en P1–2-kurs hamnar den i P1–2.
// Är raden upptagen används första lediga rad.
// force: lägg kursen där man klickade även om den inte ges då (offErr = bara perioden är fel).
function slotFor(c, ctx, ignoreId, force = false) {
  if (ctx.summer) {
    if (c.summer || force) return { start: 1, span: 1, row: nextSummerRow(ctx.year), err: null };
    return { err: `Ges inte på sommaren (ges ${offeringText(c).join(", ")}).`, offErr: true };
  }
  const o = c.offerings.find((x) => x.periods.includes(ctx.period));
  let start, span;
  if (o) { start = o.periods[0]; span = o.periods.length; }
  else if (c.anyPeriod) { start = ctx.period; span = 1; }
  else if (force) { start = ctx.period; span = Math.min(c.offerings[0]?.periods.length || 1, 5 - ctx.period); }
  else if (c.summer) return { err: "Sommarkurs. Ges bara på sommaren (plustecknet mellan två år).", offErr: true };
  else return { err: `Ges inte i period ${ctx.period} (ges ${offeringText(c).join(", ")}).`, offErr: true };
  const size = sizeFields(c, span);
  if (size.thick) return { start, span, row: 0, size, err: placementError(ctx.year, start, 0, span, true, ignoreId) };
  const h = size.h || 1;
  const rows = [ctx.row, ...[...Array(rowsOf(ctx.year)).keys()].filter((r) => r !== ctx.row)];
  const row = rows.find((r) => !placementError(ctx.year, start, r, span, false, ignoreId, h));
  if (row === undefined) return { err: placementError(ctx.year, start, Math.min(ctx.row, Math.max(0, rowsOf(ctx.year) - h)), span, false, ignoreId, h) + " Lägg till en rad eller ta bort en kurs." };
  return { start, span, row, size, err: null };
}

// Kurs i samma "en av"-grupp (t.ex. examensarbete UU/SLU) som redan finns i planen.
const groupItem = (c) => c.oneOf && state.plan.items.find((it) => it.code !== c.id && courseById(it.code)?.oneOf === c.oneOf);

function pickEntry(c, ctx) {
  const placed = placedWhere(c.id);
  const replaces = groupItem(c);
  const slot = slotFor(c, ctx, replaces?.year === ctx.year ? replaces.id : undefined);
  const off = !placed && slot.offErr;
  const err = placed ? `Du planerar att läsa den ${placeText(placed)}.` : off ? null : slot.err;
  const probe = !err && !off && !slot.err ? eligibility(state.plan, { id: "probe", code: c.id, year: ctx.year, period: slot.start, span: slot.span, summer: !!ctx.summer, status: "planned" }) : null;
  const eligNote = probe && probe.state !== "ok"
    ? `<span class="pick-elig ${probe.state}">${lamp(probe, true)}${ELIG_TEXT[probe.state]}: ${esc(probe.items.filter((i) => i.state !== "ok").map((i) => i.text).join(", "))}</span>` : "";
  const where = slot.err ? "" : ctx.summer ? "Hamnar på sommaren" : `Hamnar i period ${Number(slot.start)}${slot.span > 1 ? "–" + (Number(slot.start) + Number(slot.span) - 1) : ""}`;
  return `
    <button class="pick ${off ? "off" : ""}" data-pick="${esc(c.id)}" ${off ? 'data-off="1"' : ""} ${err ? "disabled" : ""}>
      <span class="pick-main">
        <span class="pick-name">${esc(c.name)}</span>
        <span class="course-meta">
          ${courseTags(c)}
          <span>Ges ${esc(offeringText(c).join(", "))}</span>
          ${c.year ? `<span>Rek. år ${esc(c.year)}</span>` : ""}
          ${!ctx.summer && !slot.err && slot.size?.thick ? `<span class="tag">Tar alla tre rader</span>` : !ctx.summer && !slot.err && slot.size?.h > 1 ? `<span class="tag">Tar ${slot.size.h} rader</span>` : ""}
        </span>
        ${err ? `<span class="pick-err">${esc(err)}</span>`
          : off ? `<span class="pick-warn">${esc(slot.err)} Klicka för att lägga till ändå.</span>`
          : `<span class="pick-ok">${where}${replaces ? ` · ersätter ${esc(itemName(replaces))}` : ""}</span>${eligNote}`}
      </span>
    </button>`;
}

function renderPicker() {
  const ctx = state.picker;
  const q = state.pickerQuery.trim().toLowerCase();
  const runsHere = (c) => (ctx.summer ? c.summer : c.offerings.some((o) => o.periods.includes(ctx.period)));
  // Kurser man har klarat eller läser nu (själv eller i en annan variant) visas inte.
  const finished = (it) => it && it.status !== "planned";
  const pairOf = (c) => P().pairs.filter((pr) => pr.includes(c.id)).flat().filter((id) => id !== c.id);
  const courses = pool.courses.filter((c) => !finished(placedWhere(c.id)) && !finished(groupItem(c)) && !pairOf(c).some((id) => finished(placedWhere(id))));
  const folderTabs = ctx.summer ? [] : pool.folders.filter((f) => courses.some((c) => inFolder(c, f.id) && (runsHere(c) || c.anyPeriod)));
  if (state.pickerTab !== "rec" && state.pickerTab !== "all" && !folderTabs.some((f) => f.id === state.pickerTab)) state.pickerTab = "rec";
  const tab = state.pickerTab;
  let sections;

  if (q) {
    const hits = courses.filter((c) => c.name.toLowerCase().includes(q) || (c.code || "").toLowerCase().includes(q));
    const ok = hits.filter((c) => runsHere(c) || (!ctx.summer && c.anyPeriod));
    sections = [["Sökresultat", ok], [ctx.summer ? "Ges inte på sommaren" : `Ges inte i period ${ctx.period}`, hits.filter((c) => !ok.includes(c))]];
  } else if (ctx.summer) {
    const here = courses.filter(runsHere);
    sections = [["Sommarkurser", here]];
  } else if (tab === "rec") {
    const here = courses.filter(runsHere);
    sections = [[`Rekommenderat år ${ctx.year}, ges i period ${ctx.period}`, here.filter((c) => c.year === ctx.year)]];
  } else if (tab === "all") {
    const shown = new Set();
    const take = (list) => list.filter((c) => !shown.has(c.id) && shown.add(c.id));
    const here = courses.filter(runsHere);
    sections = [[`Rekommenderat år ${ctx.year}, ges i period ${ctx.period}`, take(here.filter((c) => c.year === ctx.year))]];
    for (const f of pool.folders) sections.push([`${f.name}, ges i period ${ctx.period}`, take(here.filter((c) => inFolder(c, f.id)))]);
    sections.push([`Övriga kurser i period ${ctx.period}`, take(here)]);
    sections.push(["Valfri period", take(courses.filter((c) => c.anyPeriod))]);
  } else {
    const f = pool.folders.find((x) => x.id === tab);
    const inF = courses.filter((c) => inFolder(c, f.id));
    sections = [[`${f.name}, ges i period ${ctx.period}`, inF.filter(runsHere)], ["Valfri period", inF.filter((c) => !runsHere(c) && c.anyPeriod)]];
  }
  const tabsHtml = q || ctx.summer ? "" : `
    <div class="pick-tabs" role="tablist" aria-label="Visa kurser från">
      ${[["rec", `Rekommenderat år ${ctx.year}`], ...folderTabs.map((f) => [f.id, f.name]), ["all", "Alla kurser"]]
        .map(([id, label]) => `<button type="button" role="tab" data-pick-tab="${esc(id)}" class="${tab === id ? "active" : ""}" aria-selected="${tab === id}">${esc(label)}</button>`).join("")}
    </div>`;

  const body = sections
    .filter(([, list]) => list.length)
    .map(([title, list]) => `<h3 class="pick-h">${esc(title)}</h3>${list.map((c) => pickEntry(c, ctx)).join("")}`)
    .join("") || `<p class="muted">${q ? "Inga kurser matchar." : "Inga kurser här ges i den här perioden. Byt flik eller sök."}</p>`;

  dlg.innerHTML = `
    <div class="dlg-head">
      <div>
        <h2>Välj kurs</h2>
        <p class="muted small">${ctx.summer ? `Sommaren mellan år ${ctx.year} och ${ctx.year + 1}` : `År ${ctx.year} · period ${ctx.period} · rad ${ctx.row + 1}`}</p>
      </div>
      <div class="dlg-head-actions">
        <button type="button" class="btn small" data-open-custom>${ICONS.plus} Privat kurs</button>
        <button class="icon-btn" data-close aria-label="Stäng">✕</button>
      </div>
    </div>
    <input type="search" id="pick-q" placeholder="Sök bland alla kurser i kurspoolen" value="${esc(state.pickerQuery)}">
    ${tabsHtml}
    ${state.pickerQuery ? "" : `<p class="muted small" style="margin:6px 0 0">Här visas kurser som ges ${ctx.summer ? "på sommaren" : `i period ${ctx.period}`}. Kurser du har klarat eller läser nu visas inte. Sök för att hitta en kurs som ges en annan period.</p>`}
    <div class="pick-list">${body}</div>
    <details class="custom-box" id="custom-box">
      <summary>Lägg till en privat kurs (syns bara i din plan)</summary>
      <p class="muted small">Vill du att andra ska kunna välja kursen? Lägg till den i Kurspoolen i stället.</p>
      <form id="custom-form" class="custom-form">
        <label class="field wide">Kursnamn<input name="name" required></label>
        <label class="field">Kurskod<input name="code" placeholder="valfritt"></label>
        <label class="field">hp<input name="hp" type="number" min="0.5" step="0.5" required value="5"></label>
        <label class="field">Nivå<select name="level">${LEVELS.map((l) => `<option ${l === "A1N" ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        ${ctx.summer ? "" : `<label class="field">Perioder<select name="span">${[1, 2, 3, 4].map((n) => `<option value="${n}">${n}</option>`).join("")}</select></label>`}
        <label class="check"><input type="checkbox" name="teknik" checked> Huvudområde teknik</label>
        ${ctx.summer ? "" : `<label class="field">Rader (studietakt)<select name="h"><option value="1">1 rad</option><option value="2">2 rader</option><option value="3">3 rader (heltid)</option></select></label>`}
        <p class="pick-err" id="custom-err"></p>
        <button class="btn primary" type="submit">Lägg till</button>
      </form>
    </details>`;

  const qi = $("#pick-q");
  qi.oninput = () => {
    if (!state.picker) return;
    state.pickerQuery = qi.value;
    const pos = qi.selectionStart;
    renderPicker();
    const n = $("#pick-q");
    n.focus();
    n.setSelectionRange(pos, pos);
  };

  $("#custom-form").onsubmit = (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const span = ctx.summer ? 1 : Number(f.get("span"));
    const h = ctx.summer ? 1 : Number(f.get("h")) || 1;
    const thick = h >= THICK_ROWS;
    const err = ctx.summer ? null : placementError(ctx.year, ctx.period, thick ? 0 : ctx.row, span, thick, undefined, h);
    if (err) { $("#custom-err").textContent = err; return; }
    if (!String(f.get("name")).trim()) { $("#custom-err").textContent = "Kursen behöver ett namn."; return; }
    addItem(ctx.year, ctx.summer ? 1 : ctx.period, ctx.summer ? nextSummerRow(ctx.year) : ctx.row, {
      span, thick, ...(h === 2 ? { h } : {}), ...(ctx.summer ? { summer: true } : {}),
      custom: { name: f.get("name").trim(), code: f.get("code").trim(), hp: Number(f.get("hp")), level: f.get("level"), teknik: f.get("teknik") === "on" },
    });
    dlg.close();
    renderPlan();
  };
}

// Varning innan en kurs läggs i en period där den inte ges.
function renderForce(c, ctx) {
  const replaces = groupItem(c);
  const why = slotFor(c, ctx, replaces?.year === ctx.year ? replaces.id : undefined);
  const slot = slotFor(c, ctx, replaces?.year === ctx.year ? replaces.id : undefined, true);
  const where = ctx.summer ? "på sommaren" : `i period ${slot.start}${slot.span > 1 ? "–" + (slot.start + slot.span - 1) : ""}`;
  dlg.innerHTML = `
    <div class="dlg-head">
      <div>
        <h2>Lägga till ändå?</h2>
        <p class="muted small">${ctx.summer ? `Sommaren mellan år ${ctx.year} och ${ctx.year + 1}` : `År ${ctx.year} · period ${ctx.period}`}</p>
      </div>
      <button class="icon-btn" data-close aria-label="Stäng">✕</button>
    </div>
    <div class="warn-box"><strong>${esc(c.name)}</strong> ${esc(why.err || "")}</div>
    <p>Det kan stämma ändå, till exempel om du är registrerad på kursen men läser den på egen hand och skriver tentan i en annan period eller på sommaren, eller om kursen har bytt perioder.</p>
    ${slot.err ? `<p class="pick-err">${esc(slot.err)}</p>` : `<p class="muted small">Kursen hamnar ${where} och markeras med en varning i planen.${replaces ? ` Den ersätter ${esc(itemName(replaces))}.` : ""}</p>`}
    <div class="dlg-foot">
      <button class="btn" data-back>Tillbaka</button>
      <button class="btn primary" data-force="${esc(c.id)}" ${slot.err ? "disabled" : ""}>Lägg till ändå</button>
    </div>`;
}

// Ligger en planerad kurs utanför de perioder den ges? Räknas ut varje gång, så att varningen
// också visas om kursens perioder ändras i kurspoolen. Läser man kursen eller har klarat den
// visas ingen varning.
function offPeriod(it) {
  const c = itemCourse(it);
  if (!c || it.status !== "planned") return false;
  if (it.summer) return !c.summer;
  if (c.anyPeriod) return false;
  return !c.offerings.some((o) => o.periods[0] === it.period && o.periods.length === it.span);
}
const offNote = (it) => `Ligger utanför kursens ordinarie perioder (ges ${offeringText(itemCourse(it)).join(", ")}).`;
const WARN = `<span class="pill-warn" aria-hidden="true">!</span>`;

// Behörighet visas bara för planerade kurser. Röd lampa = inte behörig, gul = behörig
// först när planerade/pågående kurser blir klara.
function eligOf(it) {
  if (it.status !== "planned" || it.eligOk) return null;
  const e = eligibility(state.plan, it);
  return e && e.state !== "ok" ? e : null;
}
const ELIG_TEXT = { missing: "Du är inte behörig enligt planen", pending: "Du blir behörig när planerade kurser är klara" };
// Kort text i kursens hörn
const LAMP_TEXT = { missing: "Ej behörig enligt plan", pending: "Snart behörig" };
// Lampa med texten "Behörighet" i kursens hörn, eller bara en prick (dot = true) i listor.
const lamp = (e, dot = false) => (!e ? "" : dot
  ? `<span class="lamp ${e.state}" aria-hidden="true"></span>`
  : `<span class="lamp-tag ${e.state}" aria-label="${ELIG_TEXT[e.state]}"><i></i>${LAMP_TEXT[e.state]}</span>`);
const eligTitle = (e) => (e ? `. ${ELIG_TEXT[e.state]}: ${e.items.filter((i) => i.state !== "ok").map((i) => i.text).join(", ")}` : "");

// Dialogen används av kursväljaren, kursdetaljer och kurspoolens formulär.
let dlgHandler = null;

// Osparade ändringar: formulär i kurspoolen registrerar sig med guardForm().
// Försöker man stänga med ändringar kvar får man välja att spara, slänga eller fortsätta.
let dlgDirty = null;
const formSnapshot = (form) => JSON.stringify([...new FormData(form)]);
function guardForm(form) {
  const start = formSnapshot(form);
  dlgDirty = () => form.isConnected && formSnapshot(form) !== start;
}
function requestClose() {
  if (!dlgDirty?.()) return dlg.close();
  if (dlg.querySelector(".unsaved")) return;
  dlg.insertAdjacentHTML("beforeend", `
    <div class="unsaved" role="alertdialog" aria-labelledby="unsaved-h">
      <div class="unsaved-box">
        <h3 id="unsaved-h">Du har osparade ändringar</h3>
        <p class="muted">Vill du spara ändringarna innan du stänger?</p>
        <div class="unsaved-actions">
          <button type="button" class="btn ghost" data-unsaved="keep">Fortsätt ändra</button>
          <button type="button" class="btn danger" data-unsaved="discard">Släng ändringar</button>
          <button type="button" class="btn primary" data-unsaved="save">Spara</button>
        </div>
      </div>
    </div>`);
  dlg.querySelector('[data-unsaved="save"]').focus();
}
dlg.addEventListener("cancel", (ev) => {
  if (dlg.querySelector(".unsaved")) { ev.preventDefault(); dlg.querySelector(".unsaved").remove(); return; }
  if (dlgDirty?.()) { ev.preventDefault(); requestClose(); }
});
addEventListener("beforeunload", (ev) => {
  if (dlg.open && dlgDirty?.()) { ev.preventDefault(); ev.returnValue = ""; }
});

// Klick utanför själva dialogrutan (på bakgrunden)
const onBackdrop = (ev) => {
  if (ev.target !== dlg) return false;
  const r = dlg.getBoundingClientRect();
  return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
};

dlg.addEventListener("click", (ev) => {
  const un = ev.target.closest("[data-unsaved]");
  if (un) {
    const choice = un.dataset.unsaved;
    dlg.querySelector(".unsaved")?.remove();
    if (choice === "discard") { dlgDirty = null; dlg.close(); }
    if (choice === "save") dlg.querySelector("form")?.requestSubmit();
    return;
  }
  if (dlg.querySelector(".unsaved")) return;
  if (onBackdrop(ev) || ev.target.closest("[data-close]")) return requestClose();
  const person = ev.target.closest("[data-person]");
  if (person) return openPerson(person.dataset.person);
  if (dlgHandler) return dlgHandler(ev);
  if (ev.target.closest("[data-back]") && state.picker) return renderPicker();
  if (ev.target.closest("[data-open-custom]")) {
    const box = $("#custom-box");
    box.open = true;
    box.scrollIntoView({ behavior: "smooth", block: "start" });
    box.querySelector('[name="name"]').focus({ preventScroll: true });
    return;
  }
  const ptab = ev.target.closest("[data-pick-tab]");
  if (ptab && state.picker) { state.pickerTab = ptab.dataset.pickTab; renderPicker(); dlg.querySelector(".pick-list")?.scrollTo(0, 0); return; }
  const forced = ev.target.closest("[data-force]");
  const pick = forced || ev.target.closest("[data-pick]");
  if (pick && !pick.disabled && state.picker) {
    const c = courseById(forced ? forced.dataset.force : pick.dataset.pick);
    const ctx = state.picker;
    if (pick.dataset.off) return renderForce(c, ctx);
    const replaces = groupItem(c);
    const slot = slotFor(c, ctx, replaces?.year === ctx.year ? replaces.id : undefined, !!forced);
    if (slot.err) { alert(slot.err); return; }
    if (replaces) state.plan.items = state.plan.items.filter((x) => x !== replaces);
    addItem(ctx.year, slot.start, slot.row, { code: c.id, span: slot.span, snap: snapOf(c), ...(ctx.summer ? { summer: true, thick: false } : slot.size) }, replaces?.status || "planned");
    dlg.close();
    renderPlan();
    return;
  }
  const st = ev.target.closest("[data-set-status]");
  if (st) {
    const it = state.plan.items.find((x) => x.id === st.dataset.id);
    it.status = st.dataset.setStatus;
    changed();
    renderPlan();
    // "Läser nu" stänger kursvyn direkt. "Klar" håller den öppen så att man kan ge kursen
    // ett omdöme (om den finns i kurspoolen). "Planerar" håller den öppen.
    if (it.status === "ongoing" || (it.status === "done" && !itemCourse(it))) return dlg.close();
    openItem(it.id);
    if (it.status === "done") dlg.querySelector(".rate-box")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    return;
  }
  const rate = ev.target.closest("[data-rate]");
  if (rate) return rateCourse(rate.dataset.course, Number(rate.dataset.rate), rate.dataset.item);
  const rsave = ev.target.closest("[data-rate-save]");
  if (rsave) return rateCourse(rsave.dataset.course, state.ratings.mine[rsave.dataset.course]?.stars ?? null, rsave.dataset.item);
  const rdel = ev.target.closest("[data-rate-delete]");
  if (rdel) return rateCourse(rdel.dataset.course, null, rdel.dataset.item);
  const eo = ev.target.closest("[data-elig-ok]");
  if (eo) {
    const it = state.plan.items.find((x) => x.id === eo.dataset.eligOk);
    if (eo.checked) it.eligOk = true; else delete it.eligOk;
    changed();
    renderPlan();
    return openItem(it.id);
  }
  const sw = ev.target.closest("[data-swap]");
  if (sw) {
    const it = state.plan.items.find((x) => x.id === sw.dataset.id);
    const alt = courseById(sw.dataset.swap);
    const altOff = alt?.offerings.find((o) => o.periods[0] === it.period && o.periods.length === it.span);
    const fits = it.summer ? alt?.summer : (altOff || alt?.anyPeriod) && heightFor(alt, it.span) === heightFor(itemCourse(it) || {}, it.span);
    if (!alt || placedWhere(alt.id) || !fits) {
      alert("Varianten går inte att byta till på samma plats. Ta bort kursen och välj den andra varianten i kursväljaren.");
      return;
    }
    it.code = alt.id;
    it.snap = snapOf(alt);
    changed();
    renderPlan();
    return openItem(it.id);
  }
  const rm = ev.target.closest("[data-remove]");
  if (rm) {
    state.plan.items = state.plan.items.filter((x) => x.id !== rm.dataset.remove);
    changed();
    dlg.close();
    renderPlan();
  }
});
// Räkna en kurs utanför studieplanen till en profilering (industriell ekonomi)
dlg.addEventListener("change", (ev) => {
  const sel = ev.target.closest("[data-profile-as]");
  if (!sel) return;
  const it = state.plan.items.find((x) => x.id === sel.dataset.profileAs);
  if (!it) return;
  if (sel.value) {
    const ok = confirm(`Har du kontrollerat med programansvarig att ${itemName(it)} får räknas till profileringen ${PROFILES[sel.value]}?\n\nSidan är bara ett hjälpmedel och inte ett officiellt verktyg. Det är programansvarig och Examensenheten som avgör vad som räknas i din examen.`);
    if (!ok) { sel.value = it.profileAs || ""; return; }
    it.profileAs = sel.value;
  } else {
    delete it.profileAs;
  }
  changed();
  renderPlan();
  openItem(it.id);
});

dlg.addEventListener("close", () => { state.picker = null; dlgHandler = null; dlgDirty = null; });

function openDialog(html, handler = null) {
  dlgHandler = handler;
  dlgDirty = null;
  dlg.innerHTML = html;
  if (!dlg.open) dlg.showModal();
}

// ---------- Kursdetaljer i planen ----------

function openItem(id) {
  const it = state.plan.items.find((x) => x.id === id);
  if (!it) return;
  state.picker = null;
  const c = itemCourse(it);
  const x = it.custom || it.snap || {};
  const mates = c ? matesFor(c.id) : [];
  openDialog(`
    <div class="dlg-head">
      <div>
        <h2>${esc(itemName(it))}</h2>
        <p class="muted small">${esc(whenText(it))}${it.thick ? " · tar alla tre rader" : it.h > 1 ? ` · tar ${it.h} rader` : ""}</p>
      </div>
      <button class="icon-btn" data-close aria-label="Stäng">✕</button>
    </div>
    <div class="course-meta">
      ${c ? `${courseTags(c)}${c.areas.map((a) => `<span class="tag">${esc(a)}</span>`).join("")}`
      : `${x.code ? `<span>${esc(x.code)}</span>` : ""}<span>${Number(x.hp) || 0} hp</span><span class="tag">${esc(x.level)}</span>${x.teknik ? `<span class="tag">Teknik</span>` : ""}<span class="tag">${it.custom ? "Privat kurs" : "Borttagen ur kurspoolen"}</span>`}
    </div>
    ${offPeriod(it) ? `<div class="warn-box small">${esc(offNote(it))}</div>` : ""}
    ${c?.prereq ? `<p class="small"><strong>Behörighet:</strong> ${esc(c.prereq)}</p>` : ""}
    ${eligBlock(it)}
    ${c?.note ? `<p class="small muted">${esc(c.note)}</p>` : ""}
    ${c ? distBlock(c) : ""}
    ${c ? ratingSummaryBlock(c.id) : ""}
    ${P().id === "I" && !c?.inStudyPlan ? `
      <h3 class="pick-h">Profilering</h3>
      <label class="field">Räkna kursen till en profilering
        <select data-profile-as="${esc(it.id)}">
          <option value="">Nej</option>
          ${Object.entries(PROFILES).map(([k, n]) => `<option value="${k}" ${it.profileAs === k ? "selected" : ""}>${esc(n)}</option>`).join("")}
        </select>
      </label>
      <p class="muted small" style="margin:4px 0 0">För kurser utanför studieplanen som programansvarig har godkänt inom en profilering.</p>` : ""}
    <h3 class="pick-h">Status</h3>
    <div class="seg" role="group" aria-label="Status">
      ${Object.entries(STATUSES).reverse().map(([k, l]) => `<button data-set-status="${k}" data-id="${esc(it.id)}" class="${it.status === k ? "on" : ""}" aria-pressed="${it.status === k}">${l}</button>`).join("")}
    </div>
    ${c && it.status === "done" ? rateBox(c.id, it.id) : ""}
    ${c ? `<h3 class="pick-h">${Who()} som läser kursen</h3>
      ${mates.length ? `<div class="people">${mates.map(({ m, it: mi }) => personChip(m, mi.status)).join("")}</div>` : `<p class="muted small">Ingen ännu.</p>`}` : ""}
    ${c?.oneOf ? pool.courses.filter((x) => x.oneOf === c.oneOf && x.id !== c.id).map((alt) => `
      <h3 class="pick-h">Byt variant</h3>
      <button class="btn small" data-swap="${esc(alt.id)}" data-id="${esc(it.id)}">Byt till ${esc(alt.name)} (${esc(alt.code)})</button>`).join("") : ""}
    <div class="dlg-foot">
      <button class="btn danger" data-remove="${esc(it.id)}">Ta bort från planen</button>
      <button class="btn" data-close>Klar</button>
    </div>`);
}

// ---------- Omdömen och betygsfördelning ----------

// Snitt och kommentarer för en kurs från allas omdömen (utan namn)
function ratingOf(courseId) {
  const list = state.ratings.all.filter((r) => r.course_id === courseId);
  if (!list.length) return null;
  const avg = list.reduce((s, r) => s + r.stars, 0) / list.length;
  const comments = list.filter((r) => r.comment?.trim()).sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));
  return { avg, n: list.length, comments };
}

const fmtAvg = (x) => x.toFixed(1).replace(".", ",");
const starText = (n) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

function ratingTag(courseId) {
  const r = ratingOf(courseId);
  return r ? `<span class="tag stars" title="Snitt ${fmtAvg(r.avg)} av 5 från ${plural(r.n, "omdöme", "omdömen")}">★ ${fmtAvg(r.avg)} <small>(${r.n})</small></span>` : "";
}

function ratingSummaryBlock(courseId, max = 5) {
  const r = ratingOf(courseId);
  if (!r) return "";
  return `
    <div class="rating-sum">
      <div><span class="stars-big" aria-hidden="true">${starText(r.avg)}</span> <strong>${fmtAvg(r.avg)}</strong> <span class="muted small">av 5 · ${plural(r.n, "omdöme", "omdömen")}</span></div>
      ${r.comments.length ? `<ul class="comments">${r.comments.slice(0, max).map((x) => `<li><span class="stars-small" aria-label="${x.stars} av 5">${starText(x.stars)}</span> ${esc(x.comment)}</li>`).join("")}</ul>` : ""}
    </div>`;
}

// Mitt omdöme om en klar kurs: 0–5 stjärnor och en kort mening
function rateBox(courseId, itemId) {
  const mine = state.ratings.mine[courseId];
  const cur = mine?.stars;
  const attrs = `data-course="${esc(courseId)}" data-item="${esc(itemId)}"`;
  return `
    <div class="rate-box">
      <h3 class="pick-h" style="margin-top:0">Ditt omdöme</h3>
      <p class="muted small" style="margin:0 0 6px">Hur var kursen i stort? Andra ser omdömet utan ditt namn.</p>
      <div class="rate-stars" role="group" aria-label="Stjärnor">
        <button type="button" class="star-zero ${cur === 0 ? "on" : ""}" data-rate="0" ${attrs} aria-pressed="${cur === 0}" title="0 stjärnor">0</button>
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star ${cur != null && n <= cur ? "on" : ""}" data-rate="${n}" ${attrs} aria-label="${n} av 5" aria-pressed="${cur === n}">★</button>`).join("")}
        <span class="muted small">${cur == null ? "Inte betygsatt" : `${cur} av 5`}</span>
      </div>
      <div class="rate-comment">
        <input id="rate-comment" maxlength="${store.COMMENT_MAX}" placeholder="En kort mening om kursen (valfritt)" value="${esc(mine?.comment || "")}">
        <button type="button" class="btn small" data-rate-save ${attrs} ${cur == null ? "disabled title=\"Välj stjärnor först\"" : ""}>Spara</button>
      </div>
      ${mine ? `<button type="button" class="btn small ghost danger" data-rate-delete ${attrs}>Ta bort mitt omdöme</button>` : ""}
      ${state.ratings.missing ? `<p class="warn-box small">Omdömen kan inte sparas än. Administratören behöver köra den nya delen av schema.sql i Supabase.</p>` : ""}
    </div>`;
}

async function rateCourse(courseId, stars, itemId) {
  const comment = stars == null ? "" : ($("#rate-comment")?.value || "").trim();
  try {
    await store.saveRating(state.user, courseId, stars, comment);
  } catch (e) {
    alert("Kunde inte spara omdömet: " + (e.message || e));
    return;
  }
  const r = state.ratings;
  r.all = r.all.filter((x) => !(x.course_id === courseId && x.mine));
  if (stars == null) delete r.mine[courseId];
  else {
    r.mine[courseId] = { stars, comment };
    r.all.push({ course_id: courseId, stars, comment, updated_at: new Date().toISOString(), mine: true });
  }
  if (itemId) openItem(itemId);
}

// Betygsfördelningen från Ladok som en stapel
function distBlock(c) {
  const d = distFor(c.code, c.id);
  if (!d) return "";
  const note = `${d.n.toLocaleString("sv-SE")} studenter${d.from ? `, gäller ${esc(d.from)}` : ""} · ${esc(DIST_SOURCE)}`;
  if (d.scale === "G") return `<div class="dist"><strong class="small">Betygsfördelning</strong><p class="small" style="margin:2px 0">Betygsskalan är bara godkänd (G) eller underkänd. <span class="muted">${d.n.toLocaleString("sv-SE")} studenter har fått G${d.from ? `, gäller ${esc(d.from)}` : ""} · ${esc(DIST_SOURCE)}</span></p></div>`;
  return `
    <div class="dist">
      <strong class="small">Betygsfördelning</strong>
      <div class="dist-bar" role="img" aria-label="${d.parts.map((p) => `Betyg ${p.grade}: ${p.pct.toFixed(0)} procent`).join(", ")}">
        ${d.parts.map((p) => `<span class="g${p.grade}" style="width:${p.pct.toFixed(1)}%" title="Betyg ${p.grade}: ${p.pct.toFixed(0)} % (${p.n.toLocaleString("sv-SE")} studenter)">${p.pct >= 12 ? `${p.grade}: ${p.pct.toFixed(0)} %` : ""}</span>`).join("")}
      </div>
      <p class="muted small" style="margin:2px 0 0">${note}. Underkända räknas inte.</p>
    </div>`;
}

function eligBlock(it) {
  if (it.status !== "planned") return "";
  const e = eligibility(state.plan, it);
  if (!e) return "";
  const icon = { ok: "✓", pending: "…", missing: "✗" };
  const head = it.eligOk ? "Du har markerat att du är behörig." : e.state === "ok" ? "Du är behörig." : ELIG_TEXT[e.state] + ".";
  return `
    <div class="elig-box ${it.eligOk ? "ok" : e.state}">
      <strong>${it.eligOk ? "" : lamp(e.state === "ok" ? null : e, true)} ${esc(head)}</strong>
      <ul>${e.items.map((i) => `<li class="${i.state}"><span>${icon[i.state]}</span>${esc(i.text)}${i.detail && i.state !== "ok" ? ` <span class="muted">(${esc(i.detail)})</span>` : ""}</li>`).join("")}</ul>
      <p class="muted small">Kontrollen räknar bara hp och kurser i din plan som slutar före kursen. Krav som gymnasiekurser och Engelska 6 kontrolleras inte.</p>
      <label class="check small"><input type="checkbox" data-elig-ok="${esc(it.id)}" ${it.eligOk ? "checked" : ""}> Jag är behörig ändå (till exempel tillgodoräknat eller dispens)</label>
    </div>`;
}

// ---------- Examenskrav ----------

// hp per huvudområde, klart och i hela planen (varje kurs räknas en gång)
function areaTotals() {
  const seen = new Set();
  const out = new Map();
  const add = (area, hp, done) => {
    if (!out.has(area)) out.set(area, { done: 0, all: 0 });
    const o = out.get(area);
    o.all += hp;
    if (done) o.done += hp;
  };
  for (const it of state.plan.items) {
    const key = it.code || it.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = itemCourse(it);
    const x = c || it.custom || it.snap || {};
    const hp = itemHp(it);
    const areas = c ? c.areas : x.teknik ? ["Teknik"] : [];
    for (const a of areas) add(a, hp, it.status === "done");
    if (String(x.level || "").startsWith("A")) add("Avancerad nivå", hp, it.status === "done");
  }
  return out;
}

function areaPanel() {
  const t = areaTotals();
  const main = ["Teknik", "Matematik", "Fysik"];
  const rest = [...t.keys()].filter((a) => !main.includes(a) && a !== "Avancerad nivå").sort((a, b) => t.get(b).all - t.get(a).all);
  const row = (a, cls = "") => {
    const v = t.get(a) || { done: 0, all: 0 };
    return `<tr class="${cls}"><td>${esc(a)}</td><td>${v.done}</td><td>${v.all}</td></tr>`;
  };
  let open = false;
  try { open = sessionStorage.getItem("es-areas-open") === "1"; } catch { /* ignorera */ }
  return `
    <details class="area-panel" id="area-panel" ${open ? "open" : ""}>
      <summary>Hp per huvudområde</summary>
      <table>
        <thead><tr><th>Huvudområde</th><th>Klart</th><th>I planen</th></tr></thead>
        <tbody>
          ${main.map((a) => row(a, "main")).join("")}
          ${row("Avancerad nivå", "adv")}
          ${rest.map((a) => row(a)).join("")}
        </tbody>
      </table>
      <p class="muted small">En kurs kan ha flera huvudområden och räknas då till alla.</p>
    </details>`;
}

function renderReqs() {
  const all = evaluate(state.plan, ["done", "ongoing", "planned"]);
  const done = evaluate(state.plan, ["done"]);
  const shown = state.scope === "done" ? done : all;
  const left = shown.checks.filter((c) => !c.ok).length;

  const rows = shown.checks.map((ch, i) => {
    const pctPlan = Math.min(100, (all.checks[i].value / ch.target) * 100);
    const pctDone = Math.min(100, (done.checks[i].value / ch.target) * 100);
    const value = ch.id === "mandatory" ? (ch.ok ? "Klart" : `${ch.missing.length} saknas`) : `${ch.value} / ${ch.target} ${ch.unit}`;
    return `
      <div class="req ${ch.ok ? "ok" : "bad"}">
        <div class="req-head">
          <span class="req-icon">${ch.ok ? "✓" : "✗"}</span>
          <span class="req-label">${esc(ch.label)}</span>
          <span class="req-value">${value}</span>
        </div>
        ${ch.id !== "mandatory" ? `<div class="bar"><i class="plan" style="width:${pctPlan}%"></i><i class="done" style="width:${pctDone}%"></i></div>` : ""}
        ${ch.detail && (!ch.ok || ch.id === "ts") ? `<div class="req-detail">${esc(ch.detail)}</div>` : ""}
      </div>`;
  }).join("");

  $("#reqs").innerHTML = `
    <h2>Examenskrav</h2>
    <div class="scope">
      <button class="btn small ${state.scope === "all" ? "primary" : ""}" data-scope="all">Hela planen</button>
      <button class="btn small ${state.scope === "done" ? "primary" : ""}" data-scope="done">Bara klara kurser</button>
    </div>
    <div class="verdict ${shown.allOk ? "ok" : "bad"}">
      <span class="big">${shown.allOk ? "✓" : left}</span>
      <div>
        <strong>${shown.allOk ? "Uppfyller examenskraven" : `${left} krav är inte uppfyllda`}</strong>
        <span>${state.scope === "done" ? `${done.total} hp klara` : `${all.total} hp i planen · ${done.total} hp klara`}</span>
      </div>
    </div>
    ${rows}
    <div class="legend"><span><i style="background:var(--ok)"></i>Klart</span><span><i style="background:var(--accent);opacity:.35"></i>Läser/planerat</span></div>
    ${shown.warnings.length ? `<div class="warnings">${shown.warnings.map((w) => `<div>${esc(w)}</div>`).join("")}</div>` : ""}
    ${areaPanel()}
    <p class="save-state" id="save-state">${esc(state.saveState)}</p>`;

  $("#area-panel").addEventListener("toggle", (e) => { try { sessionStorage.setItem("es-areas-open", e.target.open ? "1" : ""); } catch { /* ignorera */ } });
  $("#reqs").querySelectorAll("[data-scope]").forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); state.scope = b.dataset.scope; renderReqs(); }));
}

// ---------- Kurspoolen ----------

const folderHp = (id) => coursesIn(id).reduce((s, c) => s + c.hp, 0);

function renderPool() {
  if (state.poolFolder !== "all" && !pool.folders.some((f) => f.id === state.poolFolder)) state.poolFolder = pool.folders[0]?.id || "all";
  const fid = state.poolFolder;
  const folder = pool.folders.find((f) => f.id === fid);
  const q = state.poolQuery.trim().toLowerCase();
  let list = fid === "all" ? pool.courses : coursesIn(fid);
  list = list.filter((c) =>
    (!q || c.name.toLowerCase().includes(q) || (c.code || "").toLowerCase().includes(q)) &&
    (!state.poolArea || c.areas.includes(state.poolArea)) &&
    (!state.poolLevel || String(c.level).startsWith(state.poolLevel)) &&
    (!state.poolSem || (state.poolSem === "any" ? c.anyPeriod || c.summer : c.offerings.some((o) => o.sem === state.poolSem))));
  const byPlan = (a, b) => (a.year ?? 9) - (b.year ?? 9) || (a.offerings[0]?.periods[0] ?? 9) - (b.offerings[0]?.periods[0] ?? 9) || a.name.localeCompare(b.name, "sv");
  if (state.poolSort === "stars") {
    // Högst snitt först, kurser utan omdömen sist. Lika snitt: flest omdömen först.
    const rt = new Map(list.map((c) => [c.id, ratingOf(c.id)]));
    list.sort((a, b) => (rt.get(b.id)?.avg ?? -1) - (rt.get(a.id)?.avg ?? -1) || (rt.get(b.id)?.n ?? 0) - (rt.get(a.id)?.n ?? 0) || byPlan(a, b));
  } else if (state.poolSort === "name") list.sort((a, b) => a.name.localeCompare(b.name, "sv"));
  else list.sort(byPlan);

  const areas = [...new Set(pool.courses.flatMap((c) => c.areas))].sort((a, b) => a.localeCompare(b, "sv"));

  app.innerHTML = `
    <div class="pool-layout">
      <aside class="folders">
        <button class="folder ${fid === "all" ? "active" : ""}" data-folder="all">${ICONS.grid}<span>Alla kurser</span><small>${pool.courses.length}</small></button>
        ${pool.folders.map((f) => `
          <button class="folder ${fid === f.id ? "active" : ""}" data-folder="${esc(f.id)}">${ICONS.folder}<span>${esc(f.name)}</span><small>${coursesIn(f.id).length}</small></button>`).join("")}
        <button class="btn small ghost" id="new-folder">${ICONS.plus} Ny mapp</button>
      </aside>
      <section class="stack">
        <div class="card folder-head">
          <div class="folder-title">
            <h1>${fid === "all" ? "Alla kurser" : esc(folder.name)}</h1>
            <span class="muted">${plural(list.length, "kurs", "kurser")}${fid !== "all" ? ` · totalt ${folderHp(fid)} hp` : ""}</span>
          </div>
          <p class="folder-desc">${fid === "all" ? "Alla kurser i kurspoolen, från alla mappar." : esc(folder.description) || `<span class="muted">Ingen beskrivning.</span>`}</p>
          <div class="toolbar">
            ${fid !== "all" && !folder.virtual ? `<button class="btn small" id="edit-folder">Ändra mapp</button>` : ""}
            <button class="btn small primary" id="new-course">${ICONS.plus} Ny kurs${fid !== "all" && !folder.virtual ? " i mappen" : ""}</button>
            ${folder?.updated_by ? `<span class="muted small">Senast ändrad av ${esc(folder.updated_by)}</span>` : ""}
          </div>
        </div>
        <div class="toolbar">
          <input type="search" id="pool-q" placeholder="Sök kursnamn eller kurskod" value="${esc(state.poolQuery)}">
          <select id="pool-area" aria-label="Huvudområde"><option value="">Alla huvudområden</option>${areas.map((a) => `<option ${a === state.poolArea ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>
          <select id="pool-level" aria-label="Nivå"><option value="">Alla nivåer</option><option value="G" ${state.poolLevel === "G" ? "selected" : ""}>Grundnivå</option><option value="A" ${state.poolLevel === "A" ? "selected" : ""}>Avancerad nivå</option></select>
          <select id="pool-sort" aria-label="Sortera">${[["plan", "Sortera: år och period"], ["stars", "Sortera: flest stjärnor"], ["name", "Sortera: namn"]].map(([v, l]) => `<option value="${v}" ${state.poolSort === v ? "selected" : ""}>${l}</option>`).join("")}</select>
          <select id="pool-sem" aria-label="Termin"><option value="">HT och VT</option>${[["HT", "Höstterminen"], ["VT", "Vårterminen"], ["any", "Valfri period/sommar"]].map(([v, l]) => `<option value="${v}" ${state.poolSem === v ? "selected" : ""}>${l}</option>`).join("")}</select>
        </div>
        <div class="pool-list">
          ${list.length ? list.map(poolCourseCard).join("") : `<div class="card empty">Inga kurser matchar.</div>`}
        </div>
      </section>
    </div>`;

  bindPool();
}

function poolCourseCard(c) {
  const mine = placedWhere(c.id);
  const folders = pool.folders.filter((f) => inFolder(c, f.id));
  return `
    <details class="card pool-course">
      <summary>
        <div class="pc-main">
          <div class="course-name">${esc(c.name)}</div>
          <div class="course-meta">
            ${courseTags(c)}
            ${c.areas.map((a) => `<span class="tag area">${esc(a)}</span>`).join("")}
          </div>
        </div>
        <div class="pc-side">
          ${offeringText(c).map((t) => `<span class="sem">${esc(t)}</span>`).join("")}
          ${ratingTag(c.id)}
          ${mine ? `<span class="tag ts">I din plan</span>` : ""}
        </div>
      </summary>
      <div class="pc-body">
        <div class="pc-prereq"><strong>Behörighet</strong><p>${c.prereq ? esc(c.prereq) : `<span class="muted">Inte ifyllt ännu. Klicka på Ändra och lägg till.</span>`}</p></div>
        ${c.note ? `<p class="small muted">${esc(c.note)}</p>` : ""}
        ${distBlock(c)}
        ${ratingSummaryBlock(c.id, 10)}
        <div class="course-meta">
          ${c.year ? `<span>Rekommenderat år ${esc(c.year)}</span>` : ""}
          ${folders.map((f) => `<span class="tag">${ICONS.folder} ${esc(f.name)}</span>`).join("")}
          ${safeUrl(c.url) ? `<a href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener noreferrer">Kurssida ↗</a>` : ""}
          ${c.updated_by ? `<span>Ändrad av ${esc(c.updated_by)}</span>` : ""}
        </div>
        <div class="toolbar">
          ${mine ? `<button class="btn small" data-goto-item="${esc(mine.id)}">Visa i min plan (${esc(placeText(mine).replace(/^i /, ""))})</button>`
            : `<button class="btn small primary" data-add-to-plan="${esc(c.id)}">${ICONS.plus} Lägg till i min plan</button>`}
          <button class="btn small" data-course-folders="${esc(c.id)}">${ICONS.folder} Lägg i mapp</button>
          <button class="btn small" data-edit-course="${esc(c.id)}">${state.admin ? "Ändra" : "Föreslå ändring"}</button>
          ${pool.overridden.has(c.id) ? `<button class="btn small ghost" data-reset-course="${esc(c.id)}">Återställ till studieplanen</button>` : ""}
          ${!pool.seedIds.has(c.id) ? `<button class="btn small ghost danger" data-delete-course="${esc(c.id)}">Ta bort kursen</button>` : ""}
        </div>
      </div>
    </details>`;
}

function bindPool() {
  const rerenderKeepFocus = (id) => {
    const el = $(id);
    const pos = el.selectionStart;
    renderPool();
    const n = $(id);
    n.focus();
    if (pos != null) n.setSelectionRange(pos, pos);
  };
  $("#pool-q").oninput = (e) => { state.poolQuery = e.target.value; rerenderKeepFocus("#pool-q"); };
  $("#pool-area").onchange = (e) => { state.poolArea = e.target.value; renderPool(); };
  $("#pool-level").onchange = (e) => { state.poolLevel = e.target.value; renderPool(); };
  $("#pool-sem").onchange = (e) => { state.poolSem = e.target.value; renderPool(); };
  $("#pool-sort").onchange = (e) => { state.poolSort = e.target.value; sessionSet("es-pool-sort", state.poolSort); renderPool(); };

  app.onclick = async (ev) => {
    const t = ev.target;
    const f = t.closest("[data-folder]");
    if (f) { state.poolFolder = f.dataset.folder; return renderPool(); }
    if (t.closest("#new-folder")) return openFolderEditor(null);
    if (t.closest("#edit-folder")) return openFolderEditor(pool.folders.find((x) => x.id === state.poolFolder));
    if (t.closest("#new-course")) return openCourseEditor(null);
    const e1 = t.closest("[data-edit-course]");
    if (e1) return openCourseEditor(courseById(e1.dataset.editCourse));
    const add = t.closest("[data-add-to-plan]");
    if (add) return openAddToPlan(courseById(add.dataset.addToPlan));
    const go = t.closest("[data-goto-item]");
    if (go) return gotoItem(go.dataset.gotoItem);
    const e2 = t.closest("[data-course-folders]");
    if (e2) return openFolderPicker(courseById(e2.dataset.courseFolders));
    const e3 = t.closest("[data-reset-course]");
    if (e3 && confirm("Återställ kursen till uppgifterna från studieplanen? Ändringar och mappval försvinner.")) {
      await poolWrite(() => store.deletePoolCourse(e3.dataset.resetCourse), () => {
        state.poolRows.courseRows = state.poolRows.courseRows.filter((r) => r.id !== e3.dataset.resetCourse);
      });
    }
    const e4 = t.closest("[data-delete-course]");
    if (e4) {
      const c = courseById(e4.dataset.deleteCourse);
      const users = matesFor(c.id).length + (placedWhere(c.id) ? 1 : 0);
      const warn = users ? `\n\n${users} student${users > 1 ? "er" : ""} har kursen i sin plan. Den finns kvar där men går inte längre att välja.` : "";
      if (!confirm(`Ta bort ${c.name} ur kurspoolen för alla?${warn}`)) return;
      await poolWrite(() => store.deletePoolCourse(c.id), () => {
        state.poolRows.courseRows = state.poolRows.courseRows.filter((r) => r.id !== c.id);
      });
    }
  };
}

// Kör en skrivning mot poolen, uppdatera lokalt och rita om.
async function poolWrite(save, applyLocal) {
  try {
    await save();
    applyLocal();
    buildPool(state.poolRows.courseRows, state.poolRows.folderRows);
    renderPool();
    return true;
  } catch (e) {
    alert("Kunde inte spara: " + e.message);
    return false;
  }
}

async function saveCourse(c) {
  const row = { id: c.id, data: courseData(c), updated_by: editorName(), updated_at: new Date().toISOString() };
  return poolWrite(() => store.savePoolCourse(row.id, row.data, row.updated_by), () => {
    state.poolRows.courseRows = [...state.poolRows.courseRows.filter((r) => r.id !== row.id), row];
  });
}

function openFolderEditor(folder) {
  const isNew = !folder;
  openDialog(`
    <form id="folder-form">
      <div class="dlg-head">
        <h2>${isNew ? "Ny mapp" : "Ändra mapp"}</h2>
        <button type="button" class="icon-btn" data-close aria-label="Stäng">✕</button>
      </div>
      <div class="form-grid">
        <label class="field wide">Namn<input name="name" required maxlength="80" value="${esc(folder?.name)}"></label>
        <label class="field wide">Beskrivning<textarea name="description" rows="4" maxlength="1000">${esc(folder?.description)}</textarea></label>
      </div>
      <div class="dlg-foot">
        ${!isNew && !folder.builtin ? `<button type="button" class="btn danger" id="delete-folder">Ta bort mappen</button>` : "<span></span>"}
        <button class="btn primary" type="submit">Spara</button>
      </div>
    </form>`, async (ev) => {
    if (ev.target.closest("#delete-folder")) {
      if (!confirm(`Ta bort mappen ${folder.name}? Kurserna finns kvar i kurspoolen.`)) return;
      dlg.close();
      await poolWrite(() => store.deletePoolFolder(folder.id), () => {
        state.poolRows.folderRows = state.poolRows.folderRows.filter((r) => r.id !== folder.id);
        state.poolFolder = pool.folders[0]?.id || "all";
      });
    }
  });
  guardForm($("#folder-form"));
  $("#folder-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const name = fd.get("name").trim();
    if (!name) { alert("Mappen behöver ett namn."); return; }
    const f = { id: folder?.id || "m-" + uid(), name, description: fd.get("description").trim(), sort: folder?.sort ?? 100 };
    const row = { ...f, updated_by: editorName(), updated_at: new Date().toISOString() };
    dlg.close();
    await poolWrite(() => store.savePoolFolder(f, row.updated_by), () => {
      state.poolRows.folderRows = [...state.poolRows.folderRows.filter((r) => r.id !== f.id), row];
      state.poolFolder = f.id;
    });
  };
}

// Visa en kurs i planen: byt till Min plan, rätt år eller sommar, och öppna kursen.
function gotoItem(id) {
  const it = state.plan.items.find((x) => x.id === id);
  if (!it) return;
  state.view = "plan";
  sessionSet("es-view", "plan");
  if (it.summer) selectSummer(it.year); else { state.year = it.year; selectSummer(null); }
  render();
  scrollTo(0, 0);
  openItem(id);
}

// Lägg till en kurs från kurspoolen: välj år och tillfälle.
function openAddToPlan(c) {
  const years = [...Array(state.plan.years).keys()].map((i) => i + 1);
  const defYear = Math.min(state.plan.years, Math.max(1, c.year || state.year || 4));
  // Tillfällen: kursens perioder, valfri period (välj period själv) och sommar
  const opts = [
    ...c.offerings.map((o) => ({ v: `p:${o.periods[0]}`, l: `${o.sem} period ${o.periods.join("–")}` })),
    ...(c.anyPeriod ? [1, 2, 3, 4].map((p) => ({ v: `p:${p}`, l: `Period ${p}` })) : []),
    ...(c.summer ? [{ v: "summer", l: "Sommaren efter året" }] : []),
  ].filter((o, i, a) => a.findIndex((x) => x.v === o.v) === i);
  openDialog(`
    <form id="atp-form">
      <div class="dlg-head">
        <div><h2>Lägg till i min plan</h2><p class="muted small">${esc(c.name)}</p></div>
        <button type="button" class="icon-btn" data-close aria-label="Stäng">✕</button>
      </div>
      ${opts.length ? `
        <label class="field">År<select name="year">${years.map((y) => `<option value="${y}" ${y === defYear ? "selected" : ""}>År ${y}</option>`).join("")}</select></label>
        <label class="field">När<select name="when">${opts.map((o) => `<option value="${o.v}">${esc(o.l)}</option>`).join("")}</select></label>
        <p class="pick-err" id="atp-err"></p>`
      : `<p class="muted">Kursen har inga perioder ifyllda i kurspoolen. Lägg till den genom att klicka på en tom ruta i planen och söka efter den.</p>`}
      <div class="dlg-foot"><span></span>${opts.length ? `<button class="btn primary" type="submit">Lägg till</button>` : `<button type="button" class="btn" data-close>Stäng</button>`}</div>
    </form>`);
  const form = $("#atp-form");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const year = Number(form.year.value);
    const summer = form.when.value === "summer";
    const period = summer ? 1 : Number(form.when.value.split(":")[1]);
    if (summer && !state.plan.summers.includes(year)) state.plan.summers = [...state.plan.summers, year].sort();
    const ctx = summer ? { year, period: 1, row: nextSummerRow(year), summer: true } : { year, period, row: 0 };
    const replaces = groupItem(c);
    const slot = slotFor(c, ctx, replaces?.year === year ? replaces.id : undefined);
    if (slot.err) { $("#atp-err").textContent = slot.err; return; }
    if (replaces) state.plan.items = state.plan.items.filter((x) => x !== replaces);
    const it = addItem(year, slot.start, slot.row, { code: c.id, span: slot.span, snap: snapOf(c), ...(summer ? { summer: true, thick: false } : slot.size) }, replaces?.status || "planned");
    dlg.close();
    renderPool();
    if (it && confirm(`${c.name} är tillagd ${placeText(it)}. Vill du gå till planen?`)) gotoItem(it.id);
  };
}

function openFolderPicker(c) {
  openDialog(`
    <form id="fp-form">
      <div class="dlg-head">
        <div><h2>Lägg i mapp</h2><p class="muted small">${esc(c.name)}</p></div>
        <button type="button" class="icon-btn" data-close aria-label="Stäng">✕</button>
      </div>
      <div class="checks">
        ${pool.folders.filter((f) => !f.virtual).map((f) => `<label class="check"><input type="checkbox" name="f" value="${esc(f.id)}" ${c.folders.includes(f.id) ? "checked" : ""}> ${esc(f.name)}</label>`).join("")}
      </div>
      <div class="dlg-foot"><span></span><button class="btn primary" type="submit">Spara</button></div>
    </form>`);
  guardForm($("#fp-form"));
  $("#fp-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const folders = new FormData(ev.target).getAll("f");
    dlg.close();
    await saveCourse({ ...c, folders });
  };
}

const HP_FIELD = {
  total: "hp totalt", tn: "hp teknik/naturvet.", adv: "hp avancerad nivå",
  Teknik: "hp teknik", Matematik: "hp matematik", Fysik: "hp fysik", Kemi: "hp kemi", Biologi: "hp biologi",
};

// Redigerare för "kurser som krävs". Varje rad är ett krav; flera kurser på samma rad
// betyder "någon av dem". "~" framför en kurskod = får läsas parallellt.
function bindReqCourses(box, hidden, selfId) {
  const opts = pool.courses.filter((c) => c.id !== selfId).sort((a, b) => a.name.localeCompare(b.name, "sv"))
    .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.code ? ` (${esc(c.code)})` : ""}</option>`).join("");
  const nameOf = (t) => courseById(t.replace("~", ""))?.name || t.replace("~", "");
  const read = () => { try { return JSON.parse(hidden.value) || []; } catch { return []; } };
  const write = (rows) => { hidden.value = JSON.stringify(rows.filter((r) => r.length)); draw(); };
  function draw() {
    const rows = read();
    box.innerHTML = `
      ${rows.map((alts, ri) => {
        const par = alts.filter((t) => t.startsWith("~")).length;
        return `
        <div class="req-crow">
          <div class="req-alts">${alts.map((t, ai) => `<span class="chip-c">${esc(nameOf(t))}${par && par < alts.length && t.startsWith("~") ? " (parallellt)" : ""}<button type="button" data-rm-alt="${ri}:${ai}" aria-label="Ta bort ${esc(nameOf(t))}">✕</button></span>`).join(`<span class="muted small">eller</span>`)}</div>
          <div class="req-tools">
            <select data-add-alt="${ri}" aria-label="Lägg till alternativ"><option value="">+ eller …</option>${opts}</select>
            <label class="check small"><input type="checkbox" data-par="${ri}" ${par === alts.length ? "checked" : ""} ${par && par < alts.length ? "data-mixed" : ""}> Får läsas parallellt</label>
            <button type="button" class="icon-btn" data-rm-row="${ri}" aria-label="Ta bort kravet">✕</button>
          </div>
        </div>`;
      }).join("") || `<p class="muted small" style="margin:0 0 6px">Inga kurser krävs.</p>`}
      <select data-add-row aria-label="Lägg till kurs som krävs"><option value="">+ Lägg till kurs som krävs …</option>${opts}</select>`;
    box.querySelectorAll("[data-mixed]").forEach((x) => (x.indeterminate = true));
  }
  box.addEventListener("change", (ev) => {
    const t = ev.target;
    const rows = read();
    if (t.matches("[data-add-row]") && t.value) { rows.push([t.value]); return write(rows); }
    if (t.matches("[data-add-alt]") && t.value) {
      const r = rows[Number(t.dataset.addAlt)];
      const par = r.every((x) => x.startsWith("~"));
      if (!r.some((x) => x.replace("~", "") === t.value)) r.push((par ? "~" : "") + t.value);
      return write(rows);
    }
    if (t.matches("[data-par]")) {
      const ri = Number(t.dataset.par);
      rows[ri] = rows[ri].map((x) => (t.checked ? "~" : "") + x.replace("~", ""));
      return write(rows);
    }
  });
  box.addEventListener("click", (ev) => {
    const rows = read();
    const ra = ev.target.closest("[data-rm-alt]");
    if (ra) { const [ri, ai] = ra.dataset.rmAlt.split(":").map(Number); rows[ri].splice(ai, 1); return write(rows); }
    const rr = ev.target.closest("[data-rm-row]");
    if (rr) { rows.splice(Number(rr.dataset.rmRow), 1); return write(rows); }
  });
  draw();
}

const PERIOD_OPTS = { HT: [["", "Ges inte"], ["1", "Period 1"], ["2", "Period 2"], ["1,2", "Period 1–2"], ["2,3", "Period 2–3 (över årsskiftet)"]], VT: [["", "Ges inte"], ["3", "Period 3"], ["4", "Period 4"], ["3,4", "Period 3–4"]] };

function openCourseEditor(c) {
  const isNew = !c;
  // Studenter föreslår ändringar av befintliga kurser, administratörer ändrar direkt.
  const suggest = !isNew && !state.admin;
  const cur = c || { name: "", code: "", hp: 5, level: "A1N", areas: ["Teknik"], prereq: "", url: "", note: "", offerings: [], anyPeriod: false, summer: false, year: null, folders: state.poolFolder !== "all" && !pool.folders.find((f) => f.id === state.poolFolder)?.virtual ? [state.poolFolder] : [] };
  const semVal = (sem) => cur.offerings.find((o) => o.sem === sem)?.periods.join(",") || "";
  const extraAreas = cur.areas.filter((a) => !KNOWN_AREAS.includes(a));
  openDialog(`
    <form id="course-form">
      <div class="dlg-head">
        <div><h2>${isNew ? "Ny kurs i kurspoolen" : suggest ? "Föreslå ändring" : "Ändra kurs"}</h2>${suggest ? `<p class="muted small">Ändra det som är fel. Förslaget skickas till en administratör, som godkänner det innan det syns för alla.</p>` : !isNew && c.inStudyPlan ? `<p class="muted small">Ändringen syns för alla. Du kan alltid återställa till studieplanen.</p>` : `<p class="muted small">Kursen blir synlig för alla i kurspoolen.</p>`}</div>
        <button type="button" class="icon-btn" data-close aria-label="Stäng">✕</button>
      </div>
      <div class="form-grid">
        <label class="field wide">Kursnamn<input name="name" required maxlength="120" value="${esc(cur.name)}"></label>
        <label class="field">Kurskod<input name="code" maxlength="20" value="${esc(cur.code)}"${!isNew && c.code !== c.id ? ` title="Ursprunglig kod: ${esc(c.id)}"` : ""}></label>
        <label class="field">hp<input name="hp" type="number" min="0.5" step="0.5" required value="${esc(cur.hp)}"></label>
        <label class="field">Nivå<select name="level">${[...LEVELS, "GXX"].map((l) => `<option ${l === cur.level ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="field">Rekommenderat år<select name="year"><option value="">Inget</option>${[1, 2, 3, 4, 5].map((y) => `<option ${y === cur.year ? "selected" : ""}>${y}</option>`).join("")}</select></label>
        <fieldset class="wide">
          <legend>När ges kursen?</legend>
          <div class="form-grid">
            <label class="field">Höstterminen (HT)<select name="HT">${PERIOD_OPTS.HT.map(([v, l]) => `<option value="${v}" ${v === semVal("HT") ? "selected" : ""}>${l}</option>`).join("")}</select></label>
            <label class="field">Vårterminen (VT)<select name="VT">${PERIOD_OPTS.VT.map(([v, l]) => `<option value="${v}" ${v === semVal("VT") ? "selected" : ""}>${l}</option>`).join("")}</select></label>
            <label class="check"><input type="checkbox" name="anyPeriod" ${cur.anyPeriod ? "checked" : ""}> Valfri period</label>
            <label class="check"><input type="checkbox" name="summer" ${cur.summer ? "checked" : ""}> Sommarkurs</label>
          </div>
        </fieldset>
        <fieldset class="wide">
          <legend>Huvudområden</legend>
          <div class="checks cols">
            ${KNOWN_AREAS.map((a) => `<label class="check"><input type="checkbox" name="areas" value="${esc(a)}" ${cur.areas.includes(a) ? "checked" : ""}> ${esc(a)}</label>`).join("")}
          </div>
          <label class="field">Annat huvudområde (kommaseparerat)<input name="otherAreas" value="${esc(extraAreas.join(", "))}"></label>
        </fieldset>
        <label class="field wide">Behörighet (text från kurssidan)<textarea name="prereq" rows="4" maxlength="1500">${esc(cur.prereq)}</textarea></label>
        <fieldset class="wide req-edit">
          <legend>Behörighet som kontrolleras</legend>
          <p class="muted small">Behörighetslampan i planen räknas ut från de här fälten, inte från texten ovan. Hoppa över krav som gymnasiekurser och Engelska 6.</p>
          <div class="hp-grid">
            ${HP_KEYS.map((k) => `<label class="field">${HP_FIELD[k]}<input type="number" name="req-${k}" min="0" max="400" step="0.5" placeholder="0" value="${esc(cur.req?.hp?.[k] ?? "")}"></label>`).join("")}
          </div>
          <div class="field">Kurser som krävs</div>
          <div id="req-courses"></div>
          <input type="hidden" name="reqc" value="${esc(JSON.stringify((cur.req?.c || []).map((g) => g.split("|"))))}">
        </fieldset>
        <label class="field wide">Länk till kurssidan<input name="url" type="url" value="${esc(cur.url)}" placeholder="https://www.uu.se/utbildning/kurs?query=…"></label>
        <label class="field wide">Anteckning<input name="note" maxlength="300" value="${esc(cur.note)}"></label>
        <fieldset class="wide">
          <legend>Mappar</legend>
          <div class="checks">${pool.folders.filter((f) => !f.virtual).map((f) => `<label class="check"><input type="checkbox" name="folders" value="${esc(f.id)}" ${cur.folders.includes(f.id) ? "checked" : ""}> ${esc(f.name)}</label>`).join("")}</div>
        </fieldset>
        ${suggest ? `<label class="field wide">Kommentar till administratören (valfritt)<textarea name="suggestComment" rows="2" maxlength="500" placeholder="Till exempel var du hittade uppgiften"></textarea></label>` : ""}
        <p class="pick-err wide" id="course-err"></p>
      </div>
      <div class="dlg-foot"><button type="button" class="btn" data-close>Avbryt</button><button class="btn primary" type="submit">${suggest ? "Skicka förslag" : "Spara"}</button></div>
    </form>`);

  bindReqCourses($("#req-courses"), $('#course-form [name="reqc"]'), cur.id);
  guardForm($("#course-form"));
  $("#course-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const offerings = ["HT", "VT"].filter((s) => fd.get(s)).map((s) => ({ sem: s, periods: fd.get(s).split(",").map(Number) }));
    const areas = [...fd.getAll("areas"), ...fd.get("otherAreas").split(",").map((s) => s.trim()).filter(Boolean)];
    const code = fd.get("code").trim().toUpperCase();
    if (!fd.get("name").trim()) { $("#course-err").textContent = "Kursen behöver ett namn."; return; }
    let id = c?.id;
    if (isNew) {
      id = code && !courseById(code) ? code : "u-" + uid();
    }
    const next = {
      ...cur, id, code, name: fd.get("name").trim(), hp: Number(fd.get("hp")), level: fd.get("level"),
      year: fd.get("year") ? Number(fd.get("year")) : null, offerings,
      anyPeriod: fd.get("anyPeriod") === "on", summer: fd.get("summer") === "on",
      areas: [...new Set(areas)], prereq: fd.get("prereq").trim(), url: safeUrl(fd.get("url").trim()), note: fd.get("note").trim(),
      folders: fd.getAll("folders"),
      req: cleanReq({
        hp: Object.fromEntries(HP_KEYS.map((k) => [k, fd.get("req-" + k)])),
        c: JSON.parse(fd.get("reqc") || "[]").map((alts) => alts.join("|")),
      }),
    };
    if (!offerings.length && !next.anyPeriod && !next.summer) {
      $("#course-err").textContent = "Välj minst en termin, valfri period eller sommar.";
      return;
    }
    if (suggest) {
      const data = Object.fromEntries(EDITABLE.map((k) => [k, next[k]]));
      if (!EDITABLE.some((k) => canonValue(next[k]) !== canonValue(c[k]))) { $("#course-err").textContent = "Du har inte ändrat något."; return; }
      try {
        await store.suggestCourseChange(c.id, data, fd.get("suggestComment") || "", state.plan.name);
      } catch (e) {
        $("#course-err").textContent = "Kunde inte skicka förslaget: " + (e.message || e);
        return;
      }
      dlgDirty = null;
      dlg.close();
      alert("Tack! Förslaget är skickat till en administratör.");
      if (state.admin) refreshRequests();
      return;
    }
    dlg.close();
    await saveCourse(next);
  };
}

// Jämförbart värde för en kursuppgift (listor sorteras inte, ordningen spelar ingen roll här)
const canonValue = (v) => JSON.stringify(v ?? null);

// ---------- Mina kurser (och betyg) ----------

const gradeKey = (it) => it.code || it.id;
const NUM_GRADES = ["3", "4", "5"];

// Terminen då kursen avslutas: 0 = HT, 1 = VT, 2 = sommar. Index räknas från år 1 HT.
const endTermIndex = (it) => (it.year - 1) * 3 + (it.summer ? 2 : it.period + it.span - 1 <= 2 ? 0 : 1);

function termName(idx) {
  const y = Math.floor(idx / 3) + 1;
  const t = idx % 3;
  const sy = state.plan.start_year;
  if (sy) return t === 0 ? `HT ${String(sy + y - 1).slice(2)}` : t === 1 ? `VT ${String(sy + y).slice(2)}` : `Sommar ${String(sy + y).slice(2)}`;
  return `År ${y} ${["HT", "VT", "sommar"][t]}`;
}

// Viktat snitt efter varje termin där minst ett sifferbetyg tillkom.
function gpaSeries(rows) {
  const byTerm = new Map();
  for (const it of rows) {
    const g = state.grades[gradeKey(it)];
    if (!NUM_GRADES.includes(g)) continue;
    const k = endTermIndex(it);
    if (!byTerm.has(k)) byTerm.set(k, []);
    byTerm.get(k).push({ hp: itemHp(it), g: Number(g) });
  }
  let hp = 0, sum = 0;
  return [...byTerm.keys()].sort((a, b) => a - b).map((k) => {
    const list = byTerm.get(k);
    const termHp = list.reduce((s, x) => s + x.hp, 0);
    hp += termHp;
    sum += list.reduce((s, x) => s + x.hp * x.g, 0);
    return { label: termName(k), gpa: hp ? sum / hp : null, termHp, courses: list.length };
  }).filter((p) => p.gpa !== null);
}

function gpaChart(series) {
  if (series.length < 2) {
    return `<p class="muted small">Kurvan visas när du har betyg från minst två terminer.</p>`;
  }
  const W = 960, H = 240, L = 40, R = 16, T = 14, B = 34;
  const lo = 3, hi = 5;
  const x = (i) => L + (series.length === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (series.length - 1));
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const grid = [3, 3.5, 4, 4.5, 5].map((v) => `
    <line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gpa-grid"/>
    <text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" class="gpa-axis">${v.toFixed(1)}</text>`).join("");
  const every = Math.ceil(series.length / 8);
  const labels = series.map((p, i) => (i % every === 0 || i === series.length - 1)
    ? `<text x="${x(i)}" y="${H - 10}" text-anchor="middle" class="gpa-axis">${esc(p.label)}</text>` : "").join("");
  const path = series.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.gpa).toFixed(1)}`).join(" ");
  const last = series[series.length - 1];
  const dots = series.map((p, i) => `
    <g class="gpa-pt" data-i="${i}">
      <circle cx="${x(i)}" cy="${y(p.gpa)}" r="14" class="gpa-hit"/>
      <circle cx="${x(i)}" cy="${y(p.gpa)}" r="4.5" class="gpa-dot"/>
    </g>`).join("");
  return `
    <div class="gpa-chart" id="gpa-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Viktat snitt över tid, från ${series[0].gpa.toFixed(2)} till ${last.gpa.toFixed(2)}">
        ${grid}${labels}
        <path d="${path}" class="gpa-line"/>
        <text x="${x(series.length - 1) - 8}" y="${y(last.gpa) - 10}" text-anchor="end" class="gpa-last">${last.gpa.toFixed(2)}</text>
        ${dots}
      </svg>
      <div class="gpa-tip" id="gpa-tip" hidden></div>
    </div>
    <details class="gpa-table">
      <summary>Visa som tabell</summary>
      <table>
        <thead><tr><th>Termin</th><th>Nya hp</th><th>Viktat snitt</th></tr></thead>
        <tbody>${series.map((p) => `<tr><td>${esc(p.label)}</td><td>${p.termHp}</td><td>${p.gpa.toFixed(2)}</td></tr>`).join("")}</tbody>
      </table>
    </details>`;
}

function bindGpaChart(series) {
  const box = $("#gpa-chart");
  if (!box) return;
  const tip = $("#gpa-tip");
  const show = (g) => {
    const p = series[Number(g.dataset.i)];
    const dot = g.querySelector(".gpa-dot").getBoundingClientRect();
    const r = box.getBoundingClientRect();
    tip.innerHTML = `<strong>${esc(p.label)}</strong><span>Viktat snitt ${p.gpa.toFixed(2)}</span><span class="muted">${plural(p.courses, "kurs", "kurser")} · ${p.termHp} hp den terminen</span>`;
    tip.hidden = false;
    const left = Math.min(Math.max(dot.left - r.left + dot.width / 2, 70), r.width - 70);
    tip.style.left = `${left}px`;
    tip.style.top = `${dot.top - r.top}px`;
    box.querySelectorAll(".gpa-pt").forEach((x) => x.classList.toggle("on", x === g));
  };
  box.querySelectorAll(".gpa-pt").forEach((g) => {
    g.addEventListener("mouseenter", () => show(g));
    g.addEventListener("click", () => show(g));
  });
  box.addEventListener("mouseleave", () => { tip.hidden = true; box.querySelectorAll(".gpa-pt").forEach((x) => x.classList.remove("on")); });
}

const SHOW_GRADES_KEY = "es-show-grades";
const showGrades = () => { try { return localStorage.getItem(SHOW_GRADES_KEY) === "1"; } catch { return false; } };

// Nivåfiltret: "" = alla, "G" = grundnivå, "A" = avancerad nivå, annars en exakt nivå (G2F, A1N …).
const levelMatch = (level, f) => !f || (f.length === 1 ? level.startsWith(f) : level === f);

function renderGrades() {
  const order = (it) => it.year * 10 + (it.summer ? 5 : it.period);
  const seen = new Set();
  const all = [...state.plan.items].sort((a, b) => order(a) - order(b) || a.row - b.row)
    .filter((it) => !seen.has(gradeKey(it)) && seen.add(gradeKey(it)))
    .map((it) => {
      const c = itemCourse(it);
      const x = c || it.custom || it.snap || {};
      return { it, c, level: String(x.level || "–"), areas: c ? c.areas : x.teknik ? ["Teknik"] : [] };
    });
  const grades = showGrades();

  // Filter
  const lvRank = (l) => (LEVELS.includes(l) ? LEVELS.indexOf(l) : 99);
  const levels = [...new Set(all.map((r) => r.level))].sort((a, b) => lvRank(a) - lvRank(b) || a.localeCompare(b));
  const areas = [...new Set(all.flatMap((r) => r.areas))].sort((a, b) => a.localeCompare(b, "sv"));
  if (state.listLevel.length > 1 && !levels.includes(state.listLevel)) state.listLevel = "";
  if (state.listArea && !areas.includes(state.listArea)) state.listArea = "";
  const filtered = !!(state.listLevel || state.listArea);
  const shown = all.filter((r) => levelMatch(r.level, state.listLevel) && (!state.listArea || r.areas.includes(state.listArea)));
  const sum = (st) => shown.filter((r) => !st || r.it.status === st).reduce((s, r) => s + itemHp(r.it), 0);

  // Betyg (bara klara kurser, och oberoende av filtret)
  const doneRows = all.filter((r) => r.it.status === "done").map((r) => r.it);
  let hpNum = 0, total = 0, missing = 0;
  const dist = { 3: 0, 4: 0, 5: 0 };
  for (const it of doneRows) {
    const g = state.grades[gradeKey(it)];
    if (!g) { missing++; continue; }
    if (NUM_GRADES.includes(g)) {
      const hp = itemHp(it);
      hpNum += hp; total += hp * Number(g);
      dist[g] += hp;
    }
  }
  const gpa = hpNum ? total / hpNum : null;
  const maxDist = Math.max(1, ...Object.values(dist));
  const series = grades ? gpaSeries(doneRows) : [];

  const years = [...new Set(shown.map((r) => r.it.year))].sort((a, b) => a - b);
  const byYear = years.map((y) => {
    const list = shown.filter((r) => r.it.year === y);
    return `
      <div class="card grade-year">
        <h2>År ${y} <span class="muted small">${list.reduce((s, r) => s + itemHp(r.it), 0)} hp</span></h2>
        ${list.map(({ it, c, level, areas: ar }) => {
          const g = state.grades[gradeKey(it)] || "";
          return `
            <div class="grade-row ${it.status}">
              <div>
                <button class="course-name link-like" data-goto="${esc(it.id)}"><span class="list-dot"></span>${esc(itemName(it))}</button>
                <div class="course-meta">
                  <span>${esc(c?.code || it.custom?.code || "")}</span><span>${itemHp(it)} hp</span>
                  <span class="tag ${level.startsWith("A") ? "adv" : ""}">${esc(level)}</span>
                  <span>${esc(it.summer ? "Sommar" : periodText(it))}</span>
                  ${it.status !== "done" ? `<span class="tag">${esc(STATUSES[it.status] || "")}</span>` : ""}
                  ${ar.length ? `<span class="muted">${esc(ar.join(", "))}</span>` : ""}
                </div>
              </div>
              ${grades && it.status === "done" ? `
              <div class="seg grade-seg" role="group" aria-label="Betyg för ${esc(itemName(it))}">
                ${GRADES.map((v) => `<button data-grade="${esc(gradeKey(it))}" data-value="${v}" class="${g === v ? "on" : ""}" aria-pressed="${g === v}">${v}</button>`).join("")}
              </div>` : ""}
            </div>`;
        }).join("")}
      </div>`;
  }).join("");

  const gradeBlock = !grades ? "" : `
      <div class="stats">
        <div class="card stat main"><span class="stat-label">Viktat snitt</span><span class="stat-value">${gpa ? gpa.toFixed(2) : "–"}</span><span class="muted small">viktat med hp, betyg 3–5</span></div>
        <div class="card stat"><span class="stat-label">hp med sifferbetyg</span><span class="stat-value">${hpNum}</span><span class="muted small">${missing ? `${plural(missing, "klar kurs", "klara kurser")} utan betyg` : "Alla klara kurser har betyg"}</span></div>
        <div class="card stat dist">
          <span class="stat-label">Fördelning (hp)</span>
          ${["5", "4", "3"].map((g) => `<div class="dist-row"><span>${g}</span><div class="dist-bar"><i style="width:${(dist[g] / maxDist) * 100}%"></i></div><span class="muted">${dist[g]}</span></div>`).join("")}
        </div>
      </div>
      ${doneRows.length ? `<div class="card">
        <h2 style="margin-top:0">Viktat snitt över tid</h2>
        <p class="muted small" style="margin-top:-6px">Ditt sammanlagda viktade snitt efter varje termin. Kurser räknas till terminen då de slutar.${state.plan.start_year ? "" : " Fyll i startår under Min plan för att se årtal."}</p>
        ${gpaChart(series)}
      </div>` : ""}`;

  const lvOpt = (v, label) => `<option value="${esc(v)}" ${state.listLevel === v ? "selected" : ""}>${esc(label)}</option>`;
  app.innerHTML = `
    <div class="stack">
      <div>
        <h1>Mina kurser</h1>
        <p class="muted" style="margin:0">Alla kurser i din plan samlade på ett ställe. Klicka på en kurs för att öppna den i planen.</p>
        <label class="check grade-toggle"><input type="checkbox" id="show-grades" ${grades ? "checked" : ""}> Visa betyg och snitt</label>
        ${grades ? `<p class="muted small" style="margin:4px 0 0">Du kan fylla i betyg för kurser som är markerade som klara. Betygen sparas bara för dig och visas aldrig för andra ${who()}.</p>` : ""}
      </div>
      ${gradeBlock}
      ${all.length ? `<div class="list-filters">
        <select id="list-level" aria-label="Nivå">
          ${lvOpt("", "Alla nivåer")}${lvOpt("G", "Grundnivå (G)")}${lvOpt("A", "Avancerad nivå (A)")}
          <optgroup label="Exakt nivå">${levels.map((l) => lvOpt(l, l)).join("")}</optgroup>
        </select>
        <select id="list-area" aria-label="Huvudområde"><option value="">Alla huvudområden</option>${areas.map((a) => `<option ${a === state.listArea ? "selected" : ""}>${esc(a)}</option>`).join("")}</select>
      </div>
      <p class="list-sum"><strong>${sum()} hp${filtered ? " som matchar filtret" : " i planen"}</strong> <span class="muted">· ${plural(shown.length, "kurs", "kurser")} · ${sum("done")} hp klara · ${sum("ongoing")} hp läser nu · ${sum("planned")} hp planerade</span></p>` : ""}
      ${byYear || (all.length ? `<div class="card empty">Inga kurser matchar filtret.</div>` : `<div class="card empty">Din plan är tom. Lägg till kurser under Min plan.</div>`)}
      ${grades ? `<p class="muted small">G och VG räknas inte in i snittet. Klicka på ett valt betyg igen för att ta bort det.</p>` : ""}
    </div>`;

  if (grades) bindGpaChart(series);
  $("#show-grades").onchange = (e) => { try { localStorage.setItem(SHOW_GRADES_KEY, e.target.checked ? "1" : ""); } catch { /* ignorera */ } renderGrades(); };
  const lv = $("#list-level"), ar = $("#list-area");
  if (lv) lv.onchange = (e) => { state.listLevel = e.target.value; renderGrades(); };
  if (ar) ar.onchange = (e) => { state.listArea = e.target.value; renderGrades(); };
  app.onclick = (ev) => {
    const go = ev.target.closest("[data-goto]");
    if (go) return gotoItem(go.dataset.goto);
    const b = ev.target.closest("[data-grade]");
    if (!b) return;
    const k = b.dataset.grade;
    if (state.grades[k] === b.dataset.value) delete state.grades[k];
    else state.grades[k] = b.dataset.value;
    gradesChanged();
    renderGrades();
  };
}

// ---------- ESare ----------

const okStatus = (s) => (STATUSES[s] ? s : "planned");
const itemKey = (it) => (it.code ? "c:" + it.code : "p:" + (it.custom?.code || it.custom?.name || "").trim().toLowerCase());

// Kursens plats i tiden, i "periodsteg": varje läsår har period 1–4 och sommaren som steg 5.
// Med startår jämförs riktiga läsår, annars bara årskurs och period.
function timeSpan(plan, it, useCalendar) {
  const base = ((useCalendar ? plan.start_year - 1 : 0) + it.year) * 5;
  return it.summer ? [base + 5, base + 5] : [base + it.period, base + it.period + it.span - 1];
}

function sameTime(planA, a, planB, b) {
  const cal = !!(planA.start_year && planB.start_year);
  const [a1, a2] = timeSpan(planA, a, cal);
  const [b1, b2] = timeSpan(planB, b, cal);
  return a1 <= b2 && b1 <= a2;
}

function calendarText(plan, it) {
  const sy = plan.start_year;
  if (!sy) return "";
  if (it.summer) return `Sommaren ${sy + it.year}`;
  const ht = it.period <= 2, vtEnd = it.period + it.span - 1 >= 3;
  if (ht && vtEnd) return `HT ${sy + it.year - 1}–VT ${sy + it.year}`;
  return ht ? `HT ${sy + it.year - 1}` : `VT ${sy + it.year}`;
}

function personChip(m, status, me = false) {
  const st = okStatus(status);
  if (me) {
    return `<span class="person me" title="${esc(STATUSES[st])}"><span class="avatar">${esc(initials(state.plan.name || "Du"))}</span>Du<span class="dot ${st}"></span></span>`;
  }
  // Studenter från andra program får en gul cirkel i stället för en programetikett
  return `<button class="person" data-person="${esc(m.user_id)}" title="${esc(m.name)}${otherProgram(m) ? ` (${esc(progLabel(m))})` : ""} · ${esc(STATUSES[st])} – visa hela planen">
    <span class="avatar ${otherProgram(m) ? "other" : ""}">${esc(initials(m.name))}</span>${esc(m.name)}<span class="dot ${st}"></span></button>`;
}

function renderMates() {
  const me = state.plan;
  const q = state.mateQuery.trim().toLowerCase();

  // 1. Mina pågående och planerade kurser, och vem som läser dem samtidigt
  const order = (it) => it.year * 10 + (it.summer ? 5 : it.period);
  const mine = me.items.filter((it) => it.status !== "done").sort((a, b) => order(a) - order(b) || a.row - b.row);
  const rowsOfMine = mine.map((it) => {
    const key = itemKey(it);
    const same = [], other = [];
    for (const m of state.mates) {
      const mi = m.items.find((x) => itemKey(x) === key);
      if (!mi) continue;
      (sameTime(me, it, m, mi) ? same : other).push({ m, mi });
    }
    return { it, same, other };
  });
  // Överst bara kurserna där någon annan läser samtidigt. Resten ligger ihopfällda.
  const sharedRows = rowsOfMine.filter((x) => x.same.length);
  const aloneRows = rowsOfMine.filter((x) => !x.same.length);
  const courseRow = ({ it, same, other }) => {
    const cal = calendarText(me, it);
    return `
      <div class="mate-course">
        <div>
          <div class="course-name"><span class="dot ${okStatus(it.status)}" title="${esc(STATUSES[okStatus(it.status)])}"></span> ${esc(itemName(it))}</div>
          <div class="course-meta"><span>${esc(whenText(it))}</span>${cal ? `<span>${esc(cal)}</span>` : ""}<span>${itemHp(it)} hp</span></div>
        </div>
        <div>
          ${same.length ? `<div class="people">${same.map(({ m, mi }) => personChip(m, mi.status)).join("")}</div>`
            : `<span class="muted small">Ingen annan ${one()} läser den samtidigt.</span>`}
          ${other.length ? `<div class="other-time"><span class="muted small">Vid annan tid:</span> <div class="people">${other.map(({ m, mi }) => personChip(m, mi.status)).join("")}</div></div>` : ""}
        </div>
      </div>`;
  };

  // 2. Sök ESare eller kurs
  const noDot = (html) => html.replace(/<span class="dot[^>]*><\/span>/, "");
  let searchHtml = `<p class="muted small" style="margin:0">Sök på ett namn för att se en persons hela plan, eller på en kurs för att se vilka som läser den. Du kan också söka fram studenter från andra program och lägga till dem som vänner.</p>`;
  if (q) {
    const people = state.mates.filter((m) => m.name.toLowerCase().includes(q));
    const others = state.allMates.filter((m) => otherProgram(m) && !isFriend(m) && m.name.toLowerCase().includes(q)).slice(0, 30);
    const courses = new Map();
    for (const m of state.mates) {
      for (const it of m.items) {
        const c = itemCourse(it);
        const name = itemName(it);
        const code = c?.code || it.custom?.code || "";
        if (!name.toLowerCase().includes(q) && !code.toLowerCase().includes(q)) continue;
        if (c && c.inStudyPlan && c.type === "obl" && (c.year ?? 9) <= 3) continue;
        const key = itemKey(it);
        if (!courses.has(key)) courses.set(key, { name, code, hp: itemHp(it), takers: [] });
        courses.get(key).takers.push({ m, it });
      }
    }
    const list = [...courses.values()].sort((a, b) => b.takers.length - a.takers.length).slice(0, 30);
    searchHtml = `
      ${people.length ? `<h3 class="pick-h">${Who()}${state.friends.length ? " och vänner" : ""}</h3><div class="people">${people.map((m) => noDot(personChip(m, "planned"))).join("")}</div>` : ""}
      ${others.length ? `<h3 class="pick-h">Andra program</h3><p class="muted small" style="margin:0 0 6px">Klicka på en person för att se planen och lägga till hen som vän.</p><div class="people">${others.map((m) => noDot(personChip(m, "planned"))).join("")}</div>` : ""}
      ${list.length ? `<h3 class="pick-h">Kurser</h3>${list.map((x) => `
        <div class="mate-course compact">
          <div><div class="course-name">${esc(x.name)}</div><div class="course-meta">${x.code ? `<span>${esc(x.code)}</span>` : ""}<span>${x.hp} hp</span></div></div>
          <div class="people">${x.takers.map(({ m, it }) => personChip(m, it.status)).join("")}</div>
        </div>`).join("")}` : ""}
      ${!people.length && !others.length && !list.length ? `<p class="muted small" style="margin:0">Ingen annan ${one()} eller kurs matchar "${esc(state.mateQuery.trim())}". Personer som inte har fyllt i sitt namn går inte att söka fram.</p>` : ""}`;
  }

  const friendList = state.allMates.filter((m) => isFriend(m) && otherProgram(m));
  const friendsHtml = friendList.length ? `
      <section class="card">
        <h2 style="margin:0 0 6px">Vänner från andra program</h2>
        <p class="muted small" style="margin:0 0 10px">De räknas med ovan när du ser vilka som läser samma kurser som du. Klicka på en vän för att se planen eller ta bort hen.</p>
        <div class="people">${friendList.map((m) => noDot(personChip(m, "planned"))).join("")}</div>
      </section>` : "";

  app.innerHTML = `
    <div class="stack">
      <div>
        <h1>${Who()}</h1>
        <p class="muted" style="margin:0">Se vem som läser samma kurser som du, samtidigt. Klicka på en person för att se hela planen. ${whoN(state.mates.filter((m) => !otherProgram(m)).length)} har lagt in sina kurser. Bara de som har fyllt i sitt namn syns.</p>
      </div>
      ${me.name?.trim() ? "" : `<div class="warn-box small"><strong>Du har inte fyllt i ditt namn.</strong> Andra kan inte se dig eller söka fram dig förrän du skriver ditt namn under Min plan.</div>`}
      <section class="card">
        <h2 style="margin:0 0 10px">Sök</h2>
        <input type="search" id="mate-q" placeholder="Sök person eller kurs" value="${esc(state.mateQuery)}" style="width:100%">
        <div id="mate-results" style="margin-top:10px">${searchHtml}</div>
      </section>

      <section class="card" style="padding:0">
        <h2 class="card-title">Kurser du läser samtidigt som andra (${sharedRows.length})</h2>
        <div class="legend" style="margin:0;padding:0 16px 8px"><span><span class="dot done"></span> Klar</span><span><span class="dot ongoing"></span> Läser nu</span><span><span class="dot planned"></span> Planerar</span></div>
        ${sharedRows.map(courseRow).join("") || `<p class="muted empty-pad">${mine.length ? `Ingen annan ${one()} läser dina kurser samtidigt som du ännu.` : "Du har inga pågående eller planerade kurser. Lägg till kurser under Min plan."}</p>`}
      </section>
      ${aloneRows.length ? `
        <details class="card" style="padding:0">
          <summary class="card-title" style="cursor:pointer">Övriga kurser där ingen läser samtidigt (${aloneRows.length})</summary>
          ${aloneRows.map(courseRow).join("")}
        </details>` : ""}

      ${friendsHtml}

    </div>`;

  app.onclick = (ev) => {
    const b = ev.target.closest("[data-person]");
    if (b) openPerson(b.dataset.person);
  };
  const mq = $("#mate-q");
  mq.oninput = () => {
    state.mateQuery = mq.value;
    const pos = mq.selectionStart;
    renderMates();
    const n = $("#mate-q");
    n.focus();
    n.setSelectionRange(pos, pos);
  };
}

// Hela planen för en annan ESare
function openPerson(id) {
  const m = state.allMates.find((x) => x.user_id === id);
  if (!m) return;
  state.picker = null;
  const myKeys = new Set(state.plan.items.map(itemKey));
  const total = m.items.reduce((s, it) => s + itemHp(it), 0);
  const blocks = [];
  for (let y = 1; y <= m.years; y++) {
    const list = m.items.filter((it) => it.year === y && !it.summer).sort((a, b) => a.period - b.period || a.row - b.row);
    blocks.push({ y, title: `År ${y}`, sub: m.start_year ? `${m.start_year + y - 1}/${String(m.start_year + y).slice(2)}` : "", list });
    const sum = m.items.filter((it) => it.year === y && it.summer);
    if (sum.length) blocks.push({ y, title: "Sommar", sub: m.start_year ? String(m.start_year + y) : `efter år ${y}`, list: sum });
  }
  const rowHtml = (it) => `
    <li class="${myKeys.has(itemKey(it)) ? "shared" : ""}">
      <span class="dot ${okStatus(it.status)}" title="${esc(STATUSES[okStatus(it.status)])}"></span>
      <span class="pp-name">${esc(itemName(it))}${myKeys.has(itemKey(it)) ? ` <span class="tag mates">Du också</span>` : ""}</span>
      <span class="muted">${esc(periodText(it))} · ${itemHp(it)} hp</span>
    </li>`;
  // År 1–3 är mest obligatoriska kurser, så de är dolda tills man väljer att visa dem.
  const shown = blocks.filter((b) => b.list.length);
  const early = shown.filter((b) => b.y <= 3);
  const late = shown.filter((b) => b.y > 3);
  const earlyN = early.reduce((n, b) => n + b.list.length, 0);
  const blockHtml = (list) => list.map((b) => `
        <h3 class="pick-h">${esc(b.title)}${b.sub ? ` <span class="muted">${esc(b.sub)}</span>` : ""} <span class="muted">· ${b.list.reduce((s, it) => s + itemHp(it), 0)} hp</span></h3>
        <ul>${b.list.map(rowHtml).join("")}</ul>`).join("");
  openDialog(`
    <div class="dlg-head">
      <div>
        <h2><span class="avatar big ${otherProgram(m) ? "other" : ""}">${esc(initials(m.name))}</span> ${esc(m.name)}</h2>
        <p class="muted small">${otherProgram(m) ? `${esc(progLabel(m))} · ` : ""}${m.start_year ? `Började ${m.start_year} · ` : ""}${total} hp i planen${m.hide_done ? " · visar bara kurserna som pågår" : ""}</p>
      </div>
      <button class="icon-btn" data-close aria-label="Stäng">✕</button>
    </div>
    <div class="legend" style="margin-top:0"><span><span class="dot done"></span> Klar</span><span><span class="dot ongoing"></span> Läser nu</span><span><span class="dot planned"></span> Planerar</span></div>
    <div class="person-plan">
      ${earlyN ? `<button type="button" class="btn small ghost" data-show-early>Visa år 1–3 (${earlyN} ${earlyN === 1 ? "kurs" : "kurser"})</button>
        <div id="pp-early" hidden>${blockHtml(early)}</div>` : ""}
      ${blockHtml(late) || (earlyN ? `<p class="muted">Inga kurser i år 4–5 ännu.</p>` : `<p class="muted">Inga kurser att visa.</p>`)}
    </div>
    <div class="dlg-foot">${otherProgram(m)
      ? `<button class="btn ${isFriend(m) ? "" : "primary"}" data-friend>${isFriend(m) ? "Ta bort som vän" : "Lägg till som vän"}</button>`
      : "<span></span>"}<button class="btn" data-close>Stäng</button></div>`, (ev) => {
    if (ev.target.closest("[data-friend]")) toggleFriend(m);
    const se = ev.target.closest("[data-show-early]");
    if (se) {
      const box = $("#pp-early");
      box.hidden = !box.hidden;
      se.textContent = box.hidden ? `Visa år 1–3 (${earlyN} ${earlyN === 1 ? "kurs" : "kurser"})` : "Dölj år 1–3";
    }
  });
}

// ---------- Förfrågningar om konto (bara administratörer) ----------

// Bevakning av studieplanerna: data/plan-watch.json skrivs av en GitHub Action varje månad.
// Vilka ändringar administratören har kollat sparas i webbläsaren.
const WATCH_SEEN_KEY = "es-watch-seen";
const watchSeen = () => { try { return JSON.parse(localStorage.getItem(WATCH_SEEN_KEY)) || {}; } catch { return {}; } };
async function loadWatch() {
  try {
    const r = await fetch("./data/plan-watch.json", { cache: "no-store" });
    state.watch = r.ok ? await r.json() : null;
  } catch { state.watch = null; }
}
// Sidor som har en ändring administratören inte har kollat, eller som inte gick att läsa
function watchAlerts() {
  const seen = watchSeen();
  return Object.entries(state.watch?.pages || {})
    .filter(([id, p]) => p.error || (p.changed_at && p.changed_at > (seen[id] || "")))
    .map(([id, p]) => ({ id, ...p }));
}

async function refreshRequests() {
  try {
    state.requests = await store.loadRequests();
  } catch (e) {
    state.requests = { error: e.message, requests: [], allowed: [] };
  }
  if (!state.watch) await loadWatch();
  updateAdminTab();
  if (state.view === "admin") renderAdmin();
}

function updateAdminTab() {
  const open = state.requests.requests.filter((r) => r.status === "new").length
    + (state.requests.suggestions || []).filter((x) => x.status === "new").length;
  const lamp = watchAlerts().length ? `<span class="watch-lamp" title="Studieplanen har ändrats"></span>` : "";
  $("#tab-admin").innerHTML = `Förfrågningar${lamp}${open ? `<span class="badge">${open}</span>` : ""}`;
}


const siteAddress = () => location.origin + location.pathname;
// Mejl till den som fått sitt konto godkänt (öppnas i ens eget mejlprogram)
function approvalMail(r) {
  const subject = "Ditt konto till Masterplaneringen är godkänt";
  const body = `Hej ${r.name || ""}!

Din förfrågan är godkänd. Gå till ${siteAddress()} och välj "Skapa konto". Använd adressen ${r.email} och välj ett lösenord. Får du ett mejl, klicka på länken i det för att bekräfta adressen.

Hälsningar`;
  return `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// Ett förslag på kursändring: vad som ändras jämfört med kursen som den är nu.
const FIELD_LABEL = {
  name: "Namn", code: "Kurskod", hp: "hp", level: "Nivå", areas: "Huvudområden", prereq: "Behörighet", url: "Länk", note: "Anteckning",
  offerings: "Perioder", anyPeriod: "Valfri period", summer: "Sommar", year: "Rekommenderat år", folders: "Mappar", req: "Behörighetskrav",
};
function fieldText(k, v) {
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return "–";
  if (k === "offerings") return v.map(offeringLabel).join(", ");
  if (k === "folders") return v.map((id) => pool.folders.find((f) => f.id === id)?.name || id).join(", ");
  if (k === "anyPeriod" || k === "summer") return v ? "Ja" : "Nej";
  if (k === "req") return [...Object.entries(v.hp || {}).map(([a, n]) => `${n} hp ${HP_FIELD[a]?.replace(/^hp /, "") || a}`), ...(v.c || []).map((g) => g.split("|").map((id) => courseById(id.replace("~", ""))?.name || id).join(" eller "))].join("; ") || "–";
  if (Array.isArray(v)) return v.join(", ");
  return String(v);
}
function suggestionItem(x) {
  const c = courseById(x.course_id);
  const changes = Object.keys(FIELD_LABEL).filter((k) => k in x.data && canonValue(x.data[k]) !== canonValue(c?.[k]));
  return `
    <div class="req-item">
      <div>
        <div class="course-name">${esc(c?.name || x.course_id)}</div>
        <div class="course-meta"><span>Från ${esc(x.created_by_name || "okänd")}</span><span>${esc(new Date(x.created_at).toLocaleDateString("sv-SE"))}</span></div>
      </div>
      <div class="toolbar">
        <button class="btn small ghost danger" data-sug-reject="${esc(x.id)}">Avslå</button>
        <button class="btn small primary" data-sug-approve="${esc(x.id)}" ${c ? "" : "disabled"}>Godkänn</button>
      </div>
      ${x.comment ? `<p class="req-msg">${esc(x.comment)}</p>` : ""}
      <table class="sug-diff">
        <tbody>${changes.length ? changes.map((k) => `<tr><th>${FIELD_LABEL[k]}</th><td class="was">${esc(fieldText(k, c?.[k]))}</td><td>→</td><td class="now">${esc(fieldText(k, x.data[k]))}</td></tr>`).join("")
          : `<tr><td class="muted">Inga skillnader mot kursen som den är nu.</td></tr>`}</tbody>
      </table>
    </div>`;
}

function watchSection() {
  const w = state.watch;
  if (!w) return "";
  const alerts = watchAlerts();
  const when = (d) => new Date(d).toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" });
  if (!alerts.length) {
    return `<p class="muted small" style="margin:0">Studieplanerna på uu.se kontrollerades senast ${esc(when(w.checked_at))}. Inga nya ändringar.</p>`;
  }
  return alerts.map((p) => `
    <section class="card watch-card">
      <h2 style="margin-top:0"><span class="watch-lamp"></span> ${p.error ? "Studieplanen gick inte att läsa" : "Studieplanen har ändrats"}</h2>
      <p class="small" style="margin:0 0 8px"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>${p.changed_at && !p.error ? `, ändring upptäckt ${esc(when(p.changed_at))}` : ""}.</p>
      ${p.error ? `<p class="muted small">${esc(p.error)} Skriptet i scripts/watch_plans.py kan behöva uppdateras.</p>` : `
        <p class="muted small" style="margin:0 0 6px">Rader med minus har tagits bort och rader med plus har tillkommit. Uppdatera kurserna i koden om något påverkar examenskraven.</p>
        <pre class="watch-diff">${p.diff.map((l) => `<span class="${l[0] === "+" ? "add" : "del"}">${esc(l)}</span>`).join("\n")}${p.diff_more ? `\n… och ${p.diff_more} rader till` : ""}</pre>`}
      ${p.error ? "" : `<button class="btn small primary" data-watch-seen="${esc(p.id)}">Jag har kollat ändringen</button>`}
    </section>`).join("");
}

function renderAdmin(notice = null) {
  if (!state.requests) { app.innerHTML = `<p class="muted">Laddar förfrågningar…</p>`; refreshRequests(); return; }
  const { requests, allowed, error } = state.requests;
  const suggestions = state.requests.suggestions || [];
  const openSug = suggestions.filter((x) => x.status === "new");
  const open = requests.filter((r) => r.status === "new");
  const done = requests.filter((r) => r.status !== "new");
  const progName = (id) => PROGRAMS[id]?.name || (id === "annat" ? "Annat program" : id || "");
  const when = (t) => (t ? new Date(t).toLocaleDateString("sv-SE") : "");
  const item = (r, actions) => `
    <div class="req-item">
      <div>
        <div class="course-name">${esc(r.name)}</div>
        <div class="course-meta"><span>${esc(r.email)}</span>${r.program ? `<span>${esc(progName(r.program))}</span>` : ""}<span>${esc(when(r.created_at))}</span>
          ${r.status === "approved" ? `<span class="tag ts">Godkänd</span>` : r.status === "rejected" ? `<span class="tag">Avslagen</span>` : ""}</div>
      </div>
      <div class="toolbar">${actions}</div>
      ${r.message ? `<p class="req-msg">${esc(r.message)}</p>` : ""}
    </div>`;

  app.innerHTML = `
    <div class="stack">
      <div>
        <h1>Förfrågningar om konto</h1>
        <p class="muted" style="margin:0">Studenter som inte kommer åt sin skolmail (@${esc(store.SCHOOL_DOMAIN)}) kan begära ett konto med en annan adress.
        Kontrollera att personen studerar vid UU, till exempel i en klasslista eller genom att fråga, och godkänn sedan adressen.
        Därefter kan personen skapa kontot och välja lösenord själv. Konton som redan finns påverkas inte.</p>
      </div>
      ${error ? `<div class="card msg err">Kunde inte läsa förfrågningarna: ${esc(error)}. Har du kört den nya delen av supabase/schema.sql?</div>` : ""}
      ${notice ? `<div class="mail-note">${notice}</div>` : ""}
      ${watchSection()}
      <section class="card" style="padding:0">
        <h2 class="card-title">Väntar på svar (${open.length})</h2>
        ${open.length ? open.map((r) => item(r, `
          <button class="btn small ghost danger" data-reject="${esc(r.id)}">Avslå</button>
          <button class="btn small primary" data-approve="${esc(r.id)}">Godkänn</button>`)).join("")
          : `<p class="muted empty-pad">Inga nya förfrågningar.</p>`}
      </section>
      <section class="card" style="padding:0">
        <h2 class="card-title">Förslag på kursändringar (${openSug.length})</h2>
        ${state.requests.suggestionsMissing ? `<p class="warn-box small" style="margin:0 16px 16px">Förslagen kan inte läsas. Kör den nya delen av supabase/schema.sql.</p>` : ""}
        ${openSug.length ? openSug.map(suggestionItem).join("") : `<p class="muted empty-pad">Inga nya förslag.</p>`}
      </section>
      <section class="card">
        <h2 style="margin-top:0">Bekräftelse av e-post</h2>
        <p class="muted small" style="margin:0 0 10px">Om nya konton måste bekräfta sin adress via mejl styrs i Supabase, under Authentication → Sign In / Providers → Email → <em>Confirm email</em>.
        Avstängt kommer man in direkt, men vem som helst med en skolmailadress kan då skapa ett konto i någon annans namn. Slå på det om det blir ett problem.
        Supabase gratisversion skickar bara några få mejl i timmen.</p>
        <a class="btn small" href="https://supabase.com/dashboard/project/hcwlojzdhmgvgbtpghxw/auth/providers" target="_blank" rel="noopener">Öppna inställningen i Supabase</a>
      </section>
      <section class="card">
        <h2 style="margin-top:0">Godkända adresser</h2>
        <p class="muted small">De här adresserna kan skapa konto fast de inte är skolmail. Fick du en förfrågan på annat sätt, till exempel i ett meddelande, kan du lägga till adressen här.</p>
        <form id="allow-form" class="toolbar">
          <input type="email" name="email" required placeholder="namn@example.com" style="flex:1;min-width:220px" aria-label="E-postadress att godkänna">
          <button class="btn small primary" type="submit">Godkänn adress</button>
        </form>
        <div class="allowed-list" style="margin-top:10px">${allowed.map((a) => `<span>${esc(a.email)}<button type="button" data-unallow="${esc(a.email)}" aria-label="Ta bort ${esc(a.email)}" title="Ta bort">✕</button></span>`).join("") || `<span class="muted small" style="background:none">Inga ännu.</span>`}</div>
      </section>
      ${done.length ? `
        <details class="card" style="padding:0">
          <summary class="card-title" style="cursor:pointer">Tidigare förfrågningar (${done.length})</summary>
          ${done.map((r) => item(r, r.status === "approved" ? `<a class="btn small" href="${esc(approvalMail(r))}">Mejla igen</a>` : "")).join("")}
        </details>` : ""}
    </div>`;

  const find = (id) => requests.find((r) => String(r.id) === id);
  app.onclick = async (ev) => {
    const ws = ev.target.closest("[data-watch-seen]");
    if (ws) {
      const seen = watchSeen();
      seen[ws.dataset.watchSeen] = new Date().toISOString().slice(0, 10);
      try { localStorage.setItem(WATCH_SEEN_KEY, JSON.stringify(seen)); } catch { /* ignorera */ }
      updateAdminTab();
      renderAdmin();
      return;
    }
    const sa = ev.target.closest("[data-sug-approve]");
    const sr = ev.target.closest("[data-sug-reject]");
    if (sa || sr) {
      const x = suggestions.find((y) => String(y.id) === (sa || sr).dataset[sa ? "sugApprove" : "sugReject"]);
      const c = courseById(x.course_id);
      if (sr && !confirm(`Avslå förslaget om ${c?.name || x.course_id}?`)) return;
      (sa || sr).disabled = true;
      try {
        if (sa) {
          if (!c) throw new Error("Kursen finns inte längre i kurspoolen.");
          await saveCourse({ ...c, ...x.data });
        }
        await store.resolveSuggestion(x.id, sa ? "approved" : "rejected");
        await refreshRequests();
      } catch (e) { alert("Kunde inte spara: " + (e.message || e)); (sa || sr).disabled = false; }
      return;
    }
    const ap = ev.target.closest("[data-approve]");
    if (ap) {
      const r = find(ap.dataset.approve);
      ap.disabled = true;
      try {
        await store.allowEmail(r.email, r.id);
        await refreshRequests();
        renderAdmin(`<strong>${esc(r.email)} är godkänd.</strong> Skicka ett mejl så att ${esc(r.name)} vet att kontot kan skapas:
          <a class="btn small primary" href="${esc(approvalMail(r))}" style="margin-left:8px">Skriv mejl</a>`);
      } catch (e) { alert("Kunde inte godkänna: " + e.message); ap.disabled = false; }
      return;
    }
    const rj = ev.target.closest("[data-reject]");
    if (rj) {
      const r = find(rj.dataset.reject);
      if (!confirm(`Avslå förfrågan från ${r.name} (${r.email})?`)) return;
      try { await store.rejectRequest(r.id); await refreshRequests(); } catch (e) { alert("Kunde inte avslå: " + e.message); }
      return;
    }
    const un = ev.target.closest("[data-unallow]");
    if (un) {
      if (!confirm(`Ta bort ${un.dataset.unallow} från de godkända adresserna? Ett konto som redan finns ligger kvar.`)) return;
      try { await store.removeAllowedEmail(un.dataset.unallow); await refreshRequests(); } catch (e) { alert("Kunde inte ta bort: " + e.message); }
    }
  };
  $("#allow-form").onsubmit = async (ev) => {
    ev.preventDefault();
    const email = String(new FormData(ev.target).get("email") || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return alert("Skriv en giltig e-postadress.");
    try {
      await store.allowEmail(email);
      await refreshRequests();
      renderAdmin(`<strong>${esc(email)} är godkänd.</strong> Personen kan nu välja Skapa konto med adressen.`);
    } catch (e) { alert("Kunde inte godkänna: " + e.message); }
  };
}

start();
