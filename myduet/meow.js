// Meow: a cat robot who stacks Eric's channels. Drag the blocks, pet him, or tap a block to hear about it.
// startMeow([{id, name, short, c, on, line}]) is called by the page with its own channel list.
function startMeow(CH) {
  "use strict";
  const root = document.getElementById("meow"), cv = root.querySelector("canvas"), g = cv.getContext("2d");
  const say$ = root.querySelector(".say"), go$ = root.querySelector(".go"), btn = k => root.querySelector(`[data-m=${k}]`);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const W = 720, H = 500, G = 452, S = 62, h = S / 2, TX = 492;
  const INK = "#14161a", CREAM = "#eceae4", SHADE = "#c4c0b4", LIME = "#c6f24e", FONT = '600 13px "Geist",system-ui,sans-serif';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

  const blocks = CH.map((c, i) => ({ ...c, x: [70, 150, 232, 108, 190][i % 5], y: G - h - (i > 2 ? S : 0), vx: 0, vy: 0, a: 0, va: 0, held: false, drag: false, rest: true }));
  const M = { x: 330, vx: 0, lift: 0, roll: 0, tilt: 0, blink: 2, mood: "ok", moodT: 0, look: { x: 0, y: 0 }, purr: 0, wag: 0, squash: 0,
    L: { x: 260, y: 350, vx: 0, vy: 0 }, R: { x: 400, y: 350, vx: 0, vy: 0 } };
  let paused = reduce, seen = true, sound = false, ptr = null, t = 0, job = null, wait = 1.2, hearts = [], helped = false;

  // ---------- talking ----------
  function say(text, ch) {
    say$.textContent = text;
    go$.hidden = !ch;
    if (ch) { go$.href = `#${ch.id}`; go$.textContent = `Go to ${ch.name}`; go$.style.setProperty("--c", ch.c); go$.style.setProperty("--on", ch.on); }
  }
  const feel = (m, s) => { M.mood = m; M.moodT = s; };

  // ---------- sound (off until you turn it on) ----------
  let ac;
  function tone(kind) {
    if (!sound) return;
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    const n = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), v = ac.createGain();
    o.connect(f).connect(v).connect(ac.destination);
    if (kind === "meow") {
      const p = rnd(.9, 1.15);
      o.type = "sawtooth"; f.type = "bandpass"; f.Q.value = 3;
      o.frequency.setValueAtTime(430 * p, n); o.frequency.linearRampToValueAtTime(720 * p, n + .16); o.frequency.linearRampToValueAtTime(400 * p, n + .55);
      f.frequency.setValueAtTime(700, n); f.frequency.linearRampToValueAtTime(1900, n + .2); f.frequency.linearRampToValueAtTime(650, n + .55);
      v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(.3, n + .07); v.gain.linearRampToValueAtTime(0, n + .6); o.start(n); o.stop(n + .62);
    } else if (kind === "purr") {
      const l = ac.createOscillator(), d = ac.createGain();
      o.type = "sawtooth"; o.frequency.value = 52; f.type = "lowpass"; f.frequency.value = 240; l.frequency.value = 23; d.gain.value = .12; l.connect(d).connect(v.gain);
      v.gain.setValueAtTime(.12, n); v.gain.linearRampToValueAtTime(0, n + .9); o.start(n); l.start(n); o.stop(n + .9); l.stop(n + .9);
    } else {
      o.type = "sine"; f.type = "lowpass"; f.frequency.value = 900; o.frequency.setValueAtTime(210, n); o.frequency.exponentialRampToValueAtTime(80, n + .1);
      v.gain.setValueAtTime(.35, n); v.gain.exponentialRampToValueAtTime(.001, n + .14); o.start(n); o.stop(n + .15);
    }
  }

  // ---------- blocks ----------
  function physics(dt) {
    for (const b of blocks) {
      if (b.held || b.drag) continue;
      b.vy += 1900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.rest = false;
      if (b.x < h + 4) { b.x = h + 4; b.vx = Math.abs(b.vx) * .4; }
      if (b.x > W - h - 4) { b.x = W - h - 4; b.vx = -Math.abs(b.vx) * .4; }
    }
    for (let k = 0; k < 4; k++) {
      const order = [...blocks].sort((a, b) => b.y - a.y); // lowest first, so a stack settles from the ground up
      for (const b of order) if (!b.held && !b.drag && b.y > G - h) land(b, G - h);
      for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
        const low = order[i], up = order[j];
        if (low.held || up.held) continue;
        const dx = up.x - low.x, dy = low.y - up.y, ox = S - Math.abs(dx), oy = S - dy;
        if (ox <= 0 || oy <= 0) continue;
        const side = Math.sign(dx) || 1;
        if (!up.drag && oy <= ox + 2) {
          land(up, low.y - S);
          if (Math.abs(dx) > h * .92) { // hanging too far over the edge: slides off, or shoves the lower one aside if a wall is in the way
            const walled = side < 0 ? up.x < h + 12 : up.x > W - h - 12;
            if (walled && !low.drag) low.vx -= side * 45; else { up.vx += side * 60; up.va += side * .8; }
          }
        } else {
          const lowFix = low.drag, upFix = up.drag, push = lowFix || upFix ? ox : ox / 2;
          if (!upFix) { up.x += side * push; } if (!lowFix) { low.x -= side * push; }
          const va = low.vx, vb = up.vx, spin = (va - vb) * .012;
          if (!upFix) { up.vx = lowFix ? va : vb * .4 + va * .6; up.va += spin; } if (!lowFix) { low.vx = upFix ? vb : va * .4 + vb * .6; low.va += spin; }
        }
      }
    }
    for (const b of blocks) if (b.rest) {
      b.vx *= Math.exp(-7 * dt); if (Math.abs(b.vx) < 3) b.vx = 0;
      b.va = 0; const flat = Math.round(b.a / (2 * Math.PI)) * 2 * Math.PI; b.a += (flat - b.a) * Math.min(1, 14 * dt);
    }
  }
  function land(b, y) {
    b.y = y; b.rest = true;
    if (b.vy > 260) { b.vy *= -.22; if (b.vy < -70) tone("thunk"); } else if (b.vy > 0) b.vy = 0;
  }
  // The tower, bottom up: whatever stands on the ground at the stacking spot and everything squarely on it.
  function tower() {
    const free = blocks.filter(b => !b.held && !b.drag && b.rest), out = [];
    let on = free.filter(b => Math.abs(b.x - TX) < 46 && Math.abs(b.y - (G - h)) < 3).sort((a, b) => Math.abs(a.x - TX) - Math.abs(b.x - TX))[0];
    while (on) { out.push(on); const u = on; on = free.find(b => b !== u && Math.abs(b.x - u.x) < 15 && Math.abs(u.y - S - b.y) < 3); }
    return out;
  }
  // Blocks sitting crooked where the tower goes, highest first. They get straightened before anything else.
  const crooked = T => { const x = T[0]?.x ?? TX; return blocks.filter(b => !T.includes(b) && !b.held && !b.drag && Math.abs(b.x - x) < S - 1).sort((a, b) => a.y - b.y); };
  const clearSpot = () => [330, 250, 170, 90, 410, 610].find(x => blocks.every(b => b.held || Math.abs(b.x - x) > S + 4)) ?? 40;
  const covered = b => blocks.some(o => o !== b && !o.held && Math.abs(o.x - b.x) < S - 4 && Math.abs(b.y - S - o.y) < 6);
  const calm = () => blocks.every(b => b.held || b.drag || (b.rest && Math.abs(b.vx) < 5 && Math.abs(b.vy) < 5));
  function topple(dir) {
    const T = tower();
    T.forEach((b, i) => { b.vx = dir * (90 + i * 95 + rnd(0, 60)); b.vy = -rnd(60, 160) - i * 20; b.va = dir * rnd(2, 7); });
    return T.length;
  }

  // ---------- what Meow is doing ----------
  // A job is a list of steps; each runs every frame until it returns true.
  const standBy = x => (x < W / 2 ? x + 122 : x - 122);
  const both = (x, y) => { M.L.tx = x - h - 6; M.R.tx = x + h + 6; M.L.ty = M.R.ty = y + 4; };
  const near = (d = 7) => Math.abs(M.L.x - M.L.tx) + Math.abs(M.L.y - M.L.ty) + Math.abs(M.R.x - M.R.tx) + Math.abs(M.R.y - M.R.ty) < d * 2;
  const drive = x => { M.goal = clamp(x, 98, W - 98); return Math.abs(M.x - M.goal) < 5; };
  const rise = y => { M.up = clamp(G - 165 - y, 0, 112); };
  function stackJob(b) {
    let base, top;
    const ok = () => !b.drag;
    return { b, steps: [
      () => ok() && drive(standBy(b.x)),
      () => { rise(b.y - 20); both(b.x, b.y); if (!near()) return false; b.held = true; b.va = 0; return true; },
      () => { const T = tower(); base = T[0]?.x ?? TX; top = T.length ? T.at(-1).y - S : G - h; both(M.x + (b.x < M.x ? -70 : 70), Math.min(330, top - 40)); rise(top - 30); return near(16); },
      () => { const there = drive(base - 122), y = top - 34; if (M.x > base - 190) both(base, y); else both(M.x + 70, y); return there && near(6); },
      () => { const T = tower(); top = T.length ? T.at(-1).y - S : G - h; both(base, top); return near(4); },
      () => { b.held = false; b.x = base; b.y = top; b.vx = b.vy = b.a = b.va = 0; b.rest = true; tone("thunk"); M.squash = 1; const n = tower().length;
        if (n < CH.length) say(helped ? `Thanks for the help. That's ${n}.` : pick([`${b.name}, sorted.`, `${n} down, ${CH.length - n} to go.`, "Steady paws.", `${b.name} goes here.`])); helped = false; return true; }
    ] };
  }
  function asideJob(b) {
    let x;
    return { b, steps: [
      () => !b.drag && drive(standBy(b.x)),
      () => { rise(b.y - 20); both(b.x, b.y); if (!near()) return false; b.held = true; x = clearSpot(); say(pick(["Crooked. Can't have that.", "Let me straighten this out."])); return true; },
      () => { const there = drive(x + 122); both(there ? x : M.x - 70, there ? G - h : b.y - 20); rise(there ? 400 : b.y); return there && near(5); },
      () => { b.held = false; b.vx = b.vy = b.a = 0; tone("thunk"); return true; }
    ] };
  }
  function knockJob() {
    let s = 0;
    return { steps: [
      () => { s += 1 / 60; idle(); return s > 2.6; },
      () => { if (!M.told) { say("Perfect. Nobody touch it."); M.told = true; } feel("sly", .3); return drive(TX + 126); },
      () => { const T = tower(), m = T[Math.floor(T.length / 2)]; if (!m) return true; feel("sly", .3); rise(m.y); M.L.tx = m.x + h + 26; M.L.ty = m.y; s += 1 / 60; return s > 4.4 && Math.abs(M.L.x - M.L.tx) < 6; },
      () => { M.L.tx = TX - 60; if (M.L.x > TX + h + 4) return false; topple(-1); tone("meow"); say(pick(["Oops. I'm still a cat.", "It was looking at me.", "Gravity test: passed."])); feel("happy", 1.6); M.told = false; return true; },
      () => { s += 1 / 60; idle(); return s > 6.2; }
    ] };
  }
  function idle() { const y = G - 100 - M.lift; M.L.tx = M.x - 82; M.R.tx = M.x + 82; M.L.ty = y + Math.sin(t * 2) * 3; M.R.ty = y + Math.sin(t * 2 + 1) * 3; M.up = 0; }
  function drop() { if (job?.b?.held) job.b.held = false; job = null; }
  function think(dt) {
    M.goal = M.x; if (!job) idle();
    if (paused) return;
    if (job) {
      if (job.b?.drag) { drop(); wait = .9; return; }
      M.stuck = (M.stuck || 0) + dt;
      if (job.steps[0]()) { job.steps.shift(); M.stuck = 0; }
      if (M.stuck > 7) drop();
      if (job && !job.steps.length) { job = null; wait = .25; }
      return;
    }
    if ((wait -= dt) > 0 || M.purr > 0) return;
    if (!calm() && (M.fuss = (M.fuss || 0) + dt) < 4) return; // wait for things to settle, but not forever
    M.fuss = 0;
    const T = tower();
    if (T.length === CH.length) { say(pick(["All stacked. Look at that.", "Everything in its place."])); feel("happy", 2.4); job = knockJob(); return; }
    const bad = crooked(T);
    if (bad.length > 1) { job = asideJob(bad[0]); return; }
    if (bad.length) { job = stackJob(bad[0]); return; }
    const free = blocks.filter(b => !T.includes(b) && !b.drag && !covered(b)).sort((a, b) => Math.abs(a.x - M.x) - Math.abs(b.x - M.x));
    if (free[0]) job = stackJob(free[0]); else wait = .5;
  }

  function move(dt) {
    think(dt);
    const want = clamp((M.goal - M.x) * 5, -300, 300); M.vx += (want - M.vx) * Math.min(1, 9 * dt); M.x += M.vx * dt; M.roll += M.vx * dt / 26;
    M.lift += ((M.up || 0) - M.lift) * Math.min(1, 5 * dt); M.tilt += (clamp(M.vx / 1700, -.16, .16) - M.tilt) * Math.min(1, 8 * dt);
    for (const a of [M.L, M.R]) { a.vx += ((a.tx - a.x) * 190 - a.vx * 26) * dt; a.vy += ((a.ty - a.y) * 190 - a.vy * 26) * dt; a.x += a.vx * dt; a.y += a.vy * dt; }
    const b = job?.b;
    if (b?.held) { b.x = (M.L.x + M.R.x) / 2; b.y = (M.L.y + M.R.y) / 2 - 4; b.a *= .9; }
    M.squash *= Math.exp(-7 * dt); M.moodT -= dt; if (M.moodT <= 0) M.mood = "ok";
    M.blink -= dt; if (M.blink < -.13) M.blink = rnd(1.8, 4.5);
    M.purr = Math.max(0, M.purr - dt);
    const hy = headY(), at = b && b.held ? b : ptr && ptr.on ? ptr : b || { x: M.x, y: hy };
    const dx = at.x - M.x, dy = at.y - hy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 120);
    M.look.x += (dx / d * k * 11 - M.look.x) * Math.min(1, 9 * dt); M.look.y += (dy / d * k * 7 - M.look.y) * Math.min(1, 9 * dt);
    hearts = hearts.filter(q => (q.t += dt) < 1.3);
  }
  const headY = () => G - 226 - M.lift;

  // ---------- drawing ----------
  const rr = (x, y, w, hh, r) => { g.beginPath(); g.roundRect(x, y, w, hh, r); };
  function drawBlock(b) {
    g.save(); g.translate(b.x, b.y); g.rotate(b.a);
    rr(-h, -h, S, S, 11); g.fillStyle = b.c; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(255,255,255,.28)"; g.fillRect(-h, -h, S, 5); g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(-h, h - 7, S, 7); g.restore();
    g.fillStyle = b.on; g.font = b.short.length > 6 ? FONT.replace("13px", "12px") : FONT; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(b.short, 0, 0);
    if (b === hover) { rr(-h - 3, -h - 3, S + 6, S + 6, 14); g.strokeStyle = CREAM; g.lineWidth = 2; g.stroke(); }
    g.restore();
  }
  function arm(sx, sy, a, side) {
    const mx = (sx + a.x) / 2 + side * 26, my = Math.max(sy, a.y) + 34 - Math.min(30, Math.hypot(a.x - sx, a.y - sy) / 7);
    const path = () => { g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, a.x, a.y); };
    g.lineCap = "butt"; path(); g.strokeStyle = SHADE; g.lineWidth = 15; g.stroke();
    g.setLineDash([2.5, 6]); path(); g.strokeStyle = "#8f8b80"; g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(a.x, a.y, 16, 0, 7); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    g.fillStyle = "#ff9d92"; g.beginPath(); g.ellipse(a.x, a.y + 4, 6, 4.6, 0, 0, 7); g.fill();
    for (const k of [-1, 0, 1]) { g.beginPath(); g.arc(a.x + k * 6.5, a.y - 5 - (k ? 0 : 2), 2.5, 0, 7); g.fill(); }
  }
  function drawBody() {
    const sq = M.squash * 5, by = G - 128 - M.lift + sq, jig = M.purr > 0 ? Math.sin(t * 90) * 1.1 : 0, x = M.x + jig;
    // tail, with a lamp on the end
    g.save(); g.translate(x, by); g.rotate(M.tilt);
    const w = Math.sin(t * (M.mood === "happy" || M.purr ? 7 : 2.2)) * 16, dir = M.vx > 20 ? -1 : M.vx < -20 ? 1 : (M.td || 1); M.td = dir;
    g.beginPath(); g.moveTo(dir * 44, 34); g.bezierCurveTo(dir * 108, 40, dir * 70 + w, -26, dir * 104 + w, -58); g.strokeStyle = SHADE; g.lineWidth = 9; g.lineCap = "round"; g.stroke();
    g.fillStyle = LIME; g.shadowColor = LIME; g.shadowBlur = 16; g.beginPath(); g.arc(dir * 104 + w, -60, 8, 0, 7); g.fill(); g.shadowBlur = 0;
    g.restore();
    // springy leg and the ball he rolls on
    g.beginPath(); const y0 = G - 50, y1 = by + 44, n = 7;
    for (let i = 0; i <= n * 8; i++) { const k = i / (n * 8), px = x + Math.sin(k * n * 2 * Math.PI) * 13, py = y0 + (y1 - y0) * k; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.strokeStyle = "#8f8b80"; g.lineWidth = 4; g.stroke();
    g.save(); g.translate(M.x, G - 26); g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fillStyle = "#2b2f37"; g.fill(); g.strokeStyle = "#4a505c"; g.lineWidth = 2; g.stroke();
    g.clip(); g.rotate(M.roll); g.strokeStyle = LIME; g.lineWidth = 3; g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, 12, 26, 0); g.moveTo(-26, 0); g.quadraticCurveTo(0, -12, 26, 0); g.stroke(); g.restore();
    // body
    g.save(); g.translate(x, by); g.rotate(M.tilt);
    g.beginPath(); g.moveTo(-40, -46); g.bezierCurveTo(-70, -20, -72, 48, -34, 50); g.lineTo(34, 50); g.bezierCurveTo(72, 48, 70, -20, 40, -46); g.closePath(); g.fillStyle = CREAM; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(20,22,26,.1)"; g.beginPath(); g.ellipse(34, 8, 34, 70, 0, 0, 7); g.fill(); g.restore();
    const lamp = job?.b ? job.b.c : LIME; g.fillStyle = INK; g.beginPath(); g.arc(0, 8, 21, 0, 7); g.fill();
    g.strokeStyle = lamp; g.lineWidth = 3; g.lineCap = "round"; const pulse = .6 + .4 * Math.sin(t * 3); g.globalAlpha = .45 + .55 * pulse;
    g.beginPath(); g.moveTo(-11, 8); g.lineTo(-5, 8); g.lineTo(-1, 0); g.lineTo(4, 16); g.lineTo(7, 8); g.lineTo(11, 8); g.stroke(); g.globalAlpha = 1;
    // collar and bell
    g.strokeStyle = "#ff6b5e"; g.lineWidth = 8; g.beginPath(); g.moveTo(-37, -45); g.quadraticCurveTo(0, -36, 37, -45); g.stroke();
    g.fillStyle = "#ffc857"; g.beginPath(); g.arc(0, -33, 7.5, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-5, -32); g.lineTo(5, -32); g.stroke();
    // head
    g.translate(0, -98 + sq * .6); g.rotate(-M.tilt * .6 + (M.mood === "sly" ? .07 : 0) + (M.purr ? Math.sin(t * 5) * .05 : 0));
    for (const s of [-1, 1]) {
      g.save(); g.scale(s, 1); g.lineJoin = "round";
      g.beginPath(); g.moveTo(24, -42); g.lineTo(56, -82 + (M.mood === "wow" ? -6 : 0)); g.lineTo(64, -28); g.closePath(); g.fillStyle = g.strokeStyle = CREAM; g.lineWidth = 9; g.fill(); g.stroke();
      g.beginPath(); g.moveTo(38, -46); g.lineTo(53, -66); g.lineTo(57, -38); g.closePath(); g.fillStyle = "#ff9d92"; g.fill(); g.restore();
    }
    rr(-72, -48, 144, 96, 40); g.fillStyle = CREAM; g.fill();
    rr(-58, -36, 116, 70, 28); g.fillStyle = "#101318"; g.fill();
    g.save(); g.clip(); g.fillStyle = "rgba(255,255,255,.05)"; g.beginPath(); g.moveTo(-58, -36); g.lineTo(6, -36); g.lineTo(-40, 34); g.lineTo(-58, 34); g.fill(); g.restore();
    face();
    g.strokeStyle = SHADE; g.lineWidth = 2.6; for (const s of [-1, 1]) for (const k of [0, 1]) { g.beginPath(); g.moveTo(s * 66, 12 + k * 11); g.lineTo(s * 92, 7 + k * 17 + Math.sin(t * 3 + k) * 1.5); g.stroke(); }
    g.restore();
  }
  function face() {
    const { x, y } = M.look; g.strokeStyle = g.fillStyle = LIME; g.lineWidth = 5; g.lineCap = "round"; g.shadowColor = LIME; g.shadowBlur = 10;
    for (const s of [-1, 1]) {
      const ex = s * 25 + x, ey = -7 + y;
      if (M.purr > 0 || M.mood === "happy") { g.beginPath(); g.arc(ex, ey + 5, 10, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
      else if (M.blink < 0) { g.beginPath(); g.moveTo(ex - 9, ey); g.lineTo(ex + 9, ey); g.stroke(); }
      else if (M.mood === "sly") { g.beginPath(); g.ellipse(ex, ey + 2, 10, 5, 0, 0, Math.PI); g.fill(); g.beginPath(); g.moveTo(ex - 11, ey + 1); g.lineTo(ex + 11, ey + 1); g.stroke(); }
      else { const r = M.mood === "wow" ? 13 : 10.5; g.beginPath(); g.ellipse(ex, ey, r * .82, r * 1.15, 0, 0, 7); g.fill(); g.shadowBlur = 0; g.fillStyle = "#101318"; g.beginPath(); g.ellipse(ex + x * .2, ey + y * .2, M.mood === "wow" ? 5 : 2.6, r * .75, 0, 0, 7); g.fill(); g.fillStyle = LIME; g.shadowBlur = 10; }
    }
    g.lineWidth = 3; g.beginPath(); const mx = x * .8, my = 15 + y * .6;
    if (M.mood === "wow") g.ellipse(mx, my + 2, 4, 5, 0, 0, 7); else { g.moveTo(mx - 10, my); g.quadraticCurveTo(mx - 5, my + 7, mx, my); g.quadraticCurveTo(mx + 5, my + 7, mx + 10, my); }
    g.stroke(); g.shadowBlur = 0;
  }
  function draw() {
    g.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0); g.clearRect(0, 0, W, H);
    g.strokeStyle = "rgba(236,234,228,.2)"; g.lineWidth = 2; g.beginPath(); g.moveTo(8, G + 1); g.lineTo(W - 8, G + 1); g.stroke();
    rr(TX - 44, G + 7, 88, 5, 3); g.fillStyle = "rgba(198,242,78,.5)"; g.fill(); // where the tower goes
    for (const o of [{ x: M.x, w: 46 }, ...blocks.map(b => ({ x: b.x, w: 34, up: G - h - b.y }))]) { g.fillStyle = `rgba(0,0,0,${.32 * Math.max(0, 1 - (o.up || 0) / 220)})`; g.beginPath(); g.ellipse(o.x, G + 4, o.w, 5, 0, 0, 7); g.fill(); }
    drawBody();
    for (const b of blocks) if (!b.held && !b.drag) drawBlock(b);
    for (const b of blocks) if (b.held || b.drag) drawBlock(b);
    const sy = G - 154 - M.lift; arm(M.x - 52, sy, M.L, -1); arm(M.x + 52, sy, M.R, 1);
    for (const q of hearts) { g.globalAlpha = 1 - q.t / 1.3; g.fillStyle = "#ff9d92"; g.save(); g.translate(q.x + Math.sin(q.t * 5) * 6, q.y - q.t * 60); g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(-14, -4, -6, -13, 0, -5); g.bezierCurveTo(6, -13, 14, -4, 0, 6); g.fill(); g.restore(); g.globalAlpha = 1; }
  }

  // ---------- you ----------
  let hover = null, grab = null, stroke = 0;
  const at = e => { const r = cv.getBoundingClientRect(), k = W / r.width; return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, on: true }; };
  const blockAt = p => [...blocks].reverse().find(b => !b.held && Math.abs(b.x - p.x) < h + 5 && Math.abs(b.y - p.y) < h + 5) || blocks.find(b => b.held && Math.abs(b.x - p.x) < h && Math.abs(b.y - p.y) < h);
  const onHead = p => Math.abs(p.x - M.x) < 74 && Math.abs(p.y - headY()) < 66;
  const onBody = p => onHead(p) || (Math.abs(p.x - M.x) < 62 && p.y > headY() && p.y < G);
  function meow() { feel("happy", 1.2); M.squash = 1.3; tone("meow"); hearts.push({ x: M.x + 60, y: headY() - 40, t: 0 }); say(pick(["Meow.", "Meow! That means hello.", "Beep. I mean, meow.", "I'm Meow. I stack Eric's work so it doesn't pile up on him.", "Scratch behind the left ear, please."])); }
  cv.addEventListener("pointerdown", e => {
    const p = ptr = at(e), b = blockAt(p);
    if (e.button || (!b && !onBody(p))) return;
    grab = { b, x: p.x, y: p.y, moved: false, dx: b ? b.x - p.x : 0, dy: b ? b.y - p.y : 0 }; cv.setPointerCapture(e.pointerId);
  });
  // On a phone, touching a block or Meow plays with him; touching the empty floor still scrolls the page.
  cv.addEventListener("touchstart", e => { const p = at(e.touches[0]); if (blockAt(p) || onBody(p)) e.preventDefault(); }, { passive: false });
  cv.addEventListener("pointermove", e => {
    const p = at(e), o = ptr || p; ptr = p; hover = blockAt(p) || null;
    cv.style.cursor = grab?.b ? "grabbing" : hover ? "grab" : onBody(p) ? "pointer" : "";
    if (grab && Math.hypot(p.x - grab.x, p.y - grab.y) > 6) grab.moved = true;
    if (grab?.b && grab.moved) {
      const b = grab.b;
      if (!b.drag) { if (b.held) { drop(); say("Hey! I was carrying that."); feel("wow", 1.4); } b.drag = true; b.t = performance.now(); }
      const n = performance.now(), dt = Math.max(.008, (n - b.t) / 1000), nx = clamp(p.x + grab.dx, h, W - h), ny = clamp(p.y + grab.dy, h, G - h);
      b.vx = b.vx * .5 + (nx - b.x) / dt * .5; b.vy = b.vy * .5 + (ny - b.y) / dt * .5; b.x = nx; b.y = ny; b.t = n;
    } else if (onHead(p) && !hover) {
      stroke += Math.hypot(p.x - o.x, p.y - o.y);
      if (stroke > 260) { stroke = 0; if (M.purr <= 0) { say("Purrrrrr."); tone("purr"); } M.purr = 1.1; hearts.push({ x: M.x + rnd(-50, 50), y: headY() - 50, t: 0 }); }
    }
  });
  const release = () => {
    const q = grab; grab = null; if (!q) return;
    if (q.b?.drag) {
      const b = q.b; b.drag = false; if (performance.now() - b.t > 90) b.vx = b.vy = 0;
      b.vx = clamp(b.vx, -900, 900); b.vy = clamp(b.vy, -900, 700); b.va = b.vx * .006;
      helped = Math.abs(b.x - TX) < h; wait = Math.max(wait, .5);
    } else if (!q.moved) { if (q.b) { say(q.b.line, q.b); feel("ok", 0); wait = Math.max(wait, 1.5); } else meow(); }
  };
  cv.addEventListener("pointerup", release); cv.addEventListener("pointercancel", release);
  cv.addEventListener("pointerleave", () => { hover = null; if (ptr) ptr.on = false; });
  btn("hi").onclick = meow;
  btn("knock").onclick = () => {
    if (!topple(pick([-1, -1, 1]))) { say("There's nothing to knock over yet. Give me a second."); return; }
    drop(); wait = 1.4; feel("wow", 1.5); say(pick(["Hey! That's my job.", "I had a system.", "Fine. Again."])); tone("meow");
  };
  btn("sound").onclick = e => { sound = !sound; e.currentTarget.textContent = sound ? "Sound off" : "Sound on"; if (sound) meow(); };
  const pause = btn("pause"), label = () => (pause.textContent = paused ? "Start stacking" : "Pause");
  pause.onclick = () => { paused = !paused; if (paused && job?.b?.held) drop(); label(); };
  label();

  // ---------- run ----------
  const fit = () => { const w = cv.clientWidth, d = Math.min(2.5, devicePixelRatio || 1); if (w) { cv.width = Math.round(w * d); cv.height = Math.round(w * d * H / W); draw(); } };
  new ResizeObserver(fit).observe(cv);
  new IntersectionObserver(e => (seen = e.at(-1).isIntersecting)).observe(cv);
  idle(); Object.assign(M.L, { x: M.L.tx, y: M.L.ty }); Object.assign(M.R, { x: M.R.tx, y: M.R.ty });
  const STEP = 1 / 120; let last = performance.now(), acc = 0;
  const step = () => { t += STEP; physics(STEP); move(STEP); };
  requestAnimationFrame(function loop(n) {
    acc += Math.min(.05, (n - last) / 1000); last = n;
    if (seen) { while (acc >= STEP) { step(); acc -= STEP; } draw(); } else acc = 0;
    requestAnimationFrame(loop);
  });
  document.fonts?.ready.then(draw);
  return { M, blocks, tower, step, draw, job: () => job };
}
