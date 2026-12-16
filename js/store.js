// Datalager. Använder Supabase om config.js är ifylld, annars demoläge med localStorage.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { BY_CODE, offeringsOf } from "./courses.js";

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;

// years: antal år i planen (5, eller fler för den som tar paus eller läser på deltid).
// summers: år som följs av en sommar med sommarkurser.
// hide_done: planerade och avklarade kurser syns inte för andra ESare (pågående syns alltid).
export const MIN_YEARS = 5, MAX_YEARS = 8;
// program: "ES", "I" eller "none" (eget upplägg). Äldre planer saknar fältet och är ES.
export const PROGRAM_IDS = ["ES", "I", "none"];
export const emptyPlan = () => ({ name: "", start_year: null, hide_done: false, program: "ES", years: MIN_YEARS, rows: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }, summers: [], items: [] });

const STATUS_OK = new Set(["planned", "ongoing", "done"]);
const int = (v, lo, hi, d) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : d; };
const txt = (v, max) => (typeof v === "string" ? v.slice(0, max) : v == null ? "" : String(v).slice(0, max));

// Validerar en plan (egen eller en annan ESare) så att trasig eller elak data inte
// kan krascha sidan eller smyga in HTML.
function cleanItem(it) {
  if (!it || typeof it !== "object") return null;
  const out = {
    id: txt(it.id, 40) || "i" + Math.random().toString(36).slice(2),
    year: int(it.year, 1, MAX_YEARS, 1), period: int(it.period, 1, 4, 1), row: int(it.row, 0, 5, 0),
    span: int(it.span, 1, 4, 1), thick: !!it.thick,
    status: STATUS_OK.has(it.status) ? it.status : "planned",
  };
  if (out.period + out.span - 1 > 4) out.span = 5 - out.period;
  if (!out.thick && int(it.h, 2, 2, 0)) out.h = 2; // kurs som tar två rader (högre studietakt)
  // Sommarkurs: sommaren efter år `year`, en enda period, `row` är ordningen i listan.
  if (it.summer) Object.assign(out, { summer: true, year: int(it.year, 1, MAX_YEARS - 1, 1), period: 1, span: 1, thick: false, row: int(it.row, 0, 99, 0) });
  if (out.summer) delete out.h;
  if (it.code) out.code = txt(it.code, 40);
  if (it.eligOk) out.eligOk = true; // "Jag är behörig ändå"
  if (it.profileAs === "aff" || it.profileAs === "dig") out.profileAs = it.profileAs; // räknas till en profilering (I)
  if (it.custom && typeof it.custom === "object") {
    const c = it.custom;
    out.custom = { name: txt(c.name, 160) || "Namnlös kurs", code: txt(c.code, 20), hp: Math.max(0, Math.min(60, Number(c.hp) || 0)), level: txt(c.level, 4), teknik: !!c.teknik };
  }
  if (it.snap && typeof it.snap === "object") {
    out.snap = { name: txt(it.snap.name, 160), hp: Math.max(0, Math.min(60, Number(it.snap.hp) || 0)), level: txt(it.snap.level, 4), teknik: !!it.snap.teknik };
  }
  return out.code || out.custom ? out : null;
}

const normalize = (p) => {
  const items = (Array.isArray(p.items) ? p.items : []).map(cleanItem).filter(Boolean);
  // Planen har minst så många år att alla kurser får plats
  const years = Math.max(int(p.years, MIN_YEARS, MAX_YEARS, MIN_YEARS), ...items.map((it) => it.year + (it.summer ? 1 : 0)));
  const rows = {};
  for (let y = 1; y <= years; y++) rows[y] = int(p.rows?.[y], 1, 6, 3);
  const summers = new Set((Array.isArray(p.summers) ? p.summers : []).map((y) => int(y, 1, years - 1, 0)).filter(Boolean));
  for (const it of items) if (it.summer) summers.add(it.year);
  return {
    ...emptyPlan(), ...p,
    name: txt(p.name, 80), start_year: int(p.start_year, 2010, 2040, null), hide_done: !!p.hide_done,
    program: PROGRAM_IDS.includes(p.program) ? p.program : "ES",
    years, rows, summers: [...summers].sort((a, b) => a - b), items,
  };
};

let sb = null;

