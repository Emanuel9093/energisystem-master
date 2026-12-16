// Betygsfördelningar från Ladok (resultatintyg, december 2026). Andel och antal studenter
// per betyg för alla som läst kursen under minst två år med samma betygsskala.
// Kurskod → [antal med 5, antal med 4, antal med 3] eller { G: antal } för godkänd/underkänd.
// Underkända räknas inte med i Ladoks fördelning.

import { PROGRAM_LIST } from "./programs.js";

// Datumet fördelningarna lades in. Visas vid fördelningen på sidan.
export const DIST_ADDED = "16 december 2026";
export const DIST_SOURCE = `Ladok, inlagd ${DIST_ADDED}`;

const DIST = {
  // Uppsala universitet
  "1MA090": [1299, 989, 1197], // Algebra och geometri
  "1MA013": [2575, 2735, 3272], // Envariabelanalys
  "1FA105": [640, 706, 1223], // Mekanik baskurs
  "1TD433": [1579, 1208, 2329], // Programmeringsteknik I
  "1MA016": [1114, 1291, 1844], // Flervariabelanalys
  "1FA514": [579, 706, 2100], // Elektromagnetism I
  "1FA527": [290, 449, 1315], // Teknisk termodynamik
  "1FA102": [257, 706, 1712], // Mekanik II
  "1TD342": [140, 241, 918], // Introduktion till beräkningsvetenskap
  "1EL004": [44, 40, 33], // Elkretsanalys
  "1FA529": [79, 212, 90], // Strömningsmekanik för energirelaterade tillämpningar
  "1MA024": [2431, 2407, 3077], // Linjär algebra II
  "1TD352": [153, 273, 704], // Beräkningsvetenskap för dataanalys
  "1MA034": [1620, 1845, 2993], // Transformmetoder
  "1TE655": [229, 393, 746], // Elkraftteknik
  "1RT490": [701, 1484, 2748], // Reglerteknik I
  "1FA311": { G: 506 }, // Självständigt arbete i energisystem
  "1MA226": [61, 62, 114], // Reell analys
  "1MS036": [63, 57, 53], // Sannolikhetsteori II
  "1TD186": [93, 134, 113], // Finansiella beräkningsmetoder
  // Sveriges lantbruksuniversitet
  KE0049: [56, 73, 105], // Allmän kemi och kemiska energikällor
  MS0073: [16, 57, 47], // Grundläggande matematisk statistik
  BI1360: [18, 59, 129], // Energisystemens biogeokemiska förutsättningar
  KE0068: [67, 81, 98], // Organisk kemi med energitillämpningar (äldre kod)
  TN0285: [29, 109, 158], // Energi- och livscykelanalys
  KE0069: [98, 127, 64], // Energisystemens miljöpåverkan
  TN0362: [31, 45, 52], // Systemanalys med energitillämpningar (äldre kod)
  "FÖ0498": [9, 29, 98], // Ekonomistyrning för ingenjörer
};

// Samma kurs med en annan kod (t.ex. ny kurskod) får den gamla kodens fördelning.
const twins = (code) => PROGRAM_LIST.flatMap((p) => p.pairs).filter((pair) => pair.includes(code)).flat();

// Fördelningen för en kurs: { scale: "543" | "G", parts: [{ grade, n, pct }], n, from }
// from är koden fördelningen gäller om den är en annan kurskod. null om den saknas.
export function distFor(...codes) {
  const tried = codes.filter(Boolean).map((c) => String(c).toUpperCase());
  let from = tried.find((c) => DIST[c]);
  if (!from) from = tried.flatMap(twins).find((c) => DIST[c]);
  if (!from) return null;
  const d = DIST[from];
  if (!Array.isArray(d)) return { scale: "G", parts: [{ grade: "G", n: d.G, pct: 100 }], n: d.G, from: tried.includes(from) ? null : from };
  const n = d[0] + d[1] + d[2];
  const parts = ["5", "4", "3"].map((grade, i) => ({ grade, n: d[i], pct: (d[i] / n) * 100 }));
  return { scale: "543", parts, n, from: tried.includes(from) ? null : from };
}
