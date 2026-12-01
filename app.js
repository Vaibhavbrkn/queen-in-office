"use strict";
/* ============================================================ basics */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Q = location.search;
const MUTE = /[?&]mute\b/.test(Q);
const FAST = /[?&]fast\b/.test(Q);
const SONG = "SVzfMk2NkG8";
const stage = $("#stage"), tv = $("#tv"), pic = $("#pic");
function el(tag, cls, html){
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
const SR = () => stage.getBoundingClientRect();
const later = (ms, f) => setTimeout(f, FAST ? Math.min(ms, 60) : ms);
const GOLDS = ["#e3c37a", "#f6dc9a", "#b8914a", "#fff1c9", "#f3d995"];
/* where she sits in the painting, as fractions of its width and height */
const HEAD = { x: .455, y: .235, top: .175 };

/* ============================================================ in-app browsers → the real browser */
const UA = navigator.userAgent, ANDROID = /Android/i.test(UA);
const IN_APP = /Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|Twitter/i.test(UA) && !/[?&]stay\b/.test(Q);
if (IN_APP){
  const here = location.host + location.pathname + Q, out = $("#eOut");
  out.href = ANDROID
    ? `intent://${here}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${here}${Q ? "&" : "?"}stay`)};end`
    : `x-safari-https://${here}`;
  out.textContent = ANDROID ? "Open in Chrome ›" : "Open in Safari ›";
  $("#eWhere").textContent = ANDROID ? "Chrome" : "Safari";
  $("#eIos").innerHTML = ANDROID
    ? "If nothing happens, tap <b>⋮</b> at the top right, then <b>Open in Chrome</b>."
    : "If nothing happens, tap <b>•••</b> at the top right, then <b>Open in external browser</b>.";
  $("#escape").hidden = false;
  $("#eStay").addEventListener("click", () => { $("#escape").hidden = true; quiet(); });
  setTimeout(() => out.click(), 250);
}

/* ============================================================ taps */
/* right after something opens or closes, ignore taps for a moment, so the second half of a
   double tap can't land on whatever just appeared under the finger */
let quietT = 0, tapT = -1e9;
const quiet = (ms = 450) => { quietT = Math.max(quietT, performance.now() + ms); };
document.addEventListener("click", (e) => {
  const t = performance.now();
  if (t < quietT || (e.isTrusted && t - tapT < 600)){ e.stopImmediatePropagation(); e.preventDefault(); }
}, true);

/* taps are read from the touches, far more forgivingly than the phone's own click (a slipping
   finger or a slow press still counts), and the phone's click is cancelled so nothing fires twice */
const TAP = "button, [data-tap]";
const LAYER = ".layer, #stage";
const NEAR = [[0, -10], [0, 10], [-10, 0], [10, 0], [-9, -9], [9, -9], [-9, 9], [9, 9]];
const fingers = new Map();
function aim(x, y, n){
  if (n.closest(TAP)) return n;
  for (const [dx, dy] of NEAR){
    const m = document.elementFromPoint(x + dx, y + dy);
    if (m && m.closest(TAP)) return m;
  }
  return n;
}
document.addEventListener("touchstart", (e) => {
  if (e.touches.length === e.changedTouches.length) fingers.clear();
  for (const t of e.changedTouches){
    const n = t.target.closest ? t.target : t.target.parentElement;
    if (!n || n.closest("a[href]")) continue;
    const m = aim(t.clientX, t.clientY, n);
    fingers.set(t.identifier, { n: m, a: m.closest(TAP) || m, x: t.clientX, y: t.clientY, t0: performance.now(), far: false, long: false });
  }
}, { passive: true });
document.addEventListener("touchmove", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    if (f && Math.hypot(t.clientX - f.x, t.clientY - f.y) > 30) f.far = true;
  }
}, { passive: true });
document.addEventListener("touchend", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (!f || f.far || performance.now() - f.t0 > 2000) continue;
    if (e.cancelable) e.preventDefault();
    tap(f);
  }
}, { passive: false });
document.addEventListener("touchcancel", (e) => {
  for (const t of e.changedTouches){
    const f = fingers.get(t.identifier);
    fingers.delete(t.identifier);
    if (f && f.long && !f.far) tap(f);
  }
}, { passive: true });
document.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  fingers.forEach((f) => (f.long = true));
});
function tap(f){
  tapT = performance.now();
  const a = f.a, n = f.n.isConnected ? f.n : a;
  if (!a.isConnected) return;
  const r = a.getBoundingClientRect();
  const x = Math.min(Math.max(f.x, r.left + 1), r.right - 1), y = Math.min(Math.max(f.y, r.top + 1), r.bottom - 1);
  const top = document.elementFromPoint(x, y);
  if (!top || !(a.contains(top) || (top.contains(a) && top.closest(LAYER) === a.closest(LAYER)))) return;
  n.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window, detail: 1, clientX: x, clientY: y }));
}
function holdBack(b, ms = 800){
  if (!b) return b;
  b.classList.add("wait");
  setTimeout(() => b.classList.remove("wait"), FAST ? 60 : ms);
  return b;
}

