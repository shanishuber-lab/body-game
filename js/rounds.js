// כל סוג סבב מקבל (box, round, score) ומחזיר Promise שנפתר כשהסבב נגמר.
// score(true/false) נקרא פעם אחת לכל פריט, לפי הניסיון הראשון.
function note(box, ok, why, btn = 'הלאה') {
  const n = $('.note', box);
  n.className = 'note ' + (ok ? 'ok' : 'no');
  n.innerHTML = `<div><strong>${ok ? 'נכון' : 'לא מדויק'}</strong>${why}</div>${btn ? `<button class="main-btn">${btn}</button>` : ''}`;
  const b = $('button', n);
  if (b) { b.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' }); return click(b); }
}
const clearNote = box => { const n = $('.note', box); n.className = 'note'; n.innerHTML = ''; };
const NOTE = '<div class="note" aria-live="polite"></div>';

const ROUNDS = {
  async sort(box, r, score) {
    box.innerHTML = `<h2>${r.q}</h2><div class="slot"></div><div class="bins">${r.bins.map(b => `<button class="bin" data-id="${b.id}">${b.img ? pic(b.img) : ''}${b.t}</button>`).join('')}</div>${NOTE}`;
    const queue = shuffle(r.items).map(i => ({ ...i, first: true }));
    while (queue.length) {
      const it = queue.shift();
      const card = el(`<div class="card">${it.img ? pic(it.img) : ''}<span>${it.t}</span></div>`);
      $('.slot', box).replaceChildren(card);
      const chosen = await new Promise(res => {
        const bins = $$('.bin', box);
        bins.forEach(b => b.onclick = () => res(b));
        let sx, sy;
        const at = e => { card.style.visibility = 'hidden'; const h = document.elementFromPoint(e.clientX, e.clientY); card.style.visibility = ''; return h && h.closest('.bin'); };
        card.onpointerdown = e => { sx = e.clientX; sy = e.clientY; card.setPointerCapture(e.pointerId); };
        card.onpointermove = e => { if (sx == null) return; card.style.transform = `translate(${e.clientX - sx}px,${e.clientY - sy}px)`; const o = at(e); bins.forEach(b => b.classList.toggle('over', b === o)); };
        card.onpointerup = card.onpointercancel = e => { if (sx == null) return; sx = null; const o = at(e); bins.forEach(b => b.classList.remove('over')); if (o && e.type === 'pointerup') res(o); else card.style.transform = ''; };
      });
      $$('.bin', box).forEach(b => b.onclick = null);
      card.onpointerdown = card.onpointermove = null;
      const ok = chosen.dataset.id === it.a;
      if (it.first) score(ok);
      if (ok) {
        chosen.classList.add('ok'); card.classList.add('go'); await wait(450);
      } else {
        card.style.transform = '';
        chosen.classList.add('no'); $(`.bin[data-id="${it.a}"]`, box).classList.add('ok');
        await note(box, false, it.why, 'הבנתי');
        clearNote(box); queue.push({ ...it, first: false });
      }
      $$('.bin', box).forEach(b => b.classList.remove('ok', 'no'));
      await safePoint();
    }
  },

  async quiz(box, r, score) {
    for (const id of r.ids) { await askQuestion(box, QUESTIONS[id], score); await safePoint(); }
  },

  async pick(box, r, score) {
    box.innerHTML = `<h2>${r.q}</h2><div class="opts three">${shuffle(r.options).map(o => `<button class="opt" aria-pressed="false">${o}</button>`).join('')}</div><button class="main-btn check" disabled>בדיקה</button>${NOTE}`;
    const btn = $('.check', box), opts = $$('.opt', box);
    opts.forEach(o => o.onclick = () => {
      if (!o.classList.contains('sel') && $$('.sel', box).length === r.a.length) return;
      o.setAttribute('aria-pressed', o.classList.toggle('sel'));
      btn.disabled = $$('.sel', box).length !== r.a.length;
    });
    await click(btn); btn.hidden = true;
    let all = true;
    opts.forEach(o => { o.disabled = true; const good = r.a.includes(o.textContent), sel = o.classList.contains('sel'); o.classList.remove('sel'); if (good) o.classList.add('ok'); else if (sel) { o.classList.add('no'); all = false; } });
    score(all);
    await note(box, all, r.why); await safePoint();
  },

  async match(box, r, score) {
    const L = shuffle(r.pairs.map((p, i) => [p[0], i])), R = shuffle(r.pairs.map((p, i) => [p[1], i]));
    const col = (a, s) => `<div>${a.map(([t, i]) => `<button class="opt" data-s="${s}" data-i="${i}">${t}</button>`).join('')}</div>`;
    box.innerHTML = `<h2>${r.q}</h2><div class="pairs">${col(L, 'l')}${col(R, 'r')}</div>`;
    const missed = new Set(); let sel = null, left = r.pairs.length;
    await new Promise(done => $$('.opt', box).forEach(o => o.onclick = async () => {
      if (!sel || sel.dataset.s === o.dataset.s) { sel?.classList.remove('sel'); sel = sel === o ? null : o; sel?.classList.add('sel'); return; }
      const a = sel; sel = null; a.classList.remove('sel');
      if (a.dataset.i === o.dataset.i) {
        [a, o].forEach(x => { x.classList.add('ok'); x.disabled = true; });
        score(!missed.has(o.dataset.i));
        if (!--left) { await wait(900); done(); }
      } else {
        missed.add(a.dataset.i).add(o.dataset.i);
        [a, o].forEach(x => x.classList.add('no')); await wait(600); [a, o].forEach(x => x.classList.remove('no'));
      }
    }));
    await safePoint();
  },

  async chain(box, r, score) {
    box.innerHTML = `<h2>${r.q}</h2><ol class="chain">${r.steps.map(() => '<li></li>').join('')}</ol><div class="opts">${shuffle(r.steps).map(s => `<button class="opt">${s}</button>`).join('')}</div>${NOTE}`;
    let at = 0, clean = true;
    await new Promise(done => $$('.opt', box).forEach(o => o.onclick = async () => {
      if (o.textContent === r.steps[at]) {
        const li = $$('.chain li', box)[at++]; li.textContent = o.textContent; li.classList.add('full');
        o.disabled = true; o.style.visibility = 'hidden'; if (at === r.steps.length) done();
      } else { clean = false; o.classList.add('no'); await wait(500); o.classList.remove('no'); }
    }));
    $('.opts', box).remove(); score(clean);
    await note(box, true, r.why); await safePoint();
  },

  async spot(box, r, score) {
    for (const it of shuffle(r.items)) {
      box.innerHTML = `<h2>${it.t}</h2><div class="skin">${pic('cross')}${Object.entries(SPOTS).map(([k, s]) => `<button data-k="${k}" aria-label="${s.t}" style="left:${s.b[0]}%;top:${s.b[1]}%;width:${s.b[2]}%;height:${s.b[3]}%"></button>`).join('')}</div>${NOTE}`;
      const b = await new Promise(res => $$('.skin button', box).forEach(x => x.onclick = () => res(x)));
      const ok = b.dataset.k === it.a; score(ok);
      $$('.skin button', box).forEach(x => x.disabled = true);
      if (!ok) b.classList.add('no');
      $(`[data-k="${it.a}"]`, box).classList.add('ok');
      await note(box, ok, it.why); await safePoint();
    }
  },

  async arm(box, r) {
    box.innerHTML = `<h2>${r.q}</h2><div class="arm"><svg viewBox="0 0 680 360" role="img" aria-label="זרוע עם שריר, גידים ועצמות"></svg></div>
      <label class="slide"><span>רפוי</span><input type="range" min="0" max="100" value="0" aria-label="כיווץ השריר"><span>מכווץ</span></label>${NOTE}`;
    const svg = $('svg', box), inp = $('input', box);
    const draw = v => {
      const k = v / 100, ang = (-8 - 112 * k) * Math.PI / 180, E = [400, 285], sh = [110, 285];
      const p = d => [E[0] + Math.cos(ang) * d, E[1] + Math.sin(ang) * d];
      const hand = p(215), ins = p(48), o = [135, 262];
      const L = Math.hypot(ins[0] - o[0], ins[1] - o[1]), a = Math.atan2(ins[1] - o[1], ins[0] - o[0]) * 180 / Math.PI;
      const m0 = 40, m1 = L - 70, th = 26 + 40 * k, lift = 12 + 26 * k, mid = (m0 + m1) / 2;
      const bone = (x, y) => `<line x1="${x[0]}" y1="${x[1]}" x2="${y[0]}" y2="${y[1]}" stroke="#14264a" stroke-width="34" stroke-linecap="round"/><line x1="${x[0]}" y1="${x[1]}" x2="${y[0]}" y2="${y[1]}" stroke="#fbe6bd" stroke-width="26" stroke-linecap="round"/>`;
      svg.innerHTML = `${bone(sh, E)}${bone(E, hand)}<circle cx="${E[0]}" cy="${E[1]}" r="25" fill="#fbe6bd" stroke="#14264a" stroke-width="4"/>
        <g transform="translate(${o[0]} ${o[1]}) rotate(${a})">
        <path d="M0 0 L${m0 + 12} ${-lift} M${m1 - 12} ${-lift} L${L} 0" stroke="#14264a" stroke-width="15" stroke-linecap="round"/>
        <path d="M0 0 L${m0 + 12} ${-lift} M${m1 - 12} ${-lift} L${L} 0" stroke="#fff" stroke-width="8" stroke-linecap="round"/>
        <path d="M${m0} ${-lift} Q${mid} ${-lift - th * 1.7} ${m1} ${-lift} Q${mid} ${-lift + th * .8} ${m0} ${-lift}Z" fill="#ee5a4e" stroke="#14264a" stroke-width="4"/>
        <path d="M${m0 + 22} ${-lift} Q${mid} ${-lift - th * .8} ${m1 - 22} ${-lift}" fill="none" stroke="#a92f27" stroke-width="3"/></g>
        <g font-family="Assistant" font-weight="800" font-size="21" fill="#14264a" text-anchor="middle"><text x="215" y="335">עצם</text>
        <text x="660" y="40" text-anchor="start">שריר (אדום): ${k > .6 ? 'קצר, עבה וקשה' : k < .4 ? 'ארוך, פחות עבה ופחות קשה' : 'מתקצר ומתעבה'}</text><text x="660" y="70" text-anchor="start">גידים (לבן): ${k > .6 ? 'מתוחים, מושכים את העצם' : 'מחברים שריר לעצם'}</text></g>`;
    };
    draw(0);
    const until = f => new Promise(res => inp.oninput = () => { draw(+inp.value); if (f(+inp.value)) res(); });
    const say = t => { const n = $('.note', box); n.className = 'note'; n.innerHTML = `<div>${t}</div>`; };
    say('כווץ את השריר עד הסוף.');
    await until(v => v > 95);
    say('השריר נעשה קצר, עבה וקשה. הגידים נמתחו ומשכו את העצם. עכשיו הרפה אותו.');
    await until(v => v < 5); inp.oninput = () => draw(+inp.value);
    await note(box, true, 'השריר חזר למצבו הקודם: ארוך יותר, פחות עבה ופחות קשה.'); await safePoint();
  },

  async wall(box, r, score) {
    box.innerHTML = `<h2>${r.q}</h2><canvas tabindex="0" aria-label="משחק חומת העור. מקשים 1 עד 6 סוגרים רווחים"></canvas>${NOTE}`;
    const { blocked, leaked } = await wallGame($('canvas', box), r.goal);
    score(leaked <= 3);
    await note(box, true, `חסמת ${blocked} פולשים${leaked ? `, ו${leaked === 1 ? 'אחד חדר' : `־${leaked} חדרו`} דרך רווחים` : ' ואף אחד לא חדר'}. כשתאי העור צפופים ובלי רווחים, גורמים מזיקים נשארים בחוץ.`);
    await safePoint();
  }
};

async function askQuestion(box, q, score, head = '') {
  const opts = shuffle([q.a, ...q.x]);
  box.innerHTML = `${head}<h2>${q.q}</h2><div class="opts ${opts.some(o => o.length > 22) ? 'long' : ''}">${opts.map(o => `<button class="opt">${o}</button>`).join('')}</div>${NOTE}`;
  const b = await new Promise(res => $$('.opt', box).forEach(o => o.onclick = () => res(o)));
  const ok = b.textContent === q.a; score(ok);
  $$('.opt', box).forEach(o => { o.disabled = true; if (o.textContent === q.a) o.classList.add('ok'); });
  if (!ok) b.classList.add('no');
  await note(box, ok, q.why);
  return ok;
}

// ---------- קנבס משותף ----------
const sprites = {};
const sprite = n => sprites[n] || (sprites[n] = Object.assign(new Image(), { src: `img/${n}.webp` }));
function setupCanvas(cv, maxW = 800) {
  const W = Math.min(maxW, cv.parentElement.clientWidth - (cv.parentElement.id ? 32 : 64), innerWidth - 32);
  const H = Math.round(Math.max(300, Math.min(W < 560 ? W * 1.25 : W * .58, innerHeight * .62)));
  const d = Math.min(devicePixelRatio || 1, 2);
  cv.width = W * d; cv.height = H * d; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const c = cv.getContext('2d'); c.scale(d, d); c.lineJoin = 'round';
  return { c, W, H };
}
// לולאה שנעצרת לבד כשהקנבס יוצא מהמסך
function loop(cv, step) {
  let last = performance.now();
  requestAnimationFrame(function f(t) { if (!cv.isConnected) return; const dt = Math.min((t - last) / 1000, .05); last = t; if (step(dt) !== false) requestAnimationFrame(f); });
}
function fit(c, img, x, y, w, h) { if (!img.naturalWidth) return; const s = Math.min(w / img.naturalWidth, h / img.naturalHeight), a = img.naturalWidth * s, b = img.naturalHeight * s; c.drawImage(img, x + (w - a) / 2, y + h - b, a, b); }

function wallGame(cv, goal) {
  const { c, W, H } = setupCanvas(cv), N = 6, cw = W / N, bh = Math.max(46, H * .15), top = H - bh * 2;
  const KINDS = [['bacteria', 'חיידק'], ['virus', 'נגיף'], ['dust', 'אבק'], ['dirt', 'לכלוך'], ['toxin', 'חומר רעיל']];
  const open = Array(N).fill(false), foes = []; let spawn = .6, sent = 0, blocked = 0, leaked = 0;
  return new Promise(done => {
    const close = i => { if (i >= 0 && i < N) open[i] = false; };
    cv.onpointerdown = e => { const b = cv.getBoundingClientRect(); close(Math.floor((e.clientX - b.left) / b.width * N)); };
    cv.onkeydown = e => close(+e.key - 1); cv.focus({ preventScroll: true });
    loop(cv, dt => {
      spawn -= dt;
      if (spawn <= 0 && sent < goal) {
        const free = open.map((o, i) => i).filter(i => !foes.some(f => f.i === i && !f.hit));
        if (free.length) { const i = free[Math.random() * free.length | 0], k = KINDS[sent % KINDS.length]; open[i] = true; foes.push({ i, k, y: -70, v: H * (.2 + sent * .008) }); sent++; }
        spawn = Math.max(.75, 1.7 - sent * .06);
      }
      for (const f of foes) {
        if (f.hit) { f.y -= 260 * dt; f.t -= dt; continue; }
        f.y += f.v * dt;
        if (!f.in && f.y > top - 20) { if (open[f.i]) { f.in = true; leaked++; } else { f.hit = true; f.t = .8; blocked++; } }
      }
      for (let i = foes.length; i--;) if (foes[i].t < 0 || foes[i].y > H + 60) { if (foes[i].in) open[foes[i].i] = false; foes.splice(i, 1); }
      c.fillStyle = '#bfe4f7'; c.fillRect(0, 0, W, H); c.fillStyle = '#f7b79c'; c.fillRect(0, top, W, H - top);
      const s = Math.min(cw * .85, 84);
      const brick = (x, y, w, col) => { c.fillStyle = col; c.strokeStyle = '#14264a'; c.lineWidth = 3; c.beginPath(); c.roundRect(x + 1.5, y + 1.5, w - 3, bh - 3, 12); c.fill(); c.stroke(); };
      for (let i = 0; i <= N; i++) brick(i * cw - cw / 2, top + bh, cw, '#fbd9b8');
      for (let i = 0; i < N; i++) {
        if (open[i]) { c.strokeStyle = '#b3261e'; c.lineWidth = 4; c.setLineDash([9, 7]); c.strokeRect(i * cw + 7, top + 6, cw - 14, bh - 12); c.setLineDash([]); c.fillStyle = '#7d1a14'; }
        else { brick(i * cw, top, cw, '#fff1d6'); c.fillStyle = '#14264a'; }
        c.font = '800 20px Assistant'; c.textAlign = 'center'; c.fillText(i + 1, i * cw + cw / 2, top + bh / 2 + 7);
      }
      for (const f of foes) {
        const x = f.i * cw + (cw - s) / 2; fit(c, sprite(f.k[0]), x, f.y - s / 2, s, s);
        c.font = '800 17px Assistant'; c.textAlign = 'center'; c.fillStyle = '#14264a'; c.fillText(f.hit ? 'נחסם' : f.k[1], x + s / 2, f.y - s / 2 - 6);
      }
      c.textAlign = 'right'; c.font = '800 19px Assistant'; c.fillStyle = '#14264a'; c.fillText(`נחסמו ${blocked} מתוך ${goal}`, W - 14, 28);
      if (sent === goal && !foes.length) { done({ blocked, leaked }); return false; }
    });
  });
}
