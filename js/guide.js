// Guidesidan: vad som krävs för examen och hur sidan används. Kraven skiljer sig
// mellan programmen, resten är gemensamt.

import { SCHOOL_DOMAIN } from "./store.js";

const PARTS_ES = [
  { hp: 175, label: "Obligatoriska kurser åk 1–3", sub: "inkl. självständigt arbete 15 hp", cls: "p-obl" },
  { hp: 30, label: "Teknik och system", sub: "minst 3 kurser à 10 hp", cls: "p-ts" },
  { hp: 30, label: "Examensarbete", sub: "30 hp, A2E", cls: "p-ex" },
  { hp: 35, label: "Valbara ur studieplanen", sub: "varav minst 20 hp tekniska/naturvet.", cls: "p-val" },
  { hp: 30, label: "Valfritt", sub: "vilket ämne som helst vid UU/SLU", cls: "p-free" },
];

const PARTS_I = [
  { hp: 180, label: "Obligatoriska kurser åk 1–3", sub: "inkl. självständigt arbete 15 hp", cls: "p-obl" },
  { hp: 35, label: "Obligatoriska kurser åk 4–5", sub: "ledning, strategi och vetenskaplig metod", cls: "p-ts" },
  { hp: 30, label: "Examensarbete", sub: "30 hp, A2E", cls: "p-ex" },
  { hp: 40, label: "Profileringskurser", sub: "20 + 10 hp i profileringarna och 10 hp till", cls: "p-val" },
  { hp: 15, label: "Valfritt", sub: "högst 15 hp, vid UU eller annat lärosäte", cls: "p-free" },
];

const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

function hpBar(parts) {
  return `
        <div class="hp-bar" role="img" aria-label="Fördelning av 300 hp">
          ${parts.map((p) => `<div class="${p.cls}" style="flex:${p.hp}"><strong>${p.hp} hp</strong><span>${p.label}</span></div>`).join("")}
        </div>
        <div class="hp-legend">
          ${parts.map((p) => `<div><i class="${p.cls}"></i><span><strong>${p.label}</strong> · ${p.hp} hp<br><small>${p.sub}</small></span></div>`).join("")}
        </div>
        <p class="muted small">Fördelningen är ett exempel. Valbara och valfria kurser kan bytas mot varandra så länge kraven nedan är uppfyllda.</p>`;
}

function kravES(prog) {
  return `
        <p>Examen omfattar <strong>300 hp</strong>. De tre första åren är nästan helt obligatoriska. Under år 4–5 väljer du
        själv kurser, men valen måste uppfylla kraven nedan. Så här brukar de 300 hp fördelas:</p>
        ${hpBar(PARTS_ES)}
        <h3>Kraven som sidan kontrollerar</h3>
        <ol class="req-list">
          <li><strong>300 hp totalt</strong> med godkända kurser. Det går bra att ta ut examen med upp till 304,5 hp.</li>
          <li><strong>Alla obligatoriska kurser</strong> i studieplanen. Självständigt arbete och examensarbete kan läsas vid UU eller SLU, men bara en av varianterna räknas. Har du läst de äldre kurserna Strömningsmekanik för energirelaterade tillämpningar (1FA529) eller Termokemisk omvandling (TN0319) räknas de i stället för Strömningsmekanik (1EL016) respektive Produktion och transport av värme (1FA540).</li>
          <li><strong>Examensarbete 30 hp</strong> på A2E-nivå inom teknik (termin 10).</li>
          <li><strong>Minst 90 hp på avancerad nivå</strong> (A1N, A1F, A2E), examensarbetet inräknat. Exjobbet och tre teknik och system-kurser ger 60 hp, så du behöver minst 30 hp till på avancerad nivå.</li>
          <li><strong>Minst 150 hp inom huvudområdet teknik</strong>, varav <strong>minst 60 hp på avancerad nivå</strong>.</li>
          <li><strong>Minst 10 hp teknik på A1F-nivå</strong>, examensarbetet inte inräknat. Exempel: Elkraftsystemanalys, Energisystemplanering och Generatordesign.</li>
          <li><strong>Minst tre "teknik och system"-kurser</strong> i åk 4–5 (30 hp). Elkraftsystemanalys räknas också som en sådan.</li>
          <li><strong>Minst 20 hp valbara tekniska eller naturvetenskapliga kurser ur studieplanen</strong>, utöver de tre teknik och system-kurserna. Miljörätt, Ingenjörsetik och Stora sociotekniska system räknas inte hit.</li>
          <li><strong>Högst 30 hp valfria kurser</strong> utanför studieplanen, från vilket huvudområde som helst vid UU eller SLU. Här ingår också kurspaketet i teknikbaserat entreprenörskap.</li>
        </ol>
        <p>Vissa kurser får inte räknas in tillsammans, till exempel 1TS309/1GV134 och 1KB274/1KB765. Sidan varnar om du har valt båda. Hela listan finns i
        ${link(prog.studyPlanUrl, "studieplanen")}, och kraven finns i ${link(prog.eduPlanUrl, "utbildningsplanen")}.</p>`;
}

