"use strict";
const $ = (id) => document.getElementById(id);
const home = $("home"), kaart = $("kaart"), plaatje = $("plaatje"), woord = $("woord"), geluid = $("geluid");

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
// Kleine kinderen houden hun vinger vaak even op het scherm. Na ±0,5 s maakt de browser er "lang indrukken" van
// en komt er geen click meer. Daarom reageren we zelf op de vinger: knoppen bij het loslaten (hoe lang ook
// ingedrukt, mits er niet gescrold is), de kaart al bij het neerzetten. De click die daarna nog komt negeren we;
// die is er alleen nog voor het toetsenbord.
let pointerTik = 0;
const vingerTik = () => { pointerTik = Date.now(); };
const isGhost = () => Date.now() - pointerTik < 700;
// Een tik om een draaiende lijst te stoppen is geen keuze (de browser geeft dan ook geen click).
let laatsteScroll = 0;
document.addEventListener("scroll", () => { laatsteScroll = Date.now(); }, { capture: true, passive: true });
function opTik(el, fn) {
  let begin = null;
  el.addEventListener("pointerdown", (e) => { begin = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now() } : null; });
  el.addEventListener("pointercancel", () => { begin = null; }); // de browser neemt het over, bv. om te scrollen
  el.addEventListener("pointerup", (e) => {
    if (!begin || e.pointerId !== begin.id) return;
    const ver = Math.hypot(e.clientX - begin.x, e.clientY - begin.y) > 20;
    const gescrold = laatsteScroll > begin.t - 150;
    begin = null;
    if (ver || gescrold) return;
    vingerTik();
    fn(e);
    vingerTik(); // fn kan blokkeren (alert); de click die daarna komt hoort nog bij deze tik
  });
  el.addEventListener("click", (e) => { if (!isGhost()) fn(e); });
}
let geluidAan = store.get("geluid") !== "uit";
const toonGeluid = () => { geluid.textContent = geluidAan ? "🔊" : "🔇"; geluid.setAttribute("aria-pressed", String(geluidAan)); };
toonGeluid();
opTik(geluid, () => { geluidAan = !geluidAan; store.set("geluid", geluidAan ? "aan" : "uit"); toonGeluid(); });

// Voorlezen met de Nederlandse stem van het toestel, als die er is.
// Geen Nederlandse stem (terwijl de lijst wel geladen is)? Dan zwijgen: een Engelse stem leert verkeerde klanken.
let stem = null, geenNl = false;
function kiesStem() {
  const stemmen = window.speechSynthesis?.getVoices() ?? [];
  stem = stemmen.find((v) => v.lang?.replace("_", "-") === "nl-NL") ?? stemmen.find((v) => v.lang?.startsWith("nl")) ?? null;
  geenNl = stemmen.length > 0 && !stem;
}
if (window.speechSynthesis) { kiesStem(); speechSynthesis.onvoiceschanged = kiesStem; }
// spraakKapot: er is wel speechSynthesis, maar er komt niets uit (geen stemmen, fout). Dan gaat één tik verder,
// anders kost elk woord een dode tik. Pas na twee keer niets, en de eerste keer met ruim de tijd: een koude
// stem (Google TTS, iOS-verbeterde stem) doet er soms langer dan 1,5 s over. Bij een nieuwe categorie weer proberen.
let spraakKapot = false, warm = false, missers = 0, wacht = 0;
const kanPraten = () => geluidAan && !!window.speechSynthesis && !geenNl && !spraakKapot;
const stil = () => {
  clearTimeout(wacht); // zelf afgebroken is geen mislukte spraak
  if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) speechSynthesis.cancel();
};
function zeg(tekst) {
  if (!kanPraten()) return;
  stil(); // alleen als er iets loopt: speak() direct na een onnodige cancel() verliest op iOS/Android soms het woord
  if (speechSynthesis.paused) speechSynthesis.resume(); // iOS blijft na de achtergrond soms op pauze hangen
  const u = new SpeechSynthesisUtterance(tekst);
  u.lang = "nl-NL"; u.rate = 0.8; u.pitch = 1.1;
  if (stem) u.voice = stem;
  const mis = () => { if (++missers >= 2) spraakKapot = true; };
  wacht = setTimeout(mis, warm ? 1500 : 3000);
  u.onstart = () => { clearTimeout(wacht); warm = true; missers = 0; };
  u.onend = () => clearTimeout(wacht);
  u.onerror = (e) => { clearTimeout(wacht); if (e.error !== "interrupted" && e.error !== "canceled") mis(); };
  speechSynthesis.speak(u);
}

