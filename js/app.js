const ORDER = WORLDS.flatMap(w => w.stages);
const WCOL = { a: 'var(--coral)', b: 'var(--yellow)', c: 'var(--blue)' };

function home() {
  learning = false; scrollTo(0, 0);
  const next = ORDER.find(id => !S.stars[id]);
  app.style.removeProperty('--w');
  app.innerHTML = `
    <header class="home-top"><h1>מבט אל תוך הגוף</h1><span class="timer">${timerText()}</span>
      <button class="main-btn go">${!next ? 'מבחן לדוגמה' : next === ORDER[0] ? 'מתחילים' : `ממשיכים: ${STAGES[next].title}`}</button></header>
    <div class="worlds">${WORLDS.map(w => {
      const done = w.stages.filter(s => S.stars[s]).length;
      return `<section class="world ${w.id}"><h2>${w.title}</h2>
        <div class="figure" role="img" aria-label="הושלמו ${done} מתוך ${w.stages.length} משימות" style="--p:${done / w.stages.length * 100}%"><img class="ghost" src="img/${w.img}.webp" alt=""><img class="live" src="img/${w.img}.webp" alt=""></div>
        <ul class="stages">${w.stages.map(s => `<li><button data-s="${s}" class="${s === next ? 'next' : ''}">${STAGES[s].title}${S.stars[s] ? starsHtml(S.stars[s]) : ''}</button></li>`).join('')}</ul></section>`;
    }).join('')}</div>
    ${next ? `<footer class="exam-strip"><button class="quiet exam">מבחן לדוגמה, 15 שאלות</button>${S.exam != null ? `<span>ציון אחרון: ${S.exam}</span>` : ''}</footer>` : S.exam != null ? `<footer class="exam-strip">ציון אחרון במבחן לדוגמה: ${S.exam}</footer>` : ''}`;
  $('.go').onclick = () => next ? stage(next) : exam();
  $$('[data-s]').forEach(b => b.onclick = () => stage(b.dataset.s));
  if ($('.exam')) $('.exam').onclick = exam;
}

function shell(title, color) {
  learning = true; lastInput = Date.now(); scrollTo(0, 0);
  app.style.setProperty('--w', color);
  app.innerHTML = `<header class="stage-top"><button class="quiet">חזרה למפה</button><div class="bar" role="img" aria-label="התקדמות: ${title}" style="--p:0%"><i></i></div><span class="timer">${timerText()}</span></header><section class="play"></section>`;
  $('.quiet').onclick = () => { save(); home(); };
  const bar = $('.bar');
  return { box: $('.play'), prog: p => bar.style.setProperty('--p', p * 100 + '%') };
}

async function stage(id) {
  const st = STAGES[id], { box, prog } = shell(st.title, WCOL[worldOf(id).id]);
  const total = st.brief.length + st.rounds.length; let step = 0, good = 0, all = 0;
  for (const [i, b] of st.brief.entries()) {
    box.innerHTML = `<div class="brief"><div class="plate">${pic(b.img)}</div><div><h2>${b.h}</h2><p>${b.p}</p><button class="main-btn">${i < st.brief.length - 1 ? 'הלאה' : 'לתרגול'}</button></div></div>`;
    $('.main-btn', box).focus({ preventScroll: true });
    await click($('.main-btn', box)); prog(++step / total); await safePoint();
  }
  for (const r of st.rounds) {
    await ROUNDS[r.type](box, r, ok => { all++; if (ok) good++; });
    prog(++step / total); scrollTo(0, 0);
  }
  if (!box.isConnected) return;
  const ratio = all ? good / all : 1, n = ratio >= .9 ? 3 : ratio >= .65 ? 2 : 1;
  S.stars[id] = Math.max(S.stars[id] || 0, n); save(); learning = false;
  const next = ORDER.find(s => !S.stars[s]);
  box.innerHTML = `<div class="done"><div class="plate">${pic(n > 1 ? 'cheer' : 'think')}</div><h2>${st.title}: הושלם</h2>${starsHtml(n)}<p>${good} מתוך ${all} נכונים בניסיון הראשון</p>
    <button class="main-btn">${next ? `הלאה: ${STAGES[next].title}` : 'למבחן לדוגמה'}</button></div>`;
  $('.main-btn', box).onclick = () => next ? stage(next) : exam();
}

async function exam() {
  const { box, prog } = shell('מבחן לדוגמה', 'var(--yellow)');
  // 5 שאלות מכל חלק, כדי שכל החומר יופיע
  const ids = shuffle(WORLDS.flatMap(w => shuffle(Object.keys(QUESTIONS).filter(k => w.stages.includes(QUESTIONS[k].s))).slice(0, 5)));
  const miss = [];
  for (const [i, k] of ids.entries()) {
    const ok = await askQuestion(box, QUESTIONS[k], () => {}, `<p>שאלה ${i + 1} מתוך ${ids.length}</p>`);
    if (!ok) miss.push(QUESTIONS[k]);
    prog((i + 1) / ids.length); await safePoint();
  }
  if (!box.isConnected) return;
  learning = false; S.exam = Math.round((ids.length - miss.length) / ids.length * 100); save();
  box.innerHTML = `<div class="done"><h2>הציון שלך</h2><div class="score">${S.exam}</div>
    ${miss.length ? `<p>כדאי לחזור על אלה לפני המבחן:</p><ul class="review">${miss.map(m => `<li><div><b>${m.q}</b><span>${m.a}</span></div><button class="quiet" data-s="${m.s}">${STAGES[m.s].title}</button></li>`).join('')}</ul>` : '<p>ענית נכון על הכול. אתה מוכן למבחן.</p>'}
    <button class="main-btn">מבחן נוסף</button></div>`;
  scrollTo(0, 0);
  $('.main-btn', box).onclick = exam;
  $$('[data-s]', box).forEach(b => b.onclick = () => stage(b.dataset.s));
}
home();