/* ============================================================ the yellow "tap here" pill */
const coach = $("#coach"), cLbl = $("#coachLbl"), cHand = $("#coachHand");
let coachFor = null, coachSince = 0;
const onScreen = (b, s = SR(), top = 0) => {
  if (!b || !b.isConnected || b.classList.contains("wait")) return false;
  const r = b.getBoundingClientRect();
  return r.height > 0 && r.top > s.top + top && r.bottom < s.bottom - 8;
};
let opened = false, saveCueUntil = 0, saved = false;
/* what she should tap next: the seal, then the music if YouTube needs a tap, then, once, the save button */
function cueTarget(){
  if (!$("#escape").hidden) return null;
  if (!opened) return [$("#seal"), "Tap the seal", "below"];
  if (adNow) return tv.classList.contains("show") && onScreen(tv, SR(), 4) ? [tv, "Tap Skip on the video when it shows", "above"] : null;
  if (blocked) return [bSong, "Tap here to start the music", "below"];
  if (!saved && performance.now() < saveCueUntil) return [bSave, "Keep her as your wallpaper", "below"];
  return null;
}
function coachLoop(){
  requestAnimationFrame(coachLoop);
  const hit = cueTarget(), now = performance.now();
  if (!hit){ coachFor = null; coach.classList.remove("on"); return; }
  const [b, text, want] = hit;
  if (b !== coachFor){ coachFor = b; coachSince = now; }
  if (now - coachSince < (FAST ? 50 : 700) || !onScreen(b, SR(), -100)){ coach.classList.remove("on"); return; }
  if (cLbl.textContent !== text) cLbl.textContent = text;
  const s = SR(), r = b.getBoundingClientRect(), w = coach.offsetWidth, h = coach.offsetHeight;
  let place = want || "below";
  if (place === "below" && r.bottom - s.top + h + 6 > s.height - 8) place = "above";
  if (place === "above" && r.top - s.top - h - 6 < 8) place = "below";
  let y = place === "below" ? r.bottom - s.top + 4 : r.top - s.top - h - 4;
  y = clamp(y, 8, s.height - h - 8);
  const x = clamp(r.left + r.width / 2 - s.left - w / 2, 8, s.width - w - 8);
  coach.classList.toggle("above", place === "above");
  cHand.textContent = place === "above" ? "👇" : "👆";
  coach.style.transform = `translate(${x}px, ${y}px)`;
  coach.classList.add("on");
}
requestAnimationFrame(coachLoop);
function uncue(){ coachFor = null; coach.classList.remove("on"); }

let toastT = 0;
function toast(msg, ms = 2600){
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), ms);
}

/* ============================================================ Android: back asks once before leaving */
let guard = 0, leaveT = 0;
document.addEventListener("click", () => {
  if (guard >= 2) return;
  try { history.pushState({ g: guard + 1 }, ""); guard++; } catch (e) {}
}, true);
addEventListener("popstate", () => {
  guard = Math.max(0, guard - 1);
  if (tv.classList.contains("show")){ showTv(false); return; }
  if (performance.now() - leaveT < 2500) return history.go(-(guard + 1));
  leaveT = performance.now();
  toast("Press back again to leave", 2400);
});