const schud = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Plaatjes vooraf laden en decoderen, zodat plaatje en woord samen verschijnen in plaats van het nieuwe woord
// onder het oude (of een leeg) plaatje.
const geladen = new Map();
function laad(img) {
  if (!geladen.has(img)) { const i = new Image(); i.src = "img/" + img + ".svg"; geladen.set(img, i.decode().catch(() => {})); }
  return geladen.get(img);
}
let huidig = null, rij = [], pos = 0, laatste = 0, terugBezig = false, gezegd = false, toonNr = 0;
async function toon() {
  const nr = ++toonNr, [w, img] = rij[pos];
  gezegd = false;
  await Promise.race([laad(img), new Promise((r) => setTimeout(r, 150))]); // traag toestel: niet te lang wachten
  if (nr !== toonNr) return;
  plaatje.src = "img/" + img + ".svg";
  woord.textContent = w;
  animeer("pop");
  laad(rij[(pos + 1) % rij.length][1]);
}
function animeer(naam) {
  for (const el of [plaatje, woord]) { el.classList.remove("pop", "zeg"); void el.offsetWidth; el.classList.add(naam); }
}
// Wild tikken van kleine handjes niet laten doorrazen.
function tikMag() {
  const nu = Date.now();
  if (nu - laatste < 200) return false;
  laatste = nu;
  return true;
}
// Eerst kijken: de eerste tik zegt het woord, de tweede gaat verder. Zonder geluid gaat één tik verder.
function tik() {
  if (!tikMag()) return;
  // Wiebel bij het voorlezen: ook als het toestel op stil staat, ziet het kind dat de tik aankwam.
  if (kanPraten() && !gezegd) { gezegd = true; animeer("zeg"); zeg(rij[pos][0]); }
  else volgende();
}
function volgende() {
  stil(); // niet het oude woord horen bij het nieuwe plaatje
  if (++pos >= rij.length) {
    pos = 0;
    if (huidig.opVolgorde) return toon();
    const vorige = rij[rij.length - 1];
    rij = schud(rij);
    if (rij.length > 1 && rij[0] === vorige) rij.push(rij.shift()); // niet twee keer hetzelfde achter elkaar
    pos = 0;
  }
  toon();
}
const opScherm = () => !home.classList.contains("on"); // op de kaart of in een spelletje
function start(cat) {
  if (opScherm()) return; // twee vingers op twee tegels: maar één keer pushState
  huidig = cat; rij = cat.opVolgorde ? cat.woorden : schud(cat.woorden); pos = 0; laatste = Date.now();
  spraakKapot = false; missers = 0;
  kaart.classList.remove("druk");
  home.classList.remove("on"); kaart.classList.add("on");
  bewaak(); // voor als er geen pointerdown/keydown was, bv. een schermlezer
  history.pushState({ kaart: true }, "");
  toon();
}
function naarHome() {
  terugBezig = false;
  window.speechSynthesis?.cancel();
  rondeNr++; // een wachtende volgende ronde vervalt
  kaart.classList.remove("on"); spel.classList.remove("on"); home.classList.add("on");
}

kaart.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || e.button !== 0 || e.target.closest("#terug")) return;
  kaart.classList.add("druk"); // de kaart deukt al bij het neerzetten in, zodat een lange druk niet voelt als "doet niks"
  vingerTik();
  tik();
});
// Lang ingedrukt (bv. Android met een langere "aanraken en vasthouden"-vertraging): de click komt pas bij het
// loslaten, ruim na het neerzetten. Ook die hoort nog bij deze tik.
const los = () => { vingerTik(); kaart.classList.remove("druk"); };
kaart.addEventListener("pointerup", los);
kaart.addEventListener("pointercancel", los);
kaart.addEventListener("click", (e) => { if (!isGhost() && !e.target.closest("#terug")) tik(); });
function terug() {
  if (!opScherm() || terugBezig) return; // history.back() is async: dubbeltik zou de app verlaten
  terugBezig = true;
  history.back();
}
opTik($("terug"), terug);
opTik($("spelTerug"), terug);
// Ook de terugknop van Android brengt je naar de categorieën. Na een herlaadbeurt op de kaart staat de
// oude state er nog; die wissen we, anders doet de volgende terug-druk zichtbaar niets.
if (history.state?.kaart) history.replaceState(null, "");
window.addEventListener("popstate", (e) => { if (!e.state?.kaart) naarHome(); });
// In de geïnstalleerde app sluit terug (knop of veeg vanaf de rand) op het beginscherm de app. Daarom ligt daar
// een extra "bewaker"-stap in de geschiedenis: terug haalt die weg en je blijft in de app. Bij de volgende tik
// komt hij terug; pas twee keer terug zonder tik ertussen sluit de app. Chrome slaat bij terug stappen over die
// zonder gebruikersactie zijn gezet. Bij touch telt pas het loslaten als actie, maar die maakt de stap van het
// neerzetten alsnog geldig. Wordt de tik een veeg (scrollen), dan niet, en sluit één keer terug de app toch.
const alsApp = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || navigator.standalone === true;
const bewaak = () => { if (alsApp && history.state === null) history.pushState({ bewaker: true }, ""); };
document.addEventListener("pointerdown", bewaak, true);
document.addEventListener("keydown", bewaak, true);
document.addEventListener("keydown", (e) => {
  if (spel.classList.contains("on") && (e.key === "Escape" || e.key === "Backspace")) { e.preventDefault(); return terug(); }
  if (!kaart.classList.contains("on") || e.repeat) return; // ingedrukt houden raast niet door de woorden
  if (e.target === $("terug") && (e.key === " " || e.key === "Enter")) return; // laat de knop zelf naar huis gaan
  if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); terug(); }
  else if ([" ", "Enter"].includes(e.key)) { e.preventDefault(); tik(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); if (tikMag()) volgende(); }
});
document.addEventListener("touchstart", () => {}, { passive: true }); // laat :active werken op iOS
document.addEventListener("contextmenu", (e) => e.preventDefault());