function kravI(prog) {
  return `
        <p>Examen omfattar <strong>300 hp</strong>. De tre första åren är obligatoriska. Under år 4–5 läser du några obligatoriska kurser
        och väljer kurser i de två profileringarna <em>Affärsutveckling och innovation</em> och <em>Industriell analys och digitalisering</em>.
        Så här brukar de 300 hp fördelas:</p>
        ${hpBar(PARTS_I)}
        <h3>Kraven som sidan kontrollerar</h3>
        <ol class="req-list">
          <li><strong>300 hp totalt</strong> med godkända kurser. Det går bra att ta ut examen med upp till 304,5 hp.</li>
          <li><strong>Alla obligatoriska kurser</strong> i studieplanen, inklusive Självständigt arbete i industriell ekonomi (15 hp).</li>
          <li><strong>Examensarbete 30 hp</strong> på A2E-nivå inom teknik (termin 10).</li>
          <li><strong>Minst 90 hp på avancerad nivå</strong>, examensarbetet inräknat. <strong>Minst 10 hp</strong> av dem ska vara på <strong>A1F-nivå</strong>, examensarbetet inte inräknat.</li>
          <li><strong>Minst 150 hp inom huvudområdet teknik</strong>, varav <strong>minst 60 hp på avancerad nivå</strong>.</li>
          <li><strong>Minst 20 hp i en profilering och minst 10 hp i den andra.</strong> Etik i teknik och organisering (1TS353) räknas till vilken som helst av dem. Profileringskurserna ges termin 7–9.</li>
          <li><strong>Ytterligare 10 hp som passar profilerna.</strong> Sidan räknar profileringskurser utöver 20 + 10 hp. Andra kurser kan också passa, fråga studievägledningen.</li>
          <li><strong>Högst 15 hp valfria kurser</strong>, vid UU eller vid andra lärosäten i eller utanför Sverige.</li>
        </ol>
        <p>Vissa kurser får inte räknas in tillsammans, till exempel Organisering av teknikintensivt arbete (1TS363) och Organisering av kunskapsintensivt arbete (1TE779),
        och Modellering och optimering av produktionssystem (1TS360) och av logistiska system (1TE776). Sidan varnar om du har valt båda. Hela listan finns i
        ${link(prog.studyPlanUrl, "studieplanen")}, och kraven finns i ${link(prog.eduPlanUrl, "utbildningsplanen")}.</p>`;
}