/* ============================================================ little sounds, kept under the music */
let AC = null, sfxBus = null;
function ac(){
  if (MUTE) return null;
  if (!AC){
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    AC = new C();
    const comp = AC.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = .5; sfxBus.connect(comp);
  }
  if (AC.state === "suspended") AC.resume();
  return AC;
}
const now = () => AC.currentTime;
function tone(f, t, dur, { type = "sine", vol = .1, att = .005 } = {}){
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + .05);
}
const bell = (f, t, vol = .05) => [[1, 1, 1.4], [2.76, .3, .6], [5.4, .12, .3]].forEach(([m, a, d]) => tone(f * m, t, d, { vol: vol * a, att: .003 }));
let twinkleT = 0;
const sfx = {
  seal(){ if (!ac()) return; const t = now(); [784, 987.8, 1174.7, 1568].forEach((f, k) => bell(f, t + k * .09, .02)); },
  chime(){ if (!ac()) return; const t = now(); [1046.5, 1318.5, 1568].forEach((f, k) => bell(f, t + k * .1, .016)); },
  twinkle(){
    if (!ac() || performance.now() - twinkleT < 250) return;
    twinkleT = performance.now();
    const t = now(), base = pick([1568, 1760, 2093]);
    [1, 1.26, 1.5, 2].forEach((m, k) => bell(base * m, t + k * .07, .01));
  },
};