// "Kom ihåg mig": inloggningen sparas i localStorage (finns kvar när webbläsaren stängs)
// eller i sessionStorage (försvinner när fliken stängs).
const REMEMBER_KEY = "es-remember";
const remembers = () => { try { return localStorage.getItem(REMEMBER_KEY) !== "0"; } catch { return true; } };
const authStorage = {
  getItem: (k) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
  setItem: (k, v) => {
    try {
      const keep = remembers();
      (keep ? localStorage : sessionStorage).setItem(k, v);
      (keep ? sessionStorage : localStorage).removeItem(k);
    } catch { /* ignorera */ }
  },
  removeItem: (k) => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* ignorera */ } },
};

// Kom användaren hit via en länk för att återställa lösenordet? (läses innan klienten tolkar adressen)
export const RECOVERY_LINK = /type=recovery/.test(location.hash);

async function client() {
  if (!sb) {
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm");
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  }
  return sb;
}

// ---------- Inloggning ----------

const siteUrl = () => location.origin + location.pathname;

// Supabases felmeddelanden på svenska
function authError(error) {
  const m = String(error?.message || error || "");
  if (/failed to fetch|network|load failed/i.test(m)) return new Error("Kunde inte nå servern. Kontrollera internetanslutningen och försök igen.");
  if (/invalid login credentials/i.test(m)) return new Error("Fel e-post eller lösenord.");
  if (/email not confirmed/i.test(m)) return new Error("Du behöver bekräfta din e-post först. Klicka på länken i mejlet vi skickade.");
  if (/already registered|already exists/i.test(m)) return new Error("Det finns redan ett konto med den e-posten. Logga in eller återställ lösenordet.");
  // Supabase skickar bara ett fåtal mejl per timme (bekräftelse, nytt lösenord) med sin inbyggda e-post
  if (/email rate limit/i.test(m)) return new Error("Sidan har skickat för många mejl den senaste timmen. Försök igen om en timme, eller kontakta den som driver sidan.");
  if (/rate limit|too many/i.test(m)) return new Error("För många försök. Vänta en stund och försök igen.");
  if (/password should be|weak password|at least/i.test(m)) return new Error("Lösenordet är för svagt. Använd minst 8 tecken.");
  if (/same password|different from the old/i.test(m)) return new Error("Det nya lösenordet måste skilja sig från det gamla.");
  // Databasen stoppar adresser som varken är skolmail eller godkända (supabase/schema.sql)
  if (/database error saving new user/i.test(m)) {
    return Object.assign(new Error(`Använd din skolmail (@${SCHOOL_DOMAIN}). Har du inte tillgång till den kan du begära ett konto.`), { notAllowed: true });
  }
  return new Error(m || "Något gick fel.");
}

// Demoläget: man är inloggad tills man loggar ut (så att inloggningssidan går att prova).
const DEMO_OUT = "es-demo-out";
const demoUser = () => { try { return sessionStorage.getItem(DEMO_OUT) === "1" ? null : { id: "demo", email: "demo@example.com" }; } catch { return null; } };
const demoLogin = () => { try { sessionStorage.removeItem(DEMO_OUT); } catch { /* ignorera */ } };

export async function getUser() {
  if (DEMO) return demoUser();
  const { data } = await (await client()).auth.getSession();
  return data.session?.user ?? null;
}

export async function onAuthChange(cb) {
  if (DEMO) return;
  // setTimeout: Supabase-anrop direkt i callbacken kan låsa sig (supabase-js v2)
  (await client()).auth.onAuthStateChange((event, session) => setTimeout(() => cb(session?.user ?? null, event), 0));
}