function kravNone() {
  return `
        <p>Du har valt att fylla i planen själv, utan programplan. Sidan kontrollerar då bara de allmänna kraven för
        civilingenjörsexamen vid Uppsala universitet. Ditt programs egna krav, till exempel obligatoriska kurser, kontrolleras inte.
        Byt program under Min plan om ditt program finns med.</p>
        <ol class="req-list">
          <li><strong>300 hp totalt</strong> med godkända kurser.</li>
          <li><strong>Examensarbete 30 hp</strong> på A2E-nivå inom teknik.</li>
          <li><strong>Minst 90 hp på avancerad nivå</strong>, varav minst 10 hp på A1F-nivå (examensarbetet inte inräknat).</li>
          <li><strong>Minst 150 hp inom huvudområdet teknik</strong>, varav minst 60 hp på avancerad nivå.</li>
        </ol>`;
}

export function guideHTML(prog) {
  const who = prog.id === "none" ? "studenter" : prog.people;
  const Who = who[0].toUpperCase() + who.slice(1);
  const es = prog.id === "ES";
  return `
    <div class="guide">
      <header class="guide-hero card">
        <img src="${prog.logo}" alt="" width="120">
        <div>
          <h1>Så funkar ${prog.short ? prog.short + " " : ""}Masterplanering</h1>
          <p>Här planerar du dina fem år${prog.id === "none" ? "" : ` på ${prog.full}`}, ser direkt om planen räcker till examen
          och ser vilka kurser andra ${who} läser.</p>
          <nav class="guide-toc">
            <a href="#g-start">Börja här</a>
            <a href="#g-ord">Ord som är bra att kunna</a>
            <a href="#g-krav">Vad krävs för examen?</a>
            <a href="#g-flikar">Flikarna</a>
            <a href="#g-integritet">Vad syns för andra?</a>
            <a href="#g-detaljer">Detaljer och vanliga frågor</a>
            <a href="#g-konto">Ditt konto</a>
          </nav>
        </div>
      </header>

      <section class="card" id="g-start">
        <h2>Börja här</h2>
        <ol class="steps">
          <li><strong>Kolla ditt namn och startår</strong> högst upp under Min plan. De obligatoriska kurserna för din årskull är redan ifyllda åt dig.</li>
          <li><strong>Klicka på en tom ruta i år 4–5</strong> och välj en kurs. Överst ser du kurserna som rekommenderas för året, och flikarna visar fler. Sök om du letar efter en viss kurs.</li>
          <li><strong>Ett rött eller gult märke</strong> på en kurs betyder att du inte är behörig enligt planen (<span class="lamp-demo missing"></span> Ej behörig enligt plan), eller blir det när planerade kurser är klara (<span class="lamp-demo pending"></span> Snart behörig). Klicka på kursen för att se vad som saknas.</li>
          <li><strong>Titta på examenskraven</strong> bredvid planen och fyll på tills alla är gröna.</li>
        </ol>
        <p class="muted small">Klicka på en kurs för att sätta status: <span class="chip planned">Planerad</span> <span class="chip ongoing">Läser nu</span> <span class="chip done">Klar</span>. När en kurs är klar kan du ge den stjärnor och en kort kommentar.</p>
      </section>

      <section class="card" id="g-ord">
        <details>
          <summary><h2 style="display:inline">Ord som är bra att kunna</h2></summary>
          <dl class="glossary">
            <dt>Nivå</dt><dd>G1N, G1F, G2F och G2E är grundnivå. <strong>A1N, A1F och A2E är avancerad nivå</strong>: A1N är första kursen på avancerad nivå, A1F bygger på tidigare kurser på avancerad nivå, och A2E är examensarbetet.</dd>
            <dt>Huvudområde</dt><dd>Ämnet kursen räknas till, till exempel teknik, matematik eller fysik. Examenskraven räknar hp inom teknik. En kurs kan ha flera huvudområden.</dd>
            ${es ? `<dt>Teknik och system</dt><dd>Tio hp-kurser i år 4 om ett energislag, till exempel Vindkraft, Kärnkraft och Solenergi. Du behöver minst tre.</dd>` : ""}
            ${prog.id === "I" ? `<dt>Profilering</dt><dd>De två inriktningarna i år 4–5: Affärsutveckling och innovation, och Industriell analys och digitalisering.</dd>` : ""}
            <dt>Valfria kurser</dt><dd>Kurser utanför studieplanen. Högst ${es ? 30 : prog.id === "I" ? 15 : "ett visst antal"} hp av dem räknas till examen. Du får läsa fler, men de räknas inte.</dd>
            <dt>Behörighet</dt><dd>Kurserna du måste ha läst innan en kurs. Sidan kontrollerar hp och kurser i din plan, men inte gymnasiekurser eller Engelska 6.</dd>
          </dl>
        </details>
      </section>

      <section class="card" id="g-krav">
        <h2>Vad krävs för civilingenjörsexamen?</h2>
        ${prog.id === "I" ? kravI(prog) : prog.id === "ES" ? kravES(prog) : kravNone()}
      </section>

      <section class="card" id="g-flikar">
        <h2>Flikarna</h2>
        <div class="tab-cards">
          <div><h3>Min plan</h3><p>Dina fem år, ett år i taget, och examenskraven. Välj <em>Bara klara kurser</em> för att se hur långt du har kommit.</p></div>
          <div><h3>Mina kurser</h3><p>Alla kurser i planen i en lista som du kan filtrera på nivå och huvudområde. Kryssa i <em>Visa betyg och snitt</em> om du vill fylla i betyg för klara kurser; snittet räknas då ut viktat med hp. G och VG räknas inte in.</p></div>
          <div><h3>${Who}</h3><p>Sök efter en person eller kurs. Under sökrutan ser du vilka andra ${who} som läser samma kurser som du, samtidigt. Klicka på en person för att se hela hens plan.</p></div>
          <div><h3>Kurspoolen</h3><p>Alla kurser med behörighet, betygsfördelning, stjärnor och när de ges, sorterade i mappar. Lägg till en kurs i planen direkt härifrån. Är något fel kan du föreslå en ändring, som en administratör godkänner.</p></div>
        </div>
      </section>

      <section class="card" id="g-integritet">
        <h2>Vad syns för andra?</h2>
        <ul class="tips">
          <li><strong>Syns för andra inloggade studenter:</strong> ditt namn, startår, program och kurserna i din plan, med status. Kurserna du läser just nu syns alltid. Bocka i <em>Dölj min plan och avklarade kurser</em> om du inte vill visa resten.</li>
          <li><strong>Stjärnor och kommentarer</strong> om kurser syns för alla, men utan ditt namn.</li>
          <li><strong>Syns aldrig för andra:</strong> dina betyg och din e-postadress.</li>
        </ul>
      </section>

      <section class="card" id="g-detaljer">
        <h2>Detaljer och vanliga frågor</h2>
        <details><summary>Hur fungerar rutnätet?</summary>
          <ul class="tips">
            <li>Varje år har fyra läsperioder: HT är period 1–2 och VT är period 3–4. En kurs som går period 1–2 hamnar alltid i period 1–2, även om du klickar i period 2.</li>
            <li>Tre rader motsvarar normal studietakt (15 hp per period). Kurser i högre studietakt blir höga, och examensarbetet tar alla tre rader.</li>
            <li>Papperskorgen till höger tar bort en rad. Knapparna under rutnätet fyller i årets obligatoriska kurser, markerar året som klart eller tömmer året.</li>
          </ul></details>
        <details><summary>Jag läser mer än heltid (utökad studietakt)</summary>
          <p>Klicka på <em>Lägg till rad</em> under rutnätet. Under <em>Hp per huvudområde</em>, längst ner i examenskraven, ser du hur många hp du har i varje ämne.</p></details>
        <details><summary>Hur lägger jag till sommarkurser?</summary>
          <p>Klicka på plustecknet mellan två år för att lägga till en sommar. Sommaren har en enda period och visas som en lista. Sommarkurser kan bara läggas på en sommar.</p></details>
        <details><summary>Varför finns samma kurs flera gånger?</summary>
          <p>Vissa kurser har bytts ut mot nya med en annan kod. De äldre har märket <em>Kursen ges ej. Utbytt av …</em>, och de räknas lika i examen om du redan har läst dem. ${es ? "Självständigt arbete och examensarbete finns vid både UU och SLU. Läs en av dem. Väljer du den andra varianten byts den du har ut." : ""}</p></details>
        <details><summary>Behörighetskontrollen säger fel</summary>
          <p>Sidan räknar bara hp och vilka kurser du har i planen före kursen. Har du tillgodoräknat något kan du klicka på kursen och bocka i <em>Jag är behörig ändå</em>. Är kraven för kursen fel kan du föreslå en ändring i Kurspoolen.</p></details>
        <details><summary>Jag har tillgodoräknat en kurs. Hur gör jag?</summary>
          <p>Ta bort den obligatoriska kursen ur planen och lägg in kursen du läste. Finns den inte i Kurspoolen kan du lägga till den där, eller lägga till en privat kurs längst ner i kursväljaren.</p></details>
        ${prog.id === "I" ? `<details><summary>Hur väljer jag profileringskurser?</summary>
          <p>Profileringskurserna har en etikett med profileringens namn. Du behöver minst 20 hp i den ena profileringen och minst 10 hp i den andra, och sedan 10 hp till som passar profilerna.</p>
          <p>Har programansvarig godkänt att en kurs utanför studieplanen räknas till en profilering kan du klicka på kursen i din plan och välja profileringen under <em>Räkna kursen till en profilering</em>.</p></details>` : ""}
        <details><summary>Kan jag se vad mina vänner på andra program läser?</summary>
          <p>Ja. Sök på personens namn under fliken ${Who}, klicka på hen och välj <em>Lägg till som vän</em>. Bara du ser din vänlista.</p></details>
        <details><summary>Kan jag lägga en kurs i en period där den inte ges?</summary>
          <p>Sök efter kursen i kursväljaren, klicka på den och välj <em>Lägg till ändå</em>. Den får då ett varningstecken i planen.</p></details>
        ${es ? `<details><summary>Vad är kurspaketet i teknikbaserat entreprenörskap?</summary>
          <p>Ett 30 hp-paket hösten i årskurs 5 som söks i konkurrens. Det räknas till de 30 hp som får väljas fritt och kan inte kombineras med Stora sociotekniska system, Ingenjörsetik eller Miljörätt.</p></details>` : ""}
        <details><summary>Hur gör jag med utbytesstudier?</summary>
          <p>Kurser från utbytet räknas bara om de har <strong>tillgodoräknats</strong>. Prata med studievägledningen innan du åker. I Kurspoolen finns mappen <em>Utbytesstudier</em> med kurser som andra har läst utomlands.</p></details>
        <details><summary>Stämmer kontrollen alltid?</summary>
          <p>Sidan följer studieplanerna och utbildningsplanerna från HT 2026, men det är ett hjälpmedel. Det är Examensenheten som avgör om du får ut din examen. Fråga studievägledningen om du är osäker.</p></details>
      </section>

      <section class="card" id="g-konto">
        <h2>Ditt konto</h2>
        <ul class="tips">
          <li>Du loggar in med din skolmail (@${SCHOOL_DOMAIN}) och ett lösenord. Ditt namn tas från skolmailen och kan ändras under Min plan.</li>
          <li>Kommer du inte åt skolmailen kan du välja <em>Jag har inte tillgång till min skolmail</em> på inloggningssidan och begära ett konto med en annan adress.</li>
          <li>Bocka i <em>Kom ihåg mig</em> så slipper du logga in varje gång. Har du glömt lösenordet kan du återställa det via mejlen.</li>
          <li>Program och startår kan ändras under Min plan. Kurserna som redan ligger i planen flyttas inte.</li>
        </ul>
      </section>
    </div>`;
}