/* ============================================================ gold dust, and the little stars that catch the light around her */
const fx = (() => {
  const cv = $("#fx"), c = cv.getContext("2d");
  let W = 0, H = 0, last = 0, motes = 0, zone = null;
  const M = [], S = [], T = [];
  function size(){
    const r = SR(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const mote = (any) => ({ x: rnd(0, W), y: any ? rnd(0, H) : H + rnd(0, 30), r: rnd(.7, 1.8), vy: rnd(-20, -7), ph: rnd(0, 6.3), vx: rnd(-5, 5) });
  const star = (x, y, r = rnd(3, 7), ttl = rnd(.9, 1.8)) => T.push({ x, y, r, ttl, life: 0, rot: rnd(0, .8) });
  function burst(x, y, n = 28){
    for (let i = 0; i < n; i++){
      const a = rnd(0, 6.3), v = rnd(40, 210);
      S.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, ttl: rnd(.8, 1.6), r: rnd(1.1, 2.6), col: pick(GOLDS) });
    }
    for (let i = 0; i < 5; i++) star(x + rnd(-40, 40), y + rnd(-40, 40), rnd(4, 9), rnd(.6, 1.2));
  }
  function drawStar(s){
    const u = s.life / s.ttl, k = Math.sin(Math.PI * u), r = s.r * k;
    if (r < .2) return;
    c.save(); c.translate(s.x, s.y); c.rotate(s.rot);
    c.globalAlpha = .35 * k; c.fillStyle = "#ffe6a8";
    c.beginPath(); c.arc(0, 0, r * 1.6, 0, 6.3); c.fill();
    c.globalAlpha = .95 * k; c.fillStyle = "#fff8e6";
    c.beginPath();
    c.moveTo(0, -r * 2); c.quadraticCurveTo(0, 0, r * 2, 0); c.quadraticCurveTo(0, 0, 0, r * 2); c.quadraticCurveTo(0, 0, -r * 2, 0); c.quadraticCurveTo(0, 0, 0, -r * 2);
    c.fill(); c.restore();
  }
  function frame(t){
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!W) size();
    c.clearRect(0, 0, W, H);
    if (M.length < motes && Math.random() < dt * 5) M.push(mote(false));
    for (let i = M.length - 1; i >= 0; i--){
      const p = M[i];
      p.ph += dt * 2; p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.ph) * 6) * dt;
      if (p.y < -10){ if (M.length > motes) M.splice(i, 1); else Object.assign(p, mote(false)); continue; }
      const a = .45 + .4 * Math.sin(p.ph * 1.3);
      c.fillStyle = `rgba(240,205,130,${a * .22})`; c.beginPath(); c.arc(p.x, p.y, p.r * 3.2, 0, 6.3); c.fill();
      c.fillStyle = `rgba(255,226,160,${a * .85})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    }
    if (zone && Math.random() < dt * 1.8) star(zone.x + rnd(-1, 1) * zone.rx, zone.y + rnd(-1, 1) * zone.ry);
    for (let i = T.length - 1; i >= 0; i--){
      const s = T[i];
      s.life += dt; if (s.life > s.ttl){ T.splice(i, 1); continue; }
      drawStar(s);
    }
    for (let i = S.length - 1; i >= 0; i--){
      const p = S[i];
      p.life += dt; if (p.life > p.ttl){ S.splice(i, 1); continue; }
      p.vx *= 1 - dt * 1.2; p.vy = p.vy * (1 - dt * 1.2) + 26 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      c.globalAlpha = 1 - p.life / p.ttl; c.fillStyle = p.col; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.3); c.fill();
    }
    c.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
  return { size, burst, set: (n) => { motes = n; while (M.length < n * .5) M.push(mote(true)); }, zone: (z) => (zone = z) };
})();
const ptIn = (n) => { const r = n.getBoundingClientRect(), s = SR(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 }; };

/* ============================================================ layout: the painting fills the width, and sits
   as high as it can while keeping her head clear of the words above */
const art = $("#art"), halo = $("#halo"), wTop = $("#wTop"), wBot = $("#wBot");
function layout(){
  const s = SR(), W = s.width, H = s.height, ih = W * 1.5;
  const tBot = wTop.offsetTop + wTop.offsetHeight, bTop = wBot.offsetTop;
  const top = Math.round(Math.max((H - ih) * .55, tBot + 10 - HEAD.top * ih));
  Object.assign(art.style, { top: `${top}px`, height: `${ih}px` });
  Object.assign(halo.style, { left: `${W * HEAD.x}px`, top: `${top + ih * HEAD.y}px` });
  $("#shadeT").style.height = `${tBot + 46}px`;
  $("#shadeB").style.height = `${H - bTop + 70}px`;
  fx.size();
  fx.zone({ x: W * .47, y: top + ih * .48, rx: W * .4, ry: ih * .38 });
}
addEventListener("resize", layout);
layout();
if (document.fonts) document.fonts.ready.then(layout);

/* ============================================================ the reveal */
const bSave = $("#bSave"), bSong = $("#bSong");
function reveal(){
  const lines = [...$$("#wTop > *"), ...$$("#wBot > *")];
  const at = [900, 1500, 2700, 3700, 5400, 6500];
  stage.classList.add("open");
  later(3200, () => stage.classList.add("live"));
  lines.forEach((n, k) => later(at[k], () => {
    n.classList.add("in");
    if (k === 2 || k === 4) sfx.chime();
    if (k === 5){
      sfx.twinkle(); buzz(8);
      const p = ptIn($("b", n)); fx.burst(p.x, p.y, 24);
    }
  }));
  later(8200, () => { if (!saved) saveCueUntil = performance.now() + 9000; holdBack(bSave, 10); });
}

/* any tap on her, or anywhere that isn't a button, sprinkles a little gold */
stage.addEventListener("click", (e) => {
  if (!opened || e.target.closest(TAP) || !e.target.closest("#stage") || e.target.closest(".layer")) return;
  if (blocked && ytReady){ play(); return; }
  const s = SR();
  fx.burst(e.clientX - s.left, e.clientY - s.top, 22);
  sfx.twinkle(); buzz(6);
});

/* ============================================================ keep her: the same picture, drawn at phone-wallpaper size */
async function wallpaper(){
  const Wd = 1080, Ht = 2340, k = Wd / 390;
  if (document.fonts){
    await Promise.all(["700 29px Figtree", "800 36px Figtree", "92px 'Pinyon Script'", "italic 700 97px 'Playfair Display'", "italic 600 69px 'Playfair Display'",
      "italic 600 64px 'Cormorant Garamond'", "italic 500 58px 'Cormorant Garamond'"].map((f) => document.fonts.load(f).catch(() => null)));
  }
  if (!pic.complete || !pic.naturalWidth) await new Promise((r) => { pic.onload = r; pic.onerror = r; });
  const cv = el("canvas"), g = cv.getContext("2d");
  cv.width = Wd; cv.height = Ht;
  let bg = g.createLinearGradient(0, 0, 0, Ht);
  bg.addColorStop(0, "#121a31"); bg.addColorStop(.45, "#10162a"); bg.addColorStop(1, "#17120e");
  g.fillStyle = bg; g.fillRect(0, 0, Wd, Ht);

  const ih = Wd * 1.5, top = 390;
  const lay = el("canvas"), l = lay.getContext("2d");
  lay.width = Wd; lay.height = ih;
  l.drawImage(pic, 0, 0, Wd, ih);
  const m = l.createLinearGradient(0, 0, 0, ih);
  m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(.09, "#000"); m.addColorStop(.86, "#000"); m.addColorStop(1, "rgba(0,0,0,0)");
  l.globalCompositeOperation = "destination-in"; l.fillStyle = m; l.fillRect(0, 0, Wd, ih);
  g.drawImage(lay, 0, top);

  const hx = Wd * HEAD.x, hy = top + ih * HEAD.y, hr = Wd * .36;
  const hg = g.createRadialGradient(hx, hy, 0, hx, hy, hr);
  hg.addColorStop(0, "rgba(255,222,150,.42)"); hg.addColorStop(.45, "rgba(255,200,110,.18)"); hg.addColorStop(1, "rgba(255,200,110,0)");
  g.globalCompositeOperation = "screen"; g.fillStyle = hg; g.fillRect(hx - hr, hy - hr, hr * 2, hr * 2);
  g.globalCompositeOperation = "source-over";

  let sh = g.createLinearGradient(0, 0, 0, 700);
  sh.addColorStop(0, "rgba(14,19,37,.9)"); sh.addColorStop(.55, "rgba(14,19,37,.55)"); sh.addColorStop(1, "rgba(14,19,37,0)");
  g.fillStyle = sh; g.fillRect(0, 0, Wd, 700);
  sh = g.createLinearGradient(0, 1760, 0, Ht);
  sh.addColorStop(0, "rgba(16,13,12,0)"); sh.addColorStop(.4, "rgba(16,13,12,.7)"); sh.addColorStop(1, "rgba(14,11,10,.94)");
  g.fillStyle = sh; g.fillRect(0, 1760, Wd, Ht - 1760);

  g.textAlign = "center"; g.textBaseline = "alphabetic";
  g.shadowColor = "rgba(8,10,22,.9)"; g.shadowBlur = 36;
  const say = (text, font, fill, y, spacing = 0) => {
    g.font = font; g.fillStyle = fill;
    if ("letterSpacing" in g) g.letterSpacing = `${spacing}px`;
    g.fillText(text, Wd / 2 + spacing / 2, y);
    if ("letterSpacing" in g) g.letterSpacing = "0px";
  };
  say("TUESDAY · 1 DECEMBER 2026", `700 ${Math.round(10.5 * k)}px Figtree, sans-serif`, "rgba(227,195,122,.9)", 190, 9);
  say("Dearest gentle reader,", `${Math.round(33 * k)}px 'Pinyon Script', cursive`, "#e3c37a", 318);
  const gold = g.createLinearGradient(140, 0, 940, 0);
  gold.addColorStop(0, "#c9a253"); gold.addColorStop(.35, "#f3d995"); gold.addColorStop(.5, "#fff6dc"); gold.addColorStop(.65, "#f0cf86"); gold.addColorStop(1, "#b98f45");
  say("The Queen is in", `italic 700 ${Math.round(35 * k)}px 'Playfair Display', serif`, gold, 430);
  say("office today,", `italic 700 ${Math.round(35 * k)}px 'Playfair Display', serif`, gold, 538);
  say("in full royal attire.", `italic 600 ${Math.round(23 * k)}px 'Cormorant Garamond', serif`, "#f6ecd9", 622);
  say("Do let that sink in.", `italic 600 ${Math.round(25 * k)}px 'Playfair Display', serif`, "#e3c37a", 2010);
  say("Ruling hearts, and the world,", `italic 500 ${Math.round(21 * k)}px 'Cormorant Garamond', serif`, "rgba(246,236,217,.88)", 2104);
  say("SINCE 8 · 8 · 2001", `800 ${Math.round(13 * k)}px Figtree, sans-serif`, "#e3c37a", 2186, 12);
  return new Promise((res) => cv.toBlob((b) => res(b), "image/jpeg", .92));
}
/* share a file where the phone allows it, otherwise download it */
async function saveFile(blob, name, type){
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.share){
    try { if (navigator.canShare({ files: [file] })){ await navigator.share({ files: [file] }); return "shared"; } } catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
  }
  const u = URL.createObjectURL(blob), a = el("a");
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30000);
  return "saved";
}
let saving = false;
bSave.addEventListener("click", async () => {
  if (saving) return;
  saving = true; saved = true; uncue();
  toast("Painting your wallpaper…", 1800);
  const p = ptIn(bSave); fx.burst(p.x, p.y, 18); sfx.chime();
  try {
    const blob = await wallpaper();
    if (!blob) throw 0;
    const r = await saveFile(blob, "The-Queen-is-in-office.jpg", "image/jpeg");
    if (r === "saved") toast("Saved to your downloads ✨", 2600);
  } catch (e){ toast("That didn’t work. Try again?", 2400); }
  saving = false;
});

/* ============================================================ the music: the official upload, through YouTube's own player */
let player = null, ytReady = false, want = false, ytErr = false, playing = false, everPlayed = false;
let blocked = false, adNow = false, blockT = 0;
window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player("yt", {
    width: 300, height: 200, videoId: SONG,
    playerVars: { playsinline: 1, rel: 0, controls: 1, modestbranding: 1 },
    events: {
      onReady: () => { ytReady = true; if (MUTE) player.mute(); if (want){ want = false; player.playVideo(); watchStart(); } },
      onStateChange: (e) => {
        const S = YT.PlayerState;
        if (e.data === S.PLAYING){
          playing = true; blocked = adNow = false; $("#ytOut").classList.remove("on"); showTv(false); adNote(false);
          if (!everPlayed){ everPlayed = true; toast("♪ Bridgerton Main Title · Kris Bowers", 3400); }
        }
        else if (e.data === S.PAUSED || e.data === S.CUED) playing = false;
        else if (e.data === S.ENDED){ player.seekTo(0, true); player.playVideo(); }
        bSong.classList.toggle("on", playing);
      },
      onError: (e) => {
        ytErr = true; blocked = adNow = false; clearInterval(blockT);
        playing = false; bSong.classList.remove("on");
        showTv(false); adNote(false);
        $("#ytOut").classList.add("on");
        toast(`YouTube couldn’t play the music here (error ${e.data}).`, 3200);
      },
    },
  });
};
(() => {
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  tag.onerror = () => { ytErr = true; };
  document.head.appendChild(tag);
})();

/* the video never shows on its own. When YouTube runs an ad first, a small note says so and the music
   follows by itself; the player comes forward only if she taps "Show the ad" to skip it. During an ad
   the player reports "unstarted" while its clock runs. If the phone won't start the music from our
   button, the next tap anywhere tries again. */
function showTv(on){
  if (tv.classList.contains("show") === on) return;
  tv.classList.toggle("show", on);
  if (on) quiet(600);
}
function adNote(on){
  const n = $("#adNote");
  if (n.classList.contains("on") === on) return;
  n.classList.toggle("on", on);
  if (on) holdBack($("#bAd"), 800);
}
$("#bAd").addEventListener("click", () => { showTv(true); adNote(false); });
function watchStart(){
  clearInterval(blockT);
  const t0 = performance.now();
  let last = -1;
  blockT = setInterval(() => {
    const age = performance.now() - t0;
    if (ytErr || age > 120000){ clearInterval(blockT); return; }
    if (!ytReady){ if (age > 3500){ $("#ytOut").classList.add("on"); clearInterval(blockT); } return; }
    const S = YT.PlayerState, st = player.getPlayerState(), ct = player.getCurrentTime() || 0;
    if (st === S.PLAYING){ adNow = blocked = false; showTv(false); adNote(false); clearInterval(blockT); return; }
    if (st === S.UNSTARTED && last >= 0 && ct > last + .05){ if (!adNow) adNote(!tv.classList.contains("show")); adNow = true; blocked = false; }
    else if (!adNow && age > 3500 && st !== S.BUFFERING){ blocked = true; if (age > 9000) $("#ytOut").classList.add("on"); }
    last = ct;
  }, 400);
}
function play(){
  if (ytErr){ $("#ytOut").classList.add("on"); toast("YouTube won’t play it here. Use the button at the top.", 2800); return; }
  if (!ytReady){ want = true; watchStart(); return; }
  if (!MUTE){ player.unMute(); player.setVolume(100); }
  player.playVideo();
  watchStart();
}
function pause(){ clearInterval(blockT); blocked = adNow = false; showTv(false); adNote(false); if (ytReady) player.pauseVideo(); }
bSong.addEventListener("click", () => {
  if (playing){ pause(); toast("Music paused", 1400); }
  else { play(); if (!ytErr) toast("♪ Music on", 1400); }
  bSong.classList.toggle("on", !playing && !ytErr);
});

/* ============================================================ start: break the seal */
(function start(){
  const seal = $("#seal");
  fx.set(10);
  seal.addEventListener("click", () => {
    opened = true; uncue();
    ac(); play(); buzz(15); sfx.seal();
    const p = ptIn(seal); fx.burst(p.x, p.y, 36);
    $("#start").classList.add("gone");
    quiet(900);
    setTimeout(() => $("#start").remove(), 1500);
    fx.set(26);
    reveal();
  }, { once: true });
})();