// ---- letterspelletjes ----
// Spel 1 ("letter"): bij een plaatje uit drie letters de beginletter kiezen. Spel 2 ("plaatje"): bij een letter
// uit drie plaatjes het plaatje kiezen dat ermee begint. Fout schudt en grijst die keuze uit; pas bij goed gaat
// het (na het woord en "a van appel") verder. Kleine letters, zoals in groep 1-2.
const lof = $("lof");
const spel = $("spel"), vraag = $("vraag"), antwoord = $("antwoord"), keuzes = $("keuzes");
const beginLetter = (w) => w[0].toLowerCase();
const ALFABET = (() => {
  const gezien = new Set(), lijst = [];
  for (const c of self.CATEGORIES) if (!c.geenAlfabet) for (const [w, img] of c.woorden) {
    // dubbel (ster, ballon…), ij, één, en c: citroen/chocola/cadeau klinken als s, sj of k, dan klinkt een
    // afleider k of s óók goed
    if (gezien.has(w) || /^(ij|c)/i.test(w) || !/^[a-z]/i.test(w)) continue;
    gezien.add(w); lijst.push([w, img]);
  }
  return lijst;
})();
const LETTERS = [...new Set(ALFABET.map(([w]) => beginLetter(w)))].sort();
// Trekt geschud uit items, en na de laatste opnieuw geschud zonder dezelfde twee keer achter elkaar (als Rij).
function stapel(items) {
  let rij = schud(items), pos = 0;
  return () => {
    if (pos >= rij.length) {
      const vorige = rij[rij.length - 1];
      rij = schud(items); pos = 0;
      if (rij.length > 1 && rij[0] === vorige) rij.push(rij.shift());
    }
    return rij[pos++];
  };
}
const anders = (lijst, n, niet) => schud(lijst.filter((x) => !niet.includes(x))).slice(0, n);
const perLetter = new Map(LETTERS.map((l) => [l, stapel(ALFABET.filter(([w]) => beginLetter(w) === l))]));
let spelId = null, trek = null, ronde = null, rondeNr = 0, opgelost = false;