export async function signIn(email, password, remember) {
  try { localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0"); } catch { /* ignorera */ }
  if (DEMO) return demoLogin();
  const { error } = await (await client()).auth.signInWithPassword({ email, password });
  if (error) throw authError(error);
}

// Konton skapas med skolmailen. Andra adresser måste först godkännas av en administratör
// (tabellen allowed_emails). Kontrollen görs i databasen; här ger vi bara ett tydligt besked.
export const SCHOOL_DOMAIN = "student.uu.se";
export const isSchoolEmail = (email) => String(email).toLowerCase().endsWith("@" + SCHOOL_DOMAIN);

// Namnet ur skolmailen: anna-karin.svensson.1234@student.uu.se → "Anna-Karin Svensson".
// Delar med siffror (det sista ledet) tas bort. Ger "" för andra adresser.
export function nameFromEmail(email) {
  if (!isSchoolEmail(email)) return "";
  const cap = (w) => w.split("-").map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join("-");
  return String(email).toLowerCase().split("@")[0].split(".")
    .filter((w) => w && !/\d/.test(w)).map(cap).join(" ").slice(0, 80);
}

// Namnet som angavs i förfrågan om konto, för den som inte använder skolmailen.
export async function requestedName(user) {
  const email = String(user?.email || "").toLowerCase();
  if (DEMO) {
    const all = lsGet("es-requests", []).filter((r) => r.email === email);
    return (all.find((r) => r.status === "approved") || all[0])?.name || "";
  }
  const { data, error } = await (await client()).rpc("my_request_name");
  // Funktionen finns inte förrän schema.sql har körts igen; då fyller man i namnet själv.
  if (error) { console.warn("Kunde inte hämta namnet från förfrågan:", error.message); return ""; }
  return typeof data === "string" ? data.trim().slice(0, 80) : "";
}

// Returnerar true om kontot kan användas direkt, false om e-posten först måste bekräftas.
export async function signUp(email, password, remember) {
  if (DEMO && !isSchoolEmail(email) && !lsGet("es-allowed", []).includes(email)) throw authError("Database error saving new user");
  try { localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0"); } catch { /* ignorera */ }
  if (DEMO) { demoLogin(); try { localStorage.removeItem("es-master-plan-v3"); } catch { /* ignorera */ } return true; }
  const { data, error } = await (await client()).auth.signUp({ email, password, options: { emailRedirectTo: siteUrl() } });
  if (error) throw authError(error);
  return !!data.session;
}

export async function sendPasswordReset(email) {
  if (DEMO) return;
  const { error } = await (await client()).auth.resetPasswordForEmail(email, { redirectTo: siteUrl() });
  if (error) throw authError(error);
}

export async function updatePassword(password) {
  const { error } = await (await client()).auth.updateUser({ password });
  if (error) throw authError(error);
}

export async function signOut() {
  if (DEMO) { try { sessionStorage.setItem(DEMO_OUT, "1"); } catch { /* ignorera */ } return; }
  await (await client()).auth.signOut();
}

// ---------- Planer ----------

const fromRow = (r) => normalize({
  user_id: r.user_id, name: r.name, start_year: r.start_year, hide_done: r.hide_done,
  program: r.plan?.program, years: r.plan?.years, rows: r.plan?.rows, summers: r.plan?.summers, items: r.plan?.items, updated_at: r.updated_at,
});

export async function loadMyPlan(user) {
  if (DEMO) {
    try {
      const raw = localStorage.getItem("es-master-plan-v3");
      if (raw) return normalize(JSON.parse(raw));
    } catch { /* tomt */ }
    return { ...emptyPlan(), isNew: true };
  }
  const { data, error } = await (await client()).from("plans").select("*").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data ? fromRow(data) : { ...emptyPlan(), isNew: true };
}

export async function saveMyPlan(user, plan) {
  if (DEMO) {
    try { localStorage.setItem("es-master-plan-v3", JSON.stringify(plan)); } catch { /* ignorera */ }
    return;
  }
  const row = {
    user_id: user.id,
    name: plan.name.trim(),
    start_year: plan.start_year || null,
    hide_done: !!plan.hide_done,
    plan: { program: plan.program, years: plan.years, rows: plan.rows, summers: plan.summers, items: plan.items },
    updated_at: new Date().toISOString(),
  };
  const { error } = await (await client()).from("plans").upsert(row);
  if (error) throw error;
}

export async function loadClassmates(user) {
  // Databasfunktionen tar själv bort allt utom pågående kurser för den som valt att dölja sin plan.
  if (DEMO) return DEMO_CLASSMATES.map((p) => normalize(p.hide_done ? { ...p, items: p.items.filter((it) => it.status === "ongoing") } : p));
  const { data, error } = await (await client()).rpc("classmate_plans");
  if (error) throw error;
  return data.map(fromRow).filter((p) => p.name).sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

// ---------- Vänner (studenter från andra program som visas bland ens klasskompisar) ----------

export async function loadFriends(user) {
  if (DEMO) return lsGet("es-friends", []);
  const { data, error } = await (await client()).from("friends").select("friend_id").eq("user_id", user.id);
  if (error) {
    // Tabellen finns inte förrän schema.sql har körts igen; sidan fungerar ändå utan vänner.
    console.warn("Kunde inte läsa vänner:", error.message);
    return [];
  }
  return data.map((r) => r.friend_id);
}

export async function addFriend(user, id) {
  if (DEMO) return lsSet("es-friends", [...new Set([...lsGet("es-friends", []), id])]);
  const { error } = await (await client()).from("friends").upsert({ user_id: user.id, friend_id: id }, { ignoreDuplicates: true });
  if (error) throw error;
}

export async function removeFriend(user, id) {
  if (DEMO) return lsSet("es-friends", lsGet("es-friends", []).filter((x) => x !== id));
  const { error } = await (await client()).from("friends").delete().eq("user_id", user.id).eq("friend_id", id);
  if (error) throw error;
}

// ---------- Kurspoolen (delad mellan alla) ----------

const lsGet = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignorera */ } };

export async function loadPool() {
  if (DEMO) return { courseRows: Object.values(lsGet("es-pool-courses", {})), folderRows: Object.values(lsGet("es-pool-folders", {})) };
  const sb = await client();
  const [c, f] = await Promise.all([sb.from("pool_courses").select("*"), sb.from("pool_folders").select("*")]);
  if (c.error) throw c.error;
  if (f.error) throw f.error;
  return { courseRows: c.data, folderRows: f.data };
}

export async function savePoolCourse(id, data, by) {
  const row = { id, data, updated_by: by, updated_at: new Date().toISOString() };
  if (DEMO) { const all = lsGet("es-pool-courses", {}); all[id] = row; lsSet("es-pool-courses", all); return; }
  const { error } = await (await client()).from("pool_courses").upsert(row);
  if (error) throw error;
}

export async function deletePoolCourse(id) {
  if (DEMO) { const all = lsGet("es-pool-courses", {}); delete all[id]; lsSet("es-pool-courses", all); return; }
  const { error } = await (await client()).from("pool_courses").delete().eq("id", id);
  if (error) throw error;
}

export async function savePoolFolder(folder, by) {
  const row = { id: folder.id, name: folder.name, description: folder.description || "", sort: folder.sort ?? 100, updated_by: by, updated_at: new Date().toISOString() };
  if (DEMO) { const all = lsGet("es-pool-folders", {}); all[row.id] = row; lsSet("es-pool-folders", all); return; }
  const { error } = await (await client()).from("pool_folders").upsert(row);
  if (error) throw error;
}

export async function deletePoolFolder(id) {
  if (DEMO) { const all = lsGet("es-pool-folders", {}); delete all[id]; lsSet("es-pool-folders", all); return; }
  const { error } = await (await client()).from("pool_folders").delete().eq("id", id);
  if (error) throw error;
}

// ---------- Förfrågningar om konto utan skolmail ----------
// Vem som helst kan skicka en förfrågan (även utloggad). Bara administratörer kan läsa
// förfrågningarna och godkänna adresser. Se supabase/schema.sql.

export async function requestAccess({ name, email, program, message }) {
  const row = { name: txt(name, 80).trim(), email: txt(email, 254).trim().toLowerCase(), program: txt(program, 40), message: txt(message, 500).trim() };
  if (DEMO) {
    const all = lsGet("es-requests", []);
    if (all.some((r) => r.email === row.email && r.status === "new")) throw new Error("Det finns redan en förfrågan för den adressen. Du får ett mejl när den är godkänd.");
    all.unshift({ ...row, id: "r" + Date.now(), status: "new", created_at: new Date().toISOString() });
    return lsSet("es-requests", all);
  }
  const { error } = await (await client()).from("access_requests").insert(row);
  if (error?.code === "23505") throw new Error("Det finns redan en förfrågan för den adressen. Du får ett mejl när den är godkänd.");
  if (error) throw authError(error);
}

export async function isAdmin(user) {
  if (DEMO) return true;
  const { data, error } = await (await client()).from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return !error && !!data;
}

export async function loadRequests() {
  if (DEMO) return { requests: lsGet("es-requests", []), allowed: lsGet("es-allowed", []).map((email) => ({ email })), suggestions: lsGet("es-suggestions", []) };
  const sb = await client();
  const [r, a, sg] = await Promise.all([
    sb.from("access_requests").select("*").order("created_at", { ascending: false }).limit(200),
    sb.from("allowed_emails").select("*").order("added_at", { ascending: false }).limit(500),
    sb.from("course_suggestions").select("*").order("created_at", { ascending: false }).limit(200),
  ]);
  if (r.error) throw r.error;
  if (a.error) throw a.error;
  // Tabellen för förslag finns inte förrän schema.sql har körts igen
  if (sg.error) console.warn("Kunde inte läsa förslag:", sg.error.message);
  return { requests: r.data, allowed: a.data, suggestions: sg.error ? [] : sg.data, suggestionsMissing: !!sg.error };
}

// ---------- Förslag på ändringar av kurser (godkänns av administratörer) ----------

export async function suggestCourseChange(courseId, data, comment, byName = "") {
  const row = { course_id: String(courseId), data, comment: txt(comment, 500).trim() };
  if (DEMO) {
    const all = lsGet("es-suggestions", []);
    all.unshift({ ...row, id: "s" + Date.now(), status: "new", created_by_name: byName || "Du", created_at: new Date().toISOString() });
    return lsSet("es-suggestions", all);
  }
  const { error } = await (await client()).from("course_suggestions").insert(row);
  if (error) throw error;
}

export async function resolveSuggestion(id, status) {
  if (DEMO) return lsSet("es-suggestions", lsGet("es-suggestions", []).map((x) => (x.id === id ? { ...x, status } : x)));
  const { error } = await (await client()).from("course_suggestions").update({ status }).eq("id", id);
  if (error) throw error;
}

// Godkänner en adress (så att den kan skapa konto) och markerar förfrågan som klar.
export async function allowEmail(email, requestId = null) {
  email = String(email).trim().toLowerCase();
  if (DEMO) {
    lsSet("es-allowed", [...new Set([email, ...lsGet("es-allowed", [])])]);
    if (requestId) lsSet("es-requests", lsGet("es-requests", []).map((r) => (r.id === requestId ? { ...r, status: "approved" } : r)));
    return;
  }
  const sb = await client();
  const { error } = await sb.from("allowed_emails").upsert({ email });
  if (error) throw error;
  if (requestId) {
    const u = await sb.from("access_requests").update({ status: "approved" }).eq("id", requestId);
    if (u.error) throw u.error;
  }
}

export async function rejectRequest(requestId) {
  if (DEMO) return lsSet("es-requests", lsGet("es-requests", []).map((r) => (r.id === requestId ? { ...r, status: "rejected" } : r)));
  const { error } = await (await client()).from("access_requests").update({ status: "rejected" }).eq("id", requestId);
  if (error) throw error;
}

export async function removeAllowedEmail(email) {
  if (DEMO) return lsSet("es-allowed", lsGet("es-allowed", []).filter((e) => e !== email));
  const { error } = await (await client()).from("allowed_emails").delete().eq("email", email);
  if (error) throw error;
}

// ---------- Betyg (privata, syns bara för en själv) ----------

export async function loadGrades(user) {
  if (DEMO) return lsGet("es-grades", {});
  const { data, error } = await (await client()).from("grades").select("grades").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data?.grades || {};
}

export async function saveGrades(user, grades) {
  if (DEMO) return lsSet("es-grades", grades);
  const { error } = await (await client()).from("grades").upsert({ user_id: user.id, grades, updated_at: new Date().toISOString() });
  if (error) throw error;
}

// ---------- Omdömen om kurser (0–5 stjärnor och en kort mening) ----------
// mine: { kurs-id: { stars, comment } } för den inloggade. all: allas omdömen utan namn.

export const COMMENT_MAX = 140;

export async function loadRatings(user) {
  if (DEMO) {
    const mine = lsGet("es-ratings", {});
    const all = [...DEMO_RATINGS, ...Object.entries(mine).map(([course_id, r]) => ({ course_id, ...r, mine: true }))];
    return { mine, all };
  }
  const sb = await client();
  const [m, a] = await Promise.all([
    sb.from("course_ratings").select("course_id, stars, comment").eq("user_id", user.id),
    sb.rpc("course_ratings_all"),
  ]);
  // Tabellen finns inte förrän schema.sql har körts igen; sidan fungerar ändå utan omdömen.
  if (m.error || a.error) {
    console.warn("Kunde inte läsa omdömen:", (m.error || a.error).message);
    return { mine: {}, all: [], missing: true };
  }
  // Omdömena i all är utan namn. Märk de egna, så att de kan bytas ut när man ändrar sitt omdöme.
  const all = a.data.map((r) => ({ ...r }));
  for (const r of m.data) {
    const own = all.find((x) => !x.mine && x.course_id === r.course_id && x.stars === r.stars && x.comment === r.comment);
    if (own) own.mine = true;
  }
  return {
    mine: Object.fromEntries(m.data.map((r) => [r.course_id, { stars: r.stars, comment: r.comment }])),
    all,
  };
}

// stars null tar bort omdömet.
export async function saveRating(user, courseId, stars, comment = "") {
  comment = txt(comment, COMMENT_MAX).trim();
  if (DEMO) {
    const mine = lsGet("es-ratings", {});
    if (stars == null) delete mine[courseId]; else mine[courseId] = { stars, comment };
    return lsSet("es-ratings", mine);
  }
  const sb = await client();
  const { error } = stars == null
    ? await sb.from("course_ratings").delete().eq("user_id", user.id).eq("course_id", courseId)
    : await sb.from("course_ratings").upsert({ user_id: user.id, course_id: courseId, stars, comment, updated_at: new Date().toISOString() });
  if (error) throw error;
}

const DEMO_RATINGS = [
  { course_id: "1TE038", stars: 5, comment: "Rolig kurs med bra projekt." },
  { course_id: "1TE038", stars: 4, comment: "" },
  { course_id: "1FA410", stars: 3, comment: "Intressant men mycket att läsa." },
  { course_id: "1TS359", stars: 4, comment: "Bra föreläsare." },
  { course_id: "1TE700", stars: 2, comment: "Rörig labbdel." },
];

// ---------- Exempeldata för demoläget ----------

// Lägger kurser på deras ordinarie plats (rad 0) – räcker för ESare-vyn.
const demoItems = (list) => list.map(([code, status], i) => {
  const off = offeringsOf(BY_CODE[code])[0];
  return { id: "d" + i, code, status, year: off.year ?? 5, period: off.periods?.[0] ?? 1, row: 0, span: off.periods?.length ?? 1 };
});

const DEMO_CLASSMATES = [
  { name: "Alva Lindqvist", start_year: 2022, items: demoItems([["1TE029", "done"], ["1TE038", "done"], ["1TE028", "ongoing"], ["TN0347", "ongoing"], ["1KB274", "ongoing"], ["1FA392", "planned"]]) },
  { name: "Omar Haddad", start_year: 2022, items: [...demoItems([["1FA410", "done"], ["1TS309", "done"], ["1TE700", "ongoing"], ["1FA412", "done"], ["1FA594", "planned"], ["1FA392", "planned"]]), { id: "x1", year: 4, period: 1, row: 1, span: 2, status: "done", custom: { code: "", name: "Utbytesstudier DTU, Energy Systems", hp: 15, level: "A1N", teknik: true } }] },
  { name: "Elin Sjöberg", start_year: 2022, items: demoItems([["1TE035", "done"], ["TN0352", "done"], ["1TE028", "ongoing"], ["TN0350", "ongoing"], ["1RT890", "ongoing"], ["EX1032", "planned"]]) },
  { name: "Viktor Nyström", start_year: 2023, hide_done: true, items: [...demoItems([["1TE029", "ongoing"], ["1TE765", "ongoing"], ["1TE038", "planned"], ["1RT495", "planned"], ["1TE655", "done"]]), { id: "s1", year: 3, summer: true, row: 0, status: "planned", code: "1FA456" }] },
  { name: "Sara Bergman", start_year: 2023, items: demoItems([["1FA410", "ongoing"], ["1TS359", "planned"], ["1TS309", "planned"], ["1FA591", "planned"]]) },
  { name: "Hugo Ek", start_year: 2022, program: "I", items: [
    { id: "i1", code: "1DL360", status: "ongoing", year: 4, period: 1, row: 0, span: 1 },
    { id: "i2", code: "1TE763", status: "ongoing", year: 4, period: 1, row: 1, span: 2 },
    { id: "i3", code: "1RT700", status: "planned", year: 4, period: 3, row: 0, span: 1 },
    { id: "i4", code: "1TS354", status: "planned", year: 5, period: 3, row: 0, span: 2, thick: true },
  ] },
  { name: "Maja Holm", start_year: 2023, program: "I", items: [
    { id: "i5", code: "1TS340", status: "ongoing", year: 4, period: 1, row: 0, span: 1 },
    { id: "i6", code: "1TS363", status: "ongoing", year: 4, period: 1, row: 1, span: 1 },
    { id: "i7", code: "1TS328", status: "planned", year: 4, period: 2, row: 0, span: 1 },
  ] },
].map((p, i) => normalize({ user_id: "demo-" + i, ...p }));