function startSpel(s) {
  if (opScherm()) return;
  spelId = s.id;
  // spel 1 trekt woorden, spel 2 letters: anders komen s en k (veel woorden) veel vaker dan de andere letters
  trek = stapel(spelId === "letter" ? ALFABET : LETTERS);
  spraakKapot = false; missers = 0; laatste = Date.now();
  home.classList.remove("on"); spel.classList.add("on");
  bewaak();
  history.pushState({ kaart: true }, "");
  nieuweRonde();
}
function nieuweRonde() {
  stil();
  rondeNr++; opgelost = false;
  if (spelId === "letter") {
    const [w, img] = trek(), l = beginLetter(w);
    ronde = { woord: w, img, letter: l, keuzes: schud([l, ...anders(LETTERS, 2, [l])]) };
    vraag.innerHTML = `<img src="img/${img}.svg" alt="">`;
    keuzes.innerHTML = ronde.keuzes.map((k) => `<button class="keuze" aria-label="letter ${k}">${k}</button>`).join("");
  } else {
    const l = trek(), [w, img] = perLetter.get(l)();
    // twee andere plaatjes, elk met een andere beginletter, dus precies één goed antwoord
    const fout = anders(LETTERS, 2, [l]).map((x) => perLetter.get(x)());
    ronde = { woord: w, img, letter: l, keuzes: schud([[w, img], ...fout]) };
    vraag.innerHTML = `<div class="letter">${l}</div>`;
    keuzes.innerHTML = ronde.keuzes.map(([kw, ki]) => `<button class="keuze" aria-label="${kw}"><img src="img/${ki}.svg" alt=""></button>`).join("");
  }
  antwoord.textContent = "";
  lof.classList.remove("aan");
  [...keuzes.children].forEach((b, i) => opTik(b, () => kies(i, b)));
  for (const el of [vraag, keuzes]) { el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
  zegVraag();
  if (spelId === "plaatje") ronde.keuzes.forEach(([, ki]) => laad(ki));
}
// Spel 1 zegt het woord bij het plaatje, spel 2 de letter. Een tik op de vraag zegt het nog eens.
const zegVraag = () => zeg(spelId === "letter" ? ronde.woord : "de " + ronde.letter);
opTik(vraag, () => { if (!opgelost && tikMag()) { animeerEen(vraag.firstElementChild, "zeg"); zegVraag(); } });
function animeerEen(el, naam) { if (!el) return; el.classList.remove("pop", "zeg"); void el.offsetWidth; el.classList.add(naam); }
function kies(i, b) {
  if (opgelost || b.classList.contains("fout") || !tikMag()) return;
  const k = ronde.keuzes[i];
  const goed = spelId === "letter" ? k === ronde.letter : k[0] === ronde.woord;
  if (!goed) {
    b.classList.add("fout");
    if (spelId === "plaatje") zeg(k[0]); // het woord van het verkeerde plaatje horen helpt: "banaan" begint niet met a
    return;
  }
  opgelost = true;
  b.classList.add("goed");
  antwoord.innerHTML = `<b>${ronde.woord[0]}</b>${ronde.woord.slice(1)}`;
  animeerEen(antwoord, "pop");
  lof.classList.add("aan");
  zeg(`${ronde.letter} van ${ronde.woord}. Heel goed gedaan!`);
  const nr = rondeNr;
  const verder = () => { if (nr === rondeNr && spel.classList.contains("on")) nieuweRonde(); };
  // tabblad weg of telefoon op slot: de volgende ronde (en zijn stem) pas als je terugkomt
  setTimeout(() => document.hidden ? document.addEventListener("visibilitychange", verder, { once: true }) : verder(),
    kanPraten() ? 3200 : 1800);
}

const cats = $("cats");
function tegel(item, fn) {
  const b = document.createElement("button");
  b.className = "cat";
  b.style.background = item.kleur;
  b.innerHTML = `<img src="img/${item.img}.svg" alt=""><span>${item.naam}</span>`;
  opTik(b, fn);
  cats.append(b);
}
for (const cat of self.CATEGORIES) tegel(cat, () => start(cat));
for (const s of self.SPELLETJES) tegel(s, () => startSpel(s));

// Installeren als app: Chrome/Edge geven een eigen prompt (beforeinstallprompt), iOS niet, daar leggen we het uit.
const installeer = $("installeer");
const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let installPrompt = null;
if (!alsApp && iOS) installeer.hidden = false;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; installeer.hidden = false; });
window.addEventListener("appinstalled", () => { installeer.hidden = true; installPrompt = null; });
// In-app browsers (WhatsApp, Instagram, Facebook, Gmail…) kunnen niet op het beginscherm zetten: eerst naar Safari.
const inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|GSA\/|Snapchat|LinkedInApp/.test(navigator.userAgent);
opTik(installeer, async () => {
  if (installPrompt) {
    // prompt() mag maar één keer per event, en Chrome vuurt pas bij een volgende paginalading een nieuwe
    const p = installPrompt;
    installPrompt = null;
    installeer.hidden = true;
    // prompt() faalt als de gebruikersactie te lang geleden is (muis lang ingedrukt): dan de knop terug
    p.prompt().catch(() => { installPrompt = p; installeer.hidden = false; });
    await p.userChoice.catch(() => {});
  } else if (iOS) {
    alert(inApp
      ? "Open deze pagina eerst in Safari. Tik daar op Delen (vierkantje met pijltje) en kies \"Zet op beginscherm\"."
      : "Zet Woordjes op je beginscherm: tik op Delen (vierkantje met pijltje, soms onder •••) en kies \"Zet op beginscherm\".");
  }
});

if ("serviceWorker" in navigator) {
  // Een nieuwe versie neemt de pagina over (skipWaiting + claim): laad dan opnieuw, anders blijft de
  // geopende app de oude woorden tonen tot de volgende start. Niet bij de allereerste installatie.
  const had = !!navigator.serviceWorker.controller;
  let herladen = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (had && !herladen) { herladen = true; location.reload(); }
  });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    // een geïnstalleerde app die op de achtergrond wacht, navigeert niet: zoek dan zelf naar updates
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
