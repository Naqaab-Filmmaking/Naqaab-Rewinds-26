/* ---------- taking part: sign in, stars, reviews, awards ---------- */
// This file is placed inside app.js by the build, so it uses the list, the search and the film window from there.
// Without the server (the page opened as a file) everything here stays quiet and the page is only the film list.
const V = {stage: 'offline', me: null, status: null, ratings: new Map, picks: [], reviews: {}, ids: {}, liked: new Set, wish: null, next: ''};   // stage: offline, before, open or closed
const OUT = 'cubic-bezier(.16,1,.3,1)', BACK = 'cubic-bezier(.34,1.7,.5,1)', icon = n => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const play = (el, k, o) => el && !still.matches ? el.animate(k, {duration: 600, easing: OUT, fill: 'backwards', ...o}) : null;
const rise = (els, start = 0, gap = 55, by = 22) => [...els].forEach((el, k) => play(el, [{opacity: 0, transform: `translate3d(0,${by}px,0)`}, {opacity: 1, transform: 'none'}], {duration: 720, delay: start + Math.min(k, 12) * gap}));
const rolls = (el, to) => { if (!el || el.textContent === String(to)) return; const up = parseFloat(to) >= parseFloat(el.textContent); el.textContent = to; play(el, [{opacity: 0, transform: `translate3d(0,${up ? 60 : -60}%,0)`}, {opacity: 1, transform: 'none'}], {duration: 380}); };
const keep = {get: k => { try { return JSON.parse(localStorage[k] ?? 'null'); } catch { return null; } }, set: (k, v) => { try { localStorage[k] = JSON.stringify(v); } catch { } }};
let hush; function toast(text, label, act) { const t = $('toast'); clearTimeout(hush); t.textContent = text; if (label) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = () => { t.classList.remove('on'); act(); }; t.append(b); } t.classList.add('on'); hush = setTimeout(() => t.classList.remove('on'), label ? 5200 : 3800); }

const rest = ms => new Promise(r => setTimeout(r, ms)), late = ms => rest(ms).then(() => { throw new Error('late'); });
let acts = 0;   // Counts what was sent and answered. mine1() uses it to spot an answer that is already out of date.
async function api(name, form, more) { if (!form) return ask1(name, form, more); acts++; try { return await ask1(name, form, more); } finally { acts++; } }
async function ask1(name, form, more) {
  const first = !form && !more && window.early?.[name]; if (first) delete window.early[name];
  let res; try { const asked = first || fetch('/api/' + name, form ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(form), ...more} : more); res = await (form ? asked : Promise.race([asked, late(12000)])); } catch { throw Object.assign(new Error('You seem to be offline. Check your connection and try again.'), {status: 0}); }
  const body = await res.json().catch(() => null); if (res.ok && body) return body;
  if (res.status === 401 && V.me) { V.me = null; dress(); }
  throw Object.assign(new Error(body?.error || 'Something went wrong. Please try again.'), {status: res.status});
}
const where = new Map; for (let i = 0; i < N; i++) where.set(SLUG[i] || address(T[i]), i);
// The same rule as in the database: a film can be rated from the day it comes out, by the clock in India. "0" is a film known only to be from this year.
const today = new Intl.DateTimeFormat('en-CA', {timeZone: 'Asia/Kolkata'}).format(new Date), out = i => { const d = DATE[i]; return !!d && (d === '0' || today >= `2026-${d.slice(0, 2)}-${d.slice(2) || '01'}`); };
const votes = () => V.stage === 'open', starry = i => votes() && out(i), prizes = () => !!V.me && V.me.college === V.status.colleges.find(c => c.id === V.status.mit)?.name;   // who can win a reward for a review: only they are told about it
// The short name of a college: what stands in brackets with the city, such as VIT Chennai. A long name somebody typed is cut to its first letters.
function shortCollege(s) {
  const m = s.match(/^.*\(([^()]+)\)(?:, (.+))?$/); if (m) return m[2] ? `${m[1]} ${m[2]}` : m[1]; if (s.length < 23) return s;
  const [a, ...city] = s.split(/,\s*/), w = (a.match(/\p{L}[\p{L}.'’]*/gu) || []).filter(x => !/^(of|and|the|for|in|at)$/i.test(x)); return w.length > 2 ? [w.map(x => x[0].toUpperCase()).join(''), ...city.slice(-1)].join(' ') : s;
}
const uni = s => `<span class="uni" title="${esc(s)}">${esc(shortCollege(s))}</span>`;

/* ---------- stars ---------- */
const stars = i => { const n = V.ratings.get(slug(i)) || 0; return `<div class="rate" data-f="${slug(i)}" role="group" aria-label="Your rating for ${esc(T[i])}">${[1, 2, 3, 4, 5].map(k => `<button type="button" aria-label="${k} star${k > 1 ? 's' : ''}" aria-pressed="${n > k - 1}"><i class="st" style="--f:${full(n, k)}%"></i></button>`).join('')}</div>`; };
const full = (n, k) => Math.max(0, Math.min(1, n - k + 1)) * 100, shows = n => `<span class="shows" role="img" aria-label="${n} out of 5 stars">${[1, 2, 3, 4, 5].map(k => `<i class="st" style="--f:${full(n, k)}%"></i>`).join('')}</span>`;
function paint(g) { const n = V.ratings.get(g.dataset.f) || 0; g.querySelectorAll('button').forEach((b, k) => { b.setAttribute('aria-pressed', n > k); b.firstChild.style.setProperty('--f', full(n, k + 1) + '%'); }); }
const due = new Map; let flying = new Map, sending = false, timer, tries = 0;
const send = ms => { clearTimeout(timer); timer = setTimeout(flush, ms); };
// Stars show at once and are sent together a moment later. If the line is down they wait here and are sent again.
async function flush(more) {
  if (sending || !due.size || !V.me) return; sending = true; const batch = [...due].slice(0, 300); flying = new Map(batch); for (const [s] of batch) due.delete(s);
  try { await api('ratings', {ratings: Object.fromEntries(batch)}, more); tries = 0; }
  catch (e) {
    if (!e.status || e.status === 429 || e.status > 499) { for (const [s, n] of batch) if (!due.has(s)) due.set(s, n); if (!tries++) toast('Your stars are not saved yet. Trying again.'); send(Math.min(30000, 1500 * 2 ** tries)); }
    else { toast(e.message); if (e.status === 401) { V.wish = new Map(batch); visit('join'); } else await load().then(refresh, () => {}); }
  }
  flying = new Map; sending = false; if (due.size && !tries) send(300); if (document.hidden) remember();
}
addEventListener('online', () => { tries = 0; send(100); }); document.addEventListener('visibilitychange', () => { if (document.hidden) flush({keepalive: true}); });
function rate(s, n) { n ? V.ratings.set(s, n) : V.ratings.delete(s); due.set(s, n); send(600); counts(); }
const counts = () => { const n = V.ratings.size; document.querySelectorAll('[data-count]').forEach(c => { wheel(c.querySelector('b'), n); const w = c.querySelector('.w'); if (w) { w.textContent = `${n === 1 ? 'film' : 'films'} watched`; c.ariaLabel = `${n} films watched. Open My Rewind`; } }); document.querySelectorAll('.goal').forEach(aim); document.querySelectorAll('.lvl').forEach(x => { x.textContent = level(n).name; }); };
// The number turns like the counter on a projector: every digit rolls to its new place, the last one furthest.
function wheel(b, to, from = +b?.dataset.n || 0) {
  if (!b || +b.dataset.n === to && b.firstChild) return; b.dataset.n = to; const s = String(to), was = String(from).padStart(s.length, '0'), up = to >= from; b.innerHTML = [...s].map(d => `<i><u>${d}</u></i>`).join(''); if (still.matches || from === to) return;
  [...b.children].forEach((c, k) => {
    const a = +was[was.length - s.length + k], d = +s[k], far = to - from > 9 && k ? 10 : 0; if (a === d && !far) return; const end = up ? (d >= a ? d : d + 10) + far : d <= a ? d : d - 10, list = []; for (let x = Math.min(a, end); x <= Math.max(a, end) + 1; x++) list.push(((x % 10) + 10) % 10);
    c.classList.add('turn'); c.insertAdjacentHTML('beforeend', `<s aria-hidden="true">${list.map(x => `<em>${x}</em>`).join('')}</s>`); const y = x => `translate3d(0,${-(x - Math.min(a, end)) / list.length * 100}%,0)`;
    c.lastChild.animate([{transform: y(a)}, {transform: y(end)}], {duration: 620 + Math.abs(end - a) * 34 + k * 90, easing: up ? 'cubic-bezier(.3,1.18,.4,1)' : OUT, fill: 'both'}).onfinish = () => { c.classList.remove('turn'); c.lastChild.remove(); };
  });
}
// What a year of films is worth, in the words of the box office. There is always a next one in reach.
const LEVELS = [[1, 'Opening Show'], [5, 'Front Bench'], [10, 'First Day First Show'], [25, 'Silver Jubilee'], [50, 'Golden Jubilee'], [75, 'Platinum Jubilee'], [100, 'House Full'], [150, 'Blockbuster'], [200, 'All Time Blockbuster']];
const level = n => { const k = LEVELS.findLastIndex(x => x[0] <= n), [from, name] = LEVELS[k] || [0, ''], next = LEVELS[k + 1]; return {name, next, part: next ? (n - from) / (next[0] - from) : 1}; };
const toGo = n => { const {next} = level(n); return next ? `${next[0] - n} more to <b>${next[1]}</b>` : 'You reached the top level'; }, goal = () => { const n = V.ratings.size; return `<span class="goal"><i style="--k:${level(n).part}"></i><small>${toGo(n)}</small></span>`; };
function aim(g) { const n = V.ratings.size; g.firstChild.style.setProperty('--k', level(n).part); const t = g.lastChild, h = toGo(n); if (t.innerHTML !== h) { t.innerHTML = h; play(t, [{opacity: 0, transform: 'translate3d(0,6px,0)'}, {opacity: 1, transform: 'none'}], {duration: 420}); } }
document.addEventListener('click', e => {
  const b = e.target.closest('.rate button'); if (!b) return; const g = b.parentNode, s = g.dataset.f, k = [...g.children].indexOf(b) + 1, was = V.ratings.get(s) || 0, n = was === k ? k - .5 : was === k - .5 ? 0 : k;
  if (!V.me) { V.wish = new Map([[s, k]]); V.next = S.film ? 'film' : ''; if (S.film) V.back = S.film; toast('Sign in once and your stars are saved.'); return visit('join'); }
  rate(s, n); document.querySelectorAll(`.rate[data-f="${s}"]`).forEach(paint); rolls(g.closest('.mine')?.querySelector('.val'), n || '');
  g.querySelectorAll('.st').forEach((x, j) => { if (j < Math.ceil(n)) play(x, [{transform: 'none'}, {transform: `scale(${j === k - 1 ? 1.45 : 1.2}) rotate(${j === k - 1 ? 8 : 0}deg)`, offset: .35}, {transform: 'none'}], {duration: 440, delay: j * 30, easing: BACK}); });
  if (n) navigator.vibrate?.(8); const i = where.get(s); i === DK.now && !S.go && deckEl() ? starred(n) : calmly(i, n, g.closest('#rows li,#list li,.again li'));
});

/* ---------- a film that was just rated stays for a moment ---------- */
// Nothing moves under the finger. The stars can be corrected, a half star added or a review started, and every touch starts the wait again. Then the film goes to My Rewind.
const REST = 2600, SAYS = {5: 'All time favourite', 4.5: 'Loved it', 4: 'Really good', 3.5: 'Good fun', 3: 'One time watch', 2.5: 'Just okay', 2: 'Not great', 1.5: 'Hard to finish', 1: 'Not for me', .5: 'Walked out'}, says = n => SAYS[n] || '', busyBox = () => film.open || panel.open || document.hidden;
let calm, calmSince = 0; const moving = new Map;   // film -> the card it was rated on
function calmly(i, n, li) {
  if (n) moving.set(i, li); else { moving.delete(i); li?.querySelector('.kept')?.remove(); } calmSince = performance.now(); clearTimeout(calm); for (const [, el] of moving) linger(el); calm = setTimeout(archive, REST);
}
function linger(li) { const p = li?.querySelector('.poster'); if (!p) return; let k = p.querySelector('.kept'); if (!k) { p.insertAdjacentHTML('beforeend', `<span class="kept">${icon('check')}<i></i></span>`); k = p.lastElementChild; } k.lastChild.getAnimations().forEach(a => a.cancel()); k.lastChild.animate([{transform: 'none'}, {transform: 'scaleX(0)'}], {duration: REST, fill: 'forwards'}); }
function archive() {
  // It waits while a window is open, and a little longer while the mouse still rests on the film.
  if (busyBox() || performance.now() - calmSince < 5200 && [...moving.values()].some(li => li?.isConnected && li.matches(':hover') && matchMedia('(hover:hover)').matches)) return calm = setTimeout(archive, 500);
  const gone = [...moving.keys()].filter(i => V.ratings.has(slug(i))); const cards = new Map(moving); moving.clear(); if (S.go === 'mine') return regroup(cards); if (!V.me || !gone.length) return;
  for (const i of gone) guess.told(i, true); leaveRows(gone); leaveList(gone); mile(); learn(350);
}
// What the answers say is worked out once the movement on the screen is over.
let learning; const learn = wait => { clearTimeout(learning); learning = setTimeout(() => guess.work().then(() => { if (S.go || !votes()) return; fillLine(wide.matches ? 3 : 2); coming(); freshRows(); }), wait); };
// Where the number of watched films can be seen right now.
const tallyAt = () => [...document.querySelectorAll('[data-count] b')].find(b => { const r = b.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; });
const bump = b => play(b, [{transform: 'none'}, {transform: 'scale(1.22)', offset: .35}, {transform: 'none'}], {duration: 520, easing: BACK});
function flyHome(i, r, wait = 0) {
  const b = tallyAt(); if (still.matches || !b || !r?.width || r.bottom < 0 || r.top > innerHeight) return bump(b); const t = b.getBoundingClientRect(), g = document.createElement('span'); g.className = 'ghost'; g.innerHTML = frame(i, `<img class="in" alt="" src="${esc(art(i))}">`); g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`; document.body.append(g);
  const x = t.left + t.width / 2 - r.left - r.width / 2, y = t.top + t.height / 2 - r.top - r.width * .75; g.animate([{transform: 'none', opacity: 1}, {transform: `translate3d(${x * .5}px,${y * .5 - 40}px,0) scale(.5)`, opacity: 1, offset: .55}, {transform: `translate3d(${x}px,${y}px,0) scale(.1)`, opacity: .2}], {duration: 720, delay: wait, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'both'}).onfinish = () => { g.remove(); bump(b); };
}
function leaveList(gone) {
  if (S.go || S.q || swiping()) return; const was = new Map, here = r => r.bottom > 0 && r.top < innerHeight; for (const li of list.children) { li.querySelector('.kept')?.remove(); const r = li.getBoundingClientRect(); if (here(r)) was.set(li.i, r); }
  gone.filter(i => was.has(i)).forEach((i, k) => flyHome(i, was.get(i), k * 70)); shown = pick(); roll(shown.length); measure(); render(true); fetchPosters(); if (still.matches || !gone.some(i => was.has(i))) return;
  for (const li of list.children) { const r = li.getBoundingClientRect(), p = was.get(li.i); if (p) { if (p.left !== r.left || p.top !== r.top) li.animate([{transform: `translate3d(${p.left - r.left}px,${p.top - r.top}px,0)`}, {transform: 'none'}], {duration: 780, easing: OUT}); } else if (here(r)) play(li, [{opacity: 0, transform: 'scale(.94)'}, {opacity: 1, transform: 'none'}], {delay: 140}); }
}
// A new level is celebrated once: the screen opens like the iris of an old camera, with the films they just rated. Any touch or key closes it.
function mile() { const n = V.ratings.size, had = keep.get('rewind-miles') || 0, m = LEVELS.findLast(x => x[0] <= n)?.[0] || 0; if (m <= had) return; keep.set('rewind-miles', m); if (m > 1 && n - m < 5 && !busyBox()) moment(n, m); }
function moment(n, m) {
  const {name, next} = level(m), a = [...V.ratings.keys()].map(s => where.get(s)).filter(i => i >= 0 && IMG[i]).slice(-(wide.matches ? 7 : 5)), t = tallyAt()?.getBoundingClientRect(), at = t ? `${t.left + t.width / 2}px ${t.top + t.height / 2}px` : '50% 50%', box = document.createElement('div'), mid = (a.length - 1) / 2;
  box.className = 'moment'; box.setAttribute('role', 'status'); box.innerHTML = `<div class="fan" aria-hidden="true">${a.map((i, k) => `<span style="--r:${(k - mid) * 7}deg;--x:${(k - mid) * 58}%;--y:${Math.abs(k - mid) ** 2 * 3.4}%">${frame(i, `<img class="in" alt="" src="${esc(art(i))}">`)}</span>`).join('')}</div><p class="mnum"><b data-n="0"></b></p><h2>${name}</h2><p>${n} films watched this year.${next ? ` Next stop: ${next[1]}, at ${next[0]}.` : ''}</p><button type="button" class="go main big">Keep going</button>`;
  document.body.append(box); navigator.vibrate?.([12, 60, 18]); wheel(box.querySelector('b'), n, 0); play(box, [{clipPath: `circle(0 at ${at})`}, {clipPath: `circle(150vmax at ${at})`}], {duration: 900, easing: 'cubic-bezier(.6,0,.2,1)'});
  [...box.querySelectorAll('.fan span[style*="--r"]')].forEach((el, k) => play(el, [{opacity: 0, transform: 'translate3d(0,60vh,0) rotate(0)'}, {opacity: 1, transform: 'translate3d(var(--x),var(--y),0) rotate(var(--r))'}], {duration: 1000, delay: 260 + k * 60})); rise(box.querySelectorAll('.mnum,h2,.mnum~p,.go'), 520, 80, 30);
  let done = false; const end = e => { if (done) return; done = true; e?.stopPropagation?.(); if (e?.type === 'keydown') e.preventDefault(); clearTimeout(late); removeEventListener('keydown', end, true); const r = still.matches ? null : box.animate([{clipPath: `circle(150vmax at ${at})`}, {clipPath: `circle(0 at ${at})`}], {duration: 520, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'forwards'}); r ? r.onfinish = () => box.remove() : box.remove(); }, late = setTimeout(end, 5200);
  box.addEventListener('click', end); addEventListener('keydown', end, true);
}

/* ---------- one film at a time ---------- */
// The same line of films stands behind both views: cards to swipe on a phone, the big picture on a laptop. It never ends, and every answer changes what comes after the next few.
let skipped = new Set(keep.get('rewind-unseen') || []); const DK = {now: -1, line: [], past: [], rated: false, back: false, run: null};
const wideArt = (i, big) => IMDB[i] ? `https://images.metahub.space/background/${big ? 'medium' : 'small'}/tt${IMDB[i]}/img` : '', roomy = () => { const c = navigator.connection; return !c?.saveData && !(c?.downlink < 2); };
// The light still shows first and the sharp one fades in over it. A film without a still shows its poster.
// For the best-known films the light one is our own copy, see OWN in app.js.
const stillOf = i => `<span class="still" data-i="${i}" style="${tint(i)}"><img alt="" decoding="async" src="${esc(WIDE.has(i) ? ownArt(i) : wideArt(i) || art(i, true))}"></span>`;
function sharpStill(box) { const i = +box?.dataset.i; if (!box || box.sharp || !IMDB[i] || !roomy()) return; box.sharp = true; const m = new Image; m.alt = ''; m.decoding = 'async'; m.src = wideArt(i, true); m.decode().then(() => { if (!box.isConnected || box.classList.contains('poor')) return; m.className = 'in'; box.append(m); play(m, [{opacity: 0}, {opacity: 1}], {duration: 500, easing: 'linear'}); }, () => {}); }
// A still from the trailer, without the black bars that some have: the picture is a little larger than its frame.
const trailer = (i, s) => { const [v, n] = s.split(','); return `<span class="still" data-i="${i}" style="${tint(i)}"><img alt="" decoding="async" src="https://i.ytimg.com/vi/${v}/maxres${n[0]}.jpg"${+n.slice(1) ? ` style="transform:scale(${(1 / (1 - .02 * n.slice(1)) + .01).toFixed(3)})"` : ''}></span>`; };
// The pictures behind a banner take turns. "all" holds what comes: a film, or a film and a still from its trailer. The next one is ready before it shows, and nothing changes while nobody looks.
function turns(art1, all, ms = 6500) {
  clearInterval(art1.turn); if (still.matches || navigator.connection?.saveData || all.length < 2) return; let at = 0, busy1 = false;
  const run = art1.turn = setInterval(async () => {
    if (!art1.isConnected || all.length < 2) return clearInterval(run); if (busy1 || document.hidden || film.open || panel.open || scrollY > innerHeight * .6 || art1.querySelector('.gone')) return;
    busy1 = true; const k = (at + 1) % all.length, [i, s] = all[k], t = document.createElement('div'); t.innerHTML = s ? trailer(i, s) : stillOf(i); const n = t.firstChild; n.sharp = !!s;
    try { await n.firstChild.decode(); } catch { all.splice(k, 1); if (k <= at) at--; busy1 = false; return; } busy1 = false; if (art1.turn !== run || !art1.isConnected || art1.querySelector('.gone')) return;
    const was = art1.querySelector('.still:last-of-type'); at = k; art1.append(n); if (wide.matches) sharpStill(n); if (+was?.dataset.i !== i) art1.parentNode.style.cssText = tint(i);
    play(n, [{opacity: 0, transform: 'scale(1.05)'}, {opacity: 1, transform: 'none'}], {duration: 1800}); setTimeout(() => { if (n.isConnected && was !== n) was?.remove(); }, 1850);
  }, ms);
}
const known1 = art1 => wallList().then(on => { if (art1?.isConnected) { const i = +art1.firstElementChild.dataset.i; turns(art1, [i, ...on.filter(x => WIDE.has(x) && x !== i).slice(0, 9)].map(i => [i])); } }, () => {});
document.addEventListener('error', e => { const m = e.target, b = m.parentNode; if (m.tagName !== 'IMG') return; if (b?.classList?.contains('pic')) { e.stopImmediatePropagation(); return m.remove(); } if (!b?.classList?.contains('still') || b.classList.contains('poor')) return; e.stopImmediatePropagation(); b.classList.add('poor'); const i = +b.dataset.i; IMG[i] ? m.src = art(i, true) : m.remove(); }, true);
const mode = () => keep.get('rewind-view') || (V.me ? 'swipe' : 'all'), swiping = () => !wide.matches && votes() && !S.go && mode() === 'swipe' && !S.q && !S.lang && !ONLY.some(k => S[k]) && S.sort === 'known';
const open1 = i => IMG[i] && IMDB[i] && out(i) && !V.ratings.has(slug(i)) && !skipped.has(slug(i)), unseen = i => { skipped.add(slug(i)); keep.set('rewind-unseen', [...skipped].slice(-600)); }, seenAgain = i => { skipped.delete(slug(i)); keep.set('rewind-unseen', [...skipped]); };
function fillLine(hold = 9) { DK.line = DK.line.filter(i => i !== DK.now && open1(i)).slice(0, hold); while (DK.line.length < 6) { const held = [DK.now, ...DK.line], i = guess.next(held) ?? guess.order().find(i => open1(i) && !held.includes(i)); if (i === undefined) break; DK.line.push(i); } }
function startLine() { DK.run?.cancel(); DK.rated = DK.back = false; if (DK.now < 0 || !open1(DK.now)) { DK.now = -1; fillLine(); DK.now = DK.line.shift() ?? -1; } fillLine(); }
const about = i => `${wide.matches ? '' : '<p class="why1"></p>'}<h2><a href="#film=${slug(i)}" draggable="false">${esc(T[i])}</a></h2><p class="soft">${esc(kind(i))}</p>${stars(i)}`;
const quick = i => `<article class="qk" data-i="${i}">${about(i)}</article>`;
const tcard = i => `<article class="tc${TINT[i].endsWith('!') ? ' fit' : ''}" data-i="${i}" style="${tint(i)}"><span class="pic"><img alt="" decoding="async" src="${esc(art(i))}"><img alt="" decoding="async" src="${esc(art(i, roomy() ? 2 : 1))}"></span><b class="stamp no">Not seen</b><b class="stamp yes">Seen it</b><div class="info">${about(i)}</div></article>`;
const deckEl = () => $('deck'), front = () => deckEl()?.querySelector(':is(.qk,.tc.p0):not(.gone)'), pack = () => deckEl().querySelector('.pack');
// The buttons under the film: not seen, or after rating a review and the next film. The next one fills up while there is time to change something.
function buttons() {
  const box = deckEl()?.querySelector('.acts1'); if (!box) return; const i = DK.now, k = i < 0 ? 'end' : DK.rated ? 'done' : 'ask', had = box.contains(document.activeElement);
  if (box.dataset.k !== k + i || k === 'ask') { const same = box.dataset.k?.startsWith(k) && k === 'ask'; box.dataset.k = k + i; if (!same) { box.innerHTML = `<button type="button" class="go sq" data-undo aria-label="Undo" title="Undo">${icon('undo')}</button>${k === 'ask' ? `<button type="button" class="go" data-skip>${icon('left')}Not seen</button>` : k === 'done' ? `<button type="button" class="go" data-review>${V.reviews[slug(i)] ? 'Change your review' : 'Write a review'}</button><button type="button" class="go next" data-next><i></i><span>Next</span></button>` : '<a class="go main" href="#go=awards">Pick your winners</a>'}`; if (k === 'done') rise([...box.children].slice(1), 0, 60, 10); if (had) (box.querySelector('[data-next],[data-skip]') || box.firstChild).focus({preventScroll: true}); } }
  box.querySelector('[data-undo]').disabled = !DK.past.length && !DK.rated;
  // After the stars: what they stand for, and a little fact when there is one. On a phone it stands on the card, on a laptop in place of the question.
  const n = V.ratings.get(slug(i)), w = wide.matches ? deckEl().querySelector('.ask') : front()?.querySelector('.why1'), note = DK.rated ? guess.note(i) : '', t = k === 'end' ? '' : DK.rated ? `<b>${n} ${says(n)}</b>${note ? `<small>${esc(note)}</small>` : ''}` : wide.matches ? 'Did you watch this one?' : '';
  if (w && w.said !== t) { w.said = t; w.innerHTML = t; if (DK.rated) rise(w.children, 0, 90, 8); }
}
function hold() { DK.run?.cancel(); const f = deckEl()?.querySelector('[data-next] i'); if (!f || !DK.rated) return; DK.run = f.animate([{transform: 'scaleX(0)'}, {transform: 'none'}], {duration: REST, fill: 'both'}); DK.run.onfinish = () => { if (!busyBox() && !S.go) moveOn(); }; }
for (const d of [film, panel]) d.addEventListener('close', () => { if (DK.rated && !DK.back && !S.go) { deckEl()?.querySelector('.acts1')?.removeAttribute('data-k'); buttons(); hold(); } if (S.go === 'mine') setTimeout(regroup, 60); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && DK.rated && !DK.back && !S.go) hold(); });
// Stars were given to the film in front, here or in its own window.
function starred(n) { DK.rated = !!n; DK.back = false; buttons(); n ? hold() : DK.run?.cancel(); }
function moveOn(from = 0) {
  const i = DK.now, yes = DK.rated; if (i < 0) return; DK.run?.cancel(); DK.past.push(i); if (DK.past.length > 30) DK.past.shift(); if (!yes) unseen(i); if (!DK.back || !yes) guess.told(i, yes); DK.rated = DK.back = false; DK.now = DK.line.shift() ?? -1; fillLine();
  leave(yes, from, i); deal(); if (yes) { leaveRows([i]); leaveList([i]); mile(); } else leaveRows([i], true); learn(700);
}
// Undo takes back the last thing: the stars just given, or else it brings back the film before.
function undo() {
  if (DK.rated && !DK.back) { rate(slug(DK.now), 0); document.querySelectorAll(`.rate[data-f="${slug(DK.now)}"]`).forEach(paint); return starred(0); }
  const i = DK.past.pop(); if (i === undefined) return; DK.run?.cancel(); if (DK.now >= 0 && open1(DK.now)) DK.line.unshift(DK.now); if (skipped.has(slug(i))) { seenAgain(i); guess.back(); } DK.now = i; DK.rated = DK.back = V.ratings.has(slug(i)); deal(false, true);
}
function leave(yes, from, i) {
  const d = deckEl(), o = front(); if (!d || !o) return; o.classList.add('gone'); o.inert = true; const end = (el, a) => a ? a.onfinish = () => el.remove() : el.remove();
  if (o.matches('.tc')) {
    const t = tallyAt()?.getBoundingClientRect(), r = d.querySelector('.stack').getBoundingClientRect(); o.classList.remove('p0'); const x = t ? t.left + t.width / 2 - r.left - r.width / 2 : r.width, y = t ? t.top + t.height / 2 - r.top - r.height / 2 : -r.height;
    end(o, still.matches ? null : yes ? o.animate([{transform: o.style.transform || 'none', opacity: 1}, {transform: `translate3d(${x * .45}px,${y * .4}px,0) scale(.5)`, opacity: 1, offset: .55}, {transform: `translate3d(${x}px,${y}px,0) scale(.06)`, opacity: .3}], {duration: 620, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards'}) : o.animate([{transform: o.style.transform || 'none'}, {transform: `translate3d(${from > 0 ? 130 : -130}%,${r.height * .06}px,0) rotate(${from > 0 ? 16 : -16}deg)`}], {duration: from ? 300 : 420, easing: from ? 'ease-out' : 'cubic-bezier(.4,0,.6,1)', fill: 'forwards'})); if (yes) setTimeout(() => bump(tallyAt()), 560); return;
  }
  if (yes) flyHome(i, {...rectOf(o.querySelector('.rate')), width: 92}); const s = d.querySelector('.art .still:last-of-type:not(.gone)');
  for (const [el, far] of [[o, 60], [s, 9]]) { if (!el) continue; el.classList.add('gone'); end(el, still.matches ? null : el.animate([{opacity: 1, transform: `translate3d(${from}px,0,0)`}, {opacity: 0, transform: `translate3d(calc(${from}px - ${far}${el === o ? 'px' : '%'}),0,0)`}], {duration: el === o ? 300 : 760, easing: el === o ? 'ease-out' : 'cubic-bezier(.4,0,.2,1)', fill: 'forwards'})); }
}
const rectOf = el => { const r = el.getBoundingClientRect(); return {left: r.left, top: r.top - 60, bottom: r.bottom, width: r.width, height: r.height}; }, THATS = '<h2>That is every film</h2><p class="soft">You have been through all of them.</p>';
// Shows the film in front. The picture of the next one already lies under it, so a new film never waits for its picture.
function deal(first, back) {
  const d = deckEl(); if (!d) return; const i = DK.now; if (i >= 0) d.style.cssText = tint(i);
  if (d.matches('.sw')) return cards(first, back); const art1 = d.querySelector('.art'), p = pack(); if (first) { art1.replaceChildren(); p.replaceChildren(); } else if (back) for (const x of [...p.children]) x.remove();
  if (i < 0) { p.innerHTML = `<div class="qk">${THATS}</div>`; buttons(); return coming(); }
  let now = art1.querySelector(`.still[data-i="${i}"]:not(.gone)`); if (!now) { art1.insertAdjacentHTML(back ? 'beforeend' : 'afterbegin', stillOf(i)); now = back ? art1.lastElementChild : art1.firstElementChild; }
  for (const s of [...art1.children]) if (s !== now && !s.classList.contains('gone')) s.remove(); sharpStill(now); if (!first) play(now, [{opacity: back ? 0 : 1, transform: `scale(${back ? 1 : 1.07}) translate3d(${back ? -6 : 0}%,0,0)`}, {opacity: 1, transform: 'none'}], {duration: back ? 700 : 1500});
  p.insertAdjacentHTML('beforeend', quick(i)); if (!first) rise(p.lastElementChild.children, back ? 0 : 130, 50, back ? -20 : 26); buttons();
  const next = DK.line[0]; if (next !== undefined) { art1.insertAdjacentHTML('afterbegin', stillOf(next)); const n = art1.firstElementChild; setTimeout(() => { if (n.isConnected) sharpStill(n); }, 900); } coming(first ? 0 : back ? -1 : 1);
  // If they think about it for a while, they see more of the film.
  clearInterval(art1.turn); setTimeout(() => { if (DK.now === i && art1.isConnected && roomy()) crew(i).then(c => { if (DK.now === i && art1.isConnected && c[7]) turns(art1, [[i], ...c[7].split(';').map(s => [i, s])], 5200); }, () => {}); }, 1600);
}
// The films that come next, on a laptop.
function coming(way = 0) {
  const d = deckEl(), q = d?.querySelector('.queue'); if (!q) { if (d?.matches('.sw') && !way) cards(); return; }
  const a = DK.line.slice(0, 5), had = [...q.children].map(b => +b.dataset.jump); if (String(a) === String(had)) return; const old = new Map([...q.children].map(b => [+b.dataset.jump, b.offsetLeft]));
  for (const b of [...q.children]) if (!a.includes(+b.dataset.jump)) b.remove(); a.forEach((x, k) => { let b = q.querySelector(`[data-jump="${x}"]`); if (!b) { q.insertAdjacentHTML('beforeend', `<button type="button" data-jump="${x}" aria-label="${esc(T[x])}" title="${esc(T[x])}">${stillOf(x)}</button>`); b = q.lastElementChild; } if (q.children[k] !== b) q.insertBefore(b, q.children[k]); });
  for (const b of q.children) { const p = old.get(+b.dataset.jump); if (p === undefined) play(b, [{opacity: 0, transform: `translate3d(${way < 0 ? -30 : 30}px,0,0)`}, {opacity: 1, transform: 'none'}], {duration: 600}); else if (p !== b.offsetLeft) play(b, [{transform: `translate3d(${p - b.offsetLeft}px,0,0)`}, {transform: 'none'}], {duration: 700}); }
}
// The cards on a phone: the film in front and two behind it, whose posters are already loaded.
function cards(first, back) {
  const st = deckEl().querySelector('.stack'), want = [DK.now, ...DK.line.slice(0, 2)].filter(i => i >= 0); if (first) st.replaceChildren(); st.querySelector('.fin')?.remove();
  if (DK.now < 0) st.insertAdjacentHTML('beforeend', `<div class="fin">${THATS}</div>`); for (const c of [...st.querySelectorAll('.tc:not(.gone)')]) if (!want.includes(+c.dataset.i)) c.remove();
  want.forEach((i, k) => { let c = st.querySelector(`.tc[data-i="${i}"]:not(.gone)`); const fresh = !c; if (fresh) { st.insertAdjacentHTML('afterbegin', tcard(i)); c = st.firstElementChild; } c.style.transform = ''; c.classList.remove('p0', 'p1', 'p2', 'drag'); c.classList.add('p' + k); c.inert = k > 0; if (fresh && back && !k) play(c, [{transform: 'translate3d(-125%,0,0) rotate(-14deg)'}, {transform: 'none'}], {duration: 560}); });
  buttons(); if (first && !keep.get('rewind-hint') && DK.now >= 0 && !still.matches) setTimeout(() => { const c = front(); if (!c || DK.rated || S.go) return; keep.set('rewind-hint', 1); const s = c.querySelector('.no'); c.animate([{transform: 'none'}, {transform: 'translate3d(-74px,0,0) rotate(-4deg)', offset: .4}, {transform: 'translate3d(-74px,0,0) rotate(-4deg)', offset: .62}, {transform: 'none'}], {duration: 1700, easing: 'ease-in-out'}); s.animate([{opacity: 0}, {opacity: 1, offset: .35}, {opacity: 1, offset: .65}, {opacity: 0}], {duration: 1700}); }, 1100);
}
const askStars = () => { const g = front()?.querySelectorAll('.rate .st'); g?.forEach((x, k) => play(x, [{transform: 'none'}, {transform: 'scale(1.35) translate3d(0,-6px,0)', offset: .4}, {transform: 'none'}], {duration: 520, delay: k * 60, easing: BACK})); };
$('lead').addEventListener('click', e => {
  const m = e.target.closest('[data-mode]'), j = e.target.closest('[data-jump]'), t = e.target.closest('.mytop a'); if (t) { e.preventDefault(); return show(where.get(t.hash.slice(6)), true, t.querySelector('.poster')); }
  if (m) { if (m.getAttribute('aria-pressed') === 'true') return; keep.set('rewind-view', m.dataset.mode); if (m.dataset.mode === 'swipe') S = {...START}; yAt[''] = 0; scrollTo(0, 0); moving.clear(); $('lead').dataset.done = ''; place(true); return; }
  if (!e.target.closest('#deck')) return; const i = DK.now;
  if (e.target.closest('[data-undo]')) undo(); else if (e.target.closest('[data-skip]')) moveOn(); else if (e.target.closest('[data-next]')) moveOn(); else if (e.target.closest('[data-review]')) { if (V.me) write(i); }
  else if (j) { const x = +j.dataset.jump; DK.line = DK.line.filter(y => y !== x); DK.line.unshift(DK.now); DK.run?.cancel(); const yes = DK.rated; if (yes) { DK.line.shift(); DK.line.unshift(x); return moveOn(); } DK.now = x; leave(false, 0, i); fillLine(); deal(); }
  else if (e.target.closest('h2 a,.pic,.info') && !e.target.closest('.rate')) { e.preventDefault(); show(i, true, front()?.querySelector('.pic') || undefined); }
});
// A film can be pulled away: to the left is not seen. To the right it wants its stars first.
{
  let x0 = null, y0, t0, dx = 0, el = null, held = false; const box = $('lead'), pics = () => deckEl()?.querySelector('.art .still:last-of-type:not(.gone)');
  const pull = x => { if (el.matches('.tc')) { const w = el.offsetWidth, k = Math.min(1, Math.abs(x) / 110), n = el.parentNode.querySelector('.p1'); el.style.transform = `translate3d(${x}px,0,0) rotate(${x / w * 13}deg)`; el.querySelector('.no').style.opacity = x < 0 && !DK.rated ? k : 0; el.querySelector('.yes').style.opacity = x > 0 && !DK.rated ? k : 0; if (n) n.style.transform = `translate3d(0,calc(${1 - k}*(2.5% + 12px)),0) scale(${.95 + .05 * k})`; } else { el.style.transform = `translate3d(${x}px,0,0)`; const s = pics(); if (s) s.style.transform = `translate3d(${x * .35}px,0,0)`; } };
  box.addEventListener('pointerdown', e => { el = front(); if (!el || DK.now < 0 || e.button || !e.target.closest('#deck') || e.target.closest('.queue,.acts1,.count')) return; x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; dx = 0; held = false; });
  box.addEventListener('pointermove', e => { if (x0 === null) return; dx = e.clientX - x0; if (!held) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - y0) * 1.2) return; held = true; el.classList.add('drag'); DK.run?.pause(); box.setPointerCapture(e.pointerId); } pull(dx); });
  const drop = e => {
    if (x0 === null) return; x0 = null; if (!held) return; const x = dx, fast = Math.abs(x) / Math.max(1, e.timeStamp - t0) > .45 && Math.abs(x) > 36, far = Math.abs(x) > Math.min(110, el.offsetWidth * .3) || fast, s = pics(); el.classList.remove('drag');
    if (e.type === 'pointerup' && far && (DK.rated || x < 0)) { if (s && !el.matches('.tc')) s.style.transform = el.style.transform = ''; return moveOn(x); }
    for (const a of [el, s, el.parentNode.querySelector('.p1')]) if (a?.style.transform) { const was = a.style.transform; a.style.transform = ''; a.animate([{transform: was}, {transform: a.matches('.p1') ? 'translate3d(0,calc(2.5% + 12px),0) scale(.95)' : 'none'}], {duration: still.matches ? 0 : 480, easing: 'cubic-bezier(.34,1.4,.5,1)'}); } el.querySelectorAll('.stamp').forEach(b => { b.style.opacity = ''; });
    if (DK.rated && !DK.back) hold(); else if (far && x > 0) { askStars(); toast('Tap the stars to say how it was.'); }
  };
  for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, drop); box.addEventListener('click', e => { if (held) { held = false; e.stopPropagation(); e.preventDefault(); } }, true); box.addEventListener('dragstart', e => e.preventDefault());
}
// On a keyboard: 1 to 5 for the stars, left for not seen, right for the next film.
addEventListener('keydown', e => {
  if (S.go || !votes() || !V.me || DK.now < 0 || e.ctrlKey || e.metaKey || e.altKey || busyBox() || e.target.closest?.('input,select,textarea,#rows,#list,[role="group"]:not(.rate)')) return; const r = deckEl()?.getBoundingClientRect(); if (!r || r.bottom < innerHeight * .35) return;
  if (/^[1-5]$/.test(e.key)) front()?.querySelectorAll('.rate button')[e.key - 1].click(); else if (e.key === 'ArrowLeft' && !DK.rated || e.key === 'ArrowRight' && DK.rated) moveOn(); else if (e.key === 'Backspace' && (DK.past.length || DK.rated)) undo(); else return; e.preventDefault();
});
const countOf = (c = '') => `<a class="count ${c}" href="#go=mine" data-count aria-label="${V.ratings.size} films watched. Open My Rewind"><b data-n="${V.ratings.size}"><i><u>${[...String(V.ratings.size)].join('</u></i><i><u>')}</u></i></b><span class="cw"><span class="w">${V.ratings.size === 1 ? 'film' : 'films'} watched</span>${goal()}</span></a>`;
function lead() {
  const box = $('lead'), hero = (inside, i, id = '') => `<section class="hero"${id ? ` id="${id}" aria-label="Rate one film at a time"` : ''}${i >= 0 ? ` style="${tint(i)}"` : ''}><div class="art" aria-hidden="true">${i >= 0 ? stillOf(i) : ''}</div><div class="wrap">${inside}</div></section>`, say = (h, p, more = '') => `<div class="say"><h1>${h}</h1><p>${p}</p>${more}</div>`;
  box.className = V.stage + (V.me ? ' me' : ''); const sw = swiping(); document.body.classList.toggle('swipe', sw); $('rows').innerHTML = '';
  if (votes()) {
    startLine(); const bar = `<div class="wrap bar1"><h1 class="sr">Rate the films you watched</h1><div class="toggle" role="group" aria-label="How to rate"><span class="lamp" aria-hidden="true"></span><button type="button" data-mode="swipe" aria-pressed="${sw}">${icon('films')}Swipe</button><button type="button" data-mode="all" aria-pressed="${!sw}">${icon('rows')}All films</button></div></div>`;
    box.innerHTML = wide.matches ? hero(`<div class="tally">${V.me ? `${countOf()}` : '<a class="link" href="#go=join">Sign in once and your stars are saved</a>'}</div><h1 class="ask">Did you watch this one?</h1><div class="pack"></div><div class="acts1"></div><div class="next5"><p>Up next</p><div class="queue" role="group" aria-label="Up next"></div></div>`, -1, 'deck') : bar + (sw ? '<section id="deck" class="sw" aria-label="Rate one film at a time"><div class="stack"></div><div class="acts1"></div></section>' : '');
    deal(true); if (!sw) drawRows();
  } else if (V.stage === 'before') box.innerHTML = hero(say('The rewind starts soon', 'Until then, look through the films and see what you missed.'), where.get('the-odyssey') ?? 0);
  else if (V.stage === 'closed') { const top = V.picks.filter(p => p.award === 'top').sort((a, b) => a.place - b.place).map(p => where.get(p.film)).filter(i => i >= 0); box.innerHTML = hero(say("That's a wrap", 'Voting has closed. Thank you for rating with us.', `<div class="soon"><b>Results are coming soon</b><span>On the Naqaab website.</span></div>`) + (top.length ? `<section class="mytop"><h2>Your top three</h2><ul>${top.map(i => `<li><a class="card" href="#film=${slug(i)}">${frame(i, `<img class="in" alt="${esc(T[i])}" src="${esc(art(i))}">`)}</a></li>`).join('')}</ul></section>` : ''), top[0] ?? 0); }
  else box.innerHTML = hero(say('Every film of 2026', "Voting can't be reached right now. We keep trying, so look through the films meanwhile."), where.get('the-odyssey') ?? 0);
  const art1 = box.querySelector('.hero:not(#deck) .art'); if (!art1) return; sharpStill(art1.firstElementChild); const top = [...box.querySelectorAll('.mytop a')].map(a => where.get(a.hash.slice(6))).filter(i => WIDE.has(i)); top.length > 1 ? turns(art1, top.map(i => [i])) : known1(art1);
}
wide.addEventListener('change', () => { if (V.stage === 'offline') return; $('lead').dataset.done = ''; if (!S.go) place(true); });
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) DO[b.dataset.do](b); });

/* ---------- rows of films they probably watched ---------- */
// Most cards are posters. Now and then one is wide, twice as broad and just as high, so no two rows look the same.
let rowNo = 0; const PIECE = 14, FIRST = [0, 3, 1, 4], STEP = [4, 6, 3, 5];
const sug = (i, big) => `<li data-i="${i}"${big ? ' class="wide"' : ''}><a class="card" href="#film=${slug(i)}" title="${esc(T[i])}">${frame(i, `<img alt="" loading="lazy" decoding="async" src="${esc(big ? ownArt(i) : art(i, wide.matches && roomy() ? 1 : 0))}">`, big ? false : undefined)}<span class="name">${esc(T[i])}</span><span class="when">${esc(kind(i))}</span></a>${stars(i)}<button type="button" class="nope" aria-label="Not seen: ${esc(T[i])}" title="Not seen">${icon('x')}</button></li>`;
function addRow(r) {
  const k = ++rowNo; $('rows').insertAdjacentHTML('beforeend', `<section class="row"><h2 class="wrap"><span class="rh">${r.from >= 0 ? `<span class="mini">${frame(r.from, `<img class="in" alt="" src="${esc(art(r.from))}">`)}</span>` : ''}<span id="row${k}">${esc(r.head)}</span></span></h2><ul class="wrap" aria-labelledby="row${k}"></ul></section>`);
  const s = $('rows').lastElementChild; s.r = r; s.at = s.n = 0; s.k = $('rows').children.length - 1; s.due = FIRST[s.k % 4]; more(s); rails(s); return s;
}
// A row goes on for as long as somebody scrolls it.
function more(s) { const ul = s.querySelector('ul'), here = new Set([...ul.children].map(li => li.i)), a = []; while (a.length < PIECE && s.at < s.r.films.length) { const i = s.r.films[s.at++]; if (!here.has(i) && open1(i)) a.push(i); } ul.insertAdjacentHTML('beforeend', a.map(i => { const big = s.n >= s.due && WIDE.has(i); s.n++; if (big) s.due = s.n + STEP[s.k++ % 4]; return sug(i, big); }).join('')); for (const li of ul.children) li.i = +li.dataset.i; }
$('rows').addEventListener('scroll', e => { const ul = e.target; if (ul.tagName === 'UL' && ul.scrollLeft + ul.clientWidth * 2 > ul.scrollWidth) more(ul.parentNode); }, {capture: true, passive: true});
let oldRows = [];   // The rows of the last visit stand in until the new ones are worked out.
function drawRows() { $('rows').innerHTML = ''; const a = guess.rows([DK.now, ...DK.line.slice(0, 4)]); (a.length ? a : oldRows).forEach(addRow); }
// After new answers, only what is out of sight changes: the end of the rows on the screen, and the rows below it.
function freshRows() {
  if (S.go || swiping() || $('rows').hidden || moving.size) return; const all = [...$('rows').children]; if (!all.length) { drawRows(); return after(); } const next = guess.rows([DK.now, ...DK.line.slice(0, 4)]), stay = all.filter(s => s.getBoundingClientRect().top < innerHeight);
  for (const s of all) if (!stay.includes(s)) s.remove();
  for (const s of stay) { const r = next.find(r => r.head === s.r.head) || next.find(r => r.from < 0 && s.r.from < 0 && next[0] === r && s === all[0]); if (!r) continue; const ul = s.querySelector('ul'), edge = ul.getBoundingClientRect().right; if (r.head !== s.r.head) s.querySelector('[id^=row]').textContent = r.head; for (const li of [...ul.children]) if (li.getBoundingClientRect().left > edge) li.remove(); s.r = r; s.at = 0; more(s); }
  const had = new Set(stay.map(s => s.r.head)); for (const r of next) if (!had.has(r.head) && $('rows').children.length < 7) addRow(r); after();
}
const after = () => { measure(); render(true); fetchPosters(); };
// A film leaves its row, the ones after it close up.
function leaveRows(gone, no) {
  for (const i of gone) for (const li of $('rows').querySelectorAll(`li[data-i="${i}"]`)) {
    const s = li.closest('.row'), ul = li.parentNode, later = [...ul.children].slice([...ul.children].indexOf(li) + 1), was = later.map(x => x.offsetLeft), go = () => { li.remove(); later.forEach((x, k) => play(x, [{transform: `translate3d(${was[k] - x.offsetLeft}px,0,0)`}, {transform: 'none'}], {duration: 640})); if (ul.children.length < 9) more(s); if (!ul.children.length) { s.remove(); after(); } };
    if (!no) { li.querySelector('.kept')?.remove(); flyHome(i, li.querySelector('.poster').getBoundingClientRect()); } if (still.matches) go(); else li.animate([{opacity: no ? 1 : 0, transform: 'none'}, {opacity: 0, transform: no ? 'scale(.9)' : 'none'}], {duration: no ? 240 : 120, easing: 'ease-in', fill: 'forwards'}).onfinish = go;
  }
}
$('rows').addEventListener('click', e => {
  const li = e.target.closest('li'); if (!li) return;
  if (e.target.closest('.nope')) { const i = li.i, ul = li.parentNode, next = li.nextElementSibling; unseen(i); guess.told(i, false); leaveRows([i], true); learn(900); return toast('Marked as not seen', 'Undo', () => { seenAgain(i); guess.back(); learn(900); if (!ul.isConnected) return; ul.insertAdjacentHTML('afterbegin', sug(i)); const x = ul.firstElementChild; x.i = i; if (next?.parentNode === ul) ul.insertBefore(x, next); play(x, [{opacity: 0, transform: 'scale(.9)'}, {opacity: 1, transform: 'none'}]); }); }
  const a = e.target.closest('a'); if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); show(li.i, true, a.querySelector('.poster')); }
});

/* ---------- My Rewind: the films they rated, standing on shelves ---------- */
// One shelf for every rating. The films stand there with their backs to the front; one on each shelf is pulled out, and under it are its name, its stars and its review.
const shelves = () => { const by = new Map; for (const [s, n] of V.ratings) { const i = where.get(s); if (i >= 0) by.has(n) ? by.get(n).push(i) : by.set(n, [i]); } return [...by].sort((a, b) => b[0] - a[0]); }, pulled = new Map;   // pulled: rating -> the film that is out
const outOf = (n, a) => a.includes(pulled.get(n)) ? pulled.get(n) : a[0];
// The one that is out opens to its wide picture, if there is one.
const view = i => `<span class="view"><img alt="" decoding="async" src="${ownArt(i)}"></span>`, outOne = s => s.querySelector('li.open .view') || s.querySelector('li.front .poster');
const book = (i, on, big) => `<li data-i="${i}"${on ? ` class="front${WIDE.has(i) ? ' open' : ''}"` : ''} style="${tint(i)}"><a href="#film=${slug(i)}" title="${esc(T[i])}" aria-label="${esc(T[i])}">${frame(i, `<img alt="" loading="lazy" decoding="async" src="${esc(art(i, big && wide.matches ? 1 : 0))}">`)}<span class="spine" aria-hidden="true"><b>${esc(T[i])}</b>${V.reviews[slug(i)] ? icon('check') : ''}</span>${on && WIDE.has(i) ? view(i) : ''}</a></li>`;
const label1 = i => { const has = V.reviews[slug(i)]; return `<a class="name" href="#film=${slug(i)}">${esc(T[i])}</a>${votes() ? `${stars(i)}<button type="button" class="go" data-pen>${has ? 'Edit review' : 'Write a review'}</button>` : has ? '<span class="soft">Reviewed</span>' : ''}`; };
const shelfHtml = () => shelves().map(([n, a], k) => { const on = outOf(n, a); return `<section class="shelf1${k ? '' : ' best'}" data-n="${n}"><h2 class="wrap">${shows(n)}<span>${says(n)}</span><small>${a.length}</small></h2><ul class="wrap">${a.map(i => book(i, i === on, !k)).join('')}</ul><div class="plank"></div><div class="wrap tag1" data-i="${on}">${label1(on)}</div></section>`; }).join('');
const named1 = () => { screen.querySelectorAll('.shelf1 li,.again li').forEach(li => { li.i = +li.dataset.i; }); rails(screen); };
function pull1(li) {
  const s = li.closest('.shelf1'), ul = li.parentNode, tag = s.querySelector('.tag1'); pulled.set(+s.dataset.n, li.i); s.querySelector('li.front')?.classList.remove('front', 'open'); li.classList.add('front'); if (WIDE.has(li.i)) { li.classList.add('open'); if (!li.querySelector('.view')) li.firstChild.insertAdjacentHTML('beforeend', view(li.i)); } tag.dataset.i = li.i; tag.innerHTML = label1(li.i); rise(tag.children, 60, 50, 12);
  setTimeout(() => { const r = li.getBoundingClientRect(), u = ul.getBoundingClientRect(), by = r.left < u.left + 20 ? r.left - u.left - 20 : r.right > u.right - 20 ? r.right - u.right + 20 : 0; if (by) ul.scrollBy({left: by, behavior: still.matches ? 'auto' : 'smooth'}); }, still.matches ? 0 : 420);
}
// Films that got other stars walk over to their new shelf, and one that was just rated below flies up to its place.
function regroup(cards = new Map) {
  const box = screen.querySelector('.shelves'); if (S.go !== 'mine' || film.open || panel.open) return; if (!box || !V.ratings.size) return place(true); const was = new Map; for (const s of box.children) for (const li of s.querySelectorAll('li')) { was.set(li.i, li.getBoundingClientRect()); const n = V.ratings.get(slug(li.i)); if (n && n !== +s.dataset.n) pulled.set(n, li.i); }
  for (const [i, li] of cards) { const n = V.ratings.get(slug(i)); if (!n || !li?.isConnected) continue; pulled.set(n, i); was.set(i, li.querySelector('.poster').getBoundingClientRect()); guess.told(i, true); closeUp(li); } if ([...cards.values()].some(Boolean)) fillAgain();
  const at = new Map([...box.children].map(s => [s.dataset.n, s.querySelector('ul').scrollLeft])), html = shelfHtml(); if (html === box.now) return; box.now = html; box.innerHTML = html; named1(); for (const s of box.children) s.querySelector('ul').scrollLeft = at.get(s.dataset.n) || 0; mile(); if (still.matches) return;
  for (const li of box.querySelectorAll('li')) { const r = li.getBoundingClientRect(), p = was.get(li.i); if (p && (p.left !== r.left || p.top !== r.top) && Math.min(p.top, r.top) < innerHeight * 1.5) li.animate([{transformOrigin: '0 0', transform: `translate3d(${p.left - r.left}px,${p.top - r.top}px,0) scale(${p.width / r.width},${p.height / r.height})`}, {transformOrigin: '0 0', transform: 'none'}], {duration: 820, easing: OUT}); }
}
// Films they may have watched too, so there is always one more to add.
const closeUp = li => { const ul = li.parentNode, later = [...ul.children].slice([...ul.children].indexOf(li) + 1), was = later.map(x => x.offsetLeft); li.remove(); later.forEach((x, k) => play(x, [{transform: `translate3d(${was[k] - x.offsetLeft}px,0,0)`}, {transform: 'none'}], {duration: 640})); };
function fillAgain() { guess.work().then(() => { const s = screen.querySelector('.again'), ul = s?.querySelector('ul'); if (!ul) return; const a = guess.on() ? guess.rows()[0]?.films || [] : [], has = new Set([...ul.children].map(li => li.i)); ul.insertAdjacentHTML('beforeend', a.filter(i => !has.has(i)).slice(0, Math.max(0, 14 - has.size)).map((i, k) => sug(i, k % 5 === 1 && WIDE.has(i))).join('')); named1(); s.hidden = !ul.children.length; }); }
const MINE = {
  html() {
    const n = V.ratings.size, r = Object.keys(V.reviews).length, first = shelves()[0]?.[1], back = first ? first.find(i => IMDB[i]) ?? first[0] : where.get('the-odyssey') ?? 0, more = votes() ? '<section class="row again" hidden><h2 class="wrap"><span class="rh">Did you watch these too?</span></h2><ul class="wrap"></ul></section>' : '';
    const top = inside => `<section class="hero me1" style="${tint(back)}"><div class="art" aria-hidden="true">${stillOf(back)}</div><div class="wrap">${inside}</div></section>`; if (!n) return top(`<h1 class="up">Your shelf is waiting</h1><p class="up">Rate the first film you watched this year and it stands here.</p><p class="acts up"><a class="go main big" href="#">${icon('rewind')}Start rating</a></p>`) + more;
    return `${top(`${V.me.member ? `<p class="up">${badge(true, V.me.position)}</p>` : ''}<h1 class="up">My Rewind</h1><div class="mhead up" data-count><p class="huge"><b data-n="0"></b></p><div><p class="w"></p><p class="lvl">${level(n).name}</p>${goal()}</div></div>${votes() ? `<div class="acts up"><a class="go main big" href="#">${icon('rewind')}Rate more films</a><button type="button" class="go big" data-mine>${r ? `Your reviews (${r})` : 'Write a review'}</button></div>` : ''}`)}<div class="shelves">${shelfHtml()}</div>${more}`;
  },
  wire() {
    named1(); const art1 = screen.querySelector('.me1 .art'); sharpStill(art1.firstElementChild); const best = shelves().flatMap(([, a]) => a).filter(i => WIDE.has(i)).slice(0, 6), i0 = +art1.firstElementChild.dataset.i; if (V.ratings.size) turns(art1, [i0, ...best.filter(i => i !== i0)].map(i => [i])); else known1(art1); counts(); screen.querySelector('[data-mine]')?.addEventListener('click', myReviews); if (votes()) fillAgain(); const box = screen.querySelector('.shelves');
    screen.querySelector('.again')?.addEventListener('click', e => { const li = e.target.closest('li'), a = e.target.closest('a'); if (!li) return; if (e.target.closest('.nope')) { unseen(li.i); guess.told(li.i, false); closeUp(li); return fillAgain(); } if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); show(li.i, true, a.querySelector('.poster')); } }); if (!box) return;
    [...box.children].slice(0, 3).forEach((s, k) => [...s.querySelectorAll('li')].slice(0, 26).forEach((li, j) => play(li, [{opacity: 0, transform: 'translate3d(0,46px,0)'}, {opacity: 1, transform: 'none'}], {duration: 700, delay: 200 + k * 90 + j * 26})));
    box.addEventListener('click', e => { const li = e.target.closest('li'), a = e.target.closest('a'), t = e.target.closest('.tag1'); if (e.target.closest('[data-pen]')) return write(+t.dataset.i); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); if (li && !li.classList.contains('front')) return pull1(li); const s = a.closest('.shelf1'), i = li ? li.i : +t.dataset.i; show(i, true, outOne(s)); });
  }
};

/* ---------- moving between screens ---------- */
const screen = $('screen'), yAt = {}; let placed = null, yHeld = null;   // yHeld: how far down the page was before it was refreshed.
function visit(go) { if (film.open) { openFilm = -1; openWho = ''; pushed = 0; S.film = S.who = ''; film.close(); } if (panel.open) panel.close(); if (S.go === go) return place(); yAt[S.go] = scrollY; S.go = go; try { history.pushState(null, '', hash(S) || location.pathname + location.search); } catch { } place(); }
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#go="],a[data-tab],.mark'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); const go = a.dataset.tab ?? new URLSearchParams(a.hash.slice(1)).get('go') ?? ''; if (go === S.go && !go) scrollTo({top: 0, behavior: still.matches ? 'auto' : 'smooth'}); visit(go); });
// Shows the screen that the address names, or the one that has to come before it.
function place(fresh) {
  let go = SCREENS[S.go] ? S.go : ''; if (V.stage === 'offline' || go === 'join' && (V.me || !votes())) go = ''; else if (go && go !== 'join' && !V.me) { if (votes()) { V.next = go; go = 'join'; } else go = ''; }
  if (go !== S.go) { S.go = go; try { history.replaceState(history.state, '', hash(S) || location.pathname + location.search); } catch { } }
  document.body.dataset.at = go; $('tabs').hidden = !V.me || go === 'join' || go === 'guide'; lamps(); if (go === placed && !fresh) return; const back = placed !== null && !fresh, y0 = yHeld?.go === go ? yHeld.y : placed === go ? scrollY : null; yHeld = null; placed = go; if (go && V.me && guess.stale()) guess.work().then(() => { $('lead').dataset.done = ''; });   // What was rated meanwhile counts when the films come back.
  $('films').hidden = !!go; screen.hidden = !go; $('az').hidden = true;
  if (go) { screen.className = (['guide', 'join', 'mine'].includes(go) ? '' : 'wrap ') + (go === 'mine' ? 'my' : go); screen.innerHTML = SCREENS[go].html(); SCREENS[go].wire?.(); scrollTo(0, go === 'join' || go === 'guide' ? 0 : y0 ?? (back ? yAt[go] || 0 : 0)); rise(screen.querySelectorAll('.up'), 40); }
  else { if (!$('lead').dataset.done || fresh) { lead(); $('lead').dataset.done = 1; } draw(); scrollTo(0, y0 ?? (yAt[''] || 0)); render(true); fetchPosters(); if (back) { play($('lead'), [{opacity: 0}, {opacity: 1}], {duration: 520}); play($('dock'), [{opacity: 0}, {opacity: 1}], {duration: 420}); play($('body'), [{opacity: 0, transform: 'translate3d(0,20px,0)'}, {opacity: 1, transform: 'none'}], {duration: 620, delay: 80}); } }
}
function lamps() { const t = $('tabs'), a = [...t.querySelectorAll('a')], k = a.findIndex(x => x.dataset.tab === S.go); a.forEach((x, j) => j === k ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')); t.style.setProperty('--at', Math.max(0, k)); t.classList.toggle('none', k < 0); }
// After signing in or out, or when voting opens or closes, everything on the page is drawn again.
function dress() { made.clear(); list.replaceChildren(); from = to = -1; document.body.classList.toggle('starry', votes()); $('head').querySelector('.go')?.remove(); if (votes() && !V.me) $('head').insertAdjacentHTML('beforeend', '<a class="go" href="#go=join">Sign in</a>'); $('lead').dataset.done = ''; $('head').querySelector('.count')?.remove(); if (V.me && V.stage !== 'offline') $('head').insertAdjacentHTML('beforeend', countOf('hc')); place(true); if (openFilm >= 0) { film.querySelector('.minebox').innerHTML = mineBox(openFilm); talk(openFilm); } }   // A film may be open already, from a link.
const refresh = () => { document.querySelectorAll('.rate').forEach(paint); counts(); };
const NOBODY = () => ({me: null, ratings: new Map, picks: [], reviews: {}, ids: {}, liked: new Set});
// Takes over what the server, or this device, knows about them. Stars that are still on their way count.
function take(r) {
  const same = r?.person && V.me?.name === r.person.name && V.me?.college === r.person.college; if (V.me && !same) { due.clear(); Object.assign(DK, {now: -1, line: [], past: [], rated: false}); oldRows = []; } if (!r?.person) return Object.assign(V, NOBODY());
  V.me = r.person; V.ratings = new Map(Object.entries(r.ratings)); for (const [s, n] of [...flying, ...due]) n ? V.ratings.set(s, n) : V.ratings.delete(s);
  V.picks = r.picks; V.reviews = r.reviews; V.ids = r.review_ids || {}; V.liked = new Set(r.liked || []);
}
const asNow = () => { const s = o => Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1); return JSON.stringify([V.me && s(V.me), s(Object.fromEntries(V.ratings)), V.picks.map(p => `${p.award} ${p.place} ${p.film} ${p.name || ''}`).sort(), s(V.reviews), [...V.liked].sort()]); };
// Asks the server who is here. Says whether that is any different from what the page shows.
async function mine1() { for (let k = 0; ; k++) { const a = acts, r = await api('me'); if (a !== acts && k < 3) continue; const was = asNow(); take(r); return was !== asNow(); } }
async function think() { if (!V.me) return Promise.race([guess.work(), rest(1500)]); const w = guess.work().then(() => true); if (!await Promise.race([w, rest(3000)])) w.then(() => { if (V.me) dress(); }); }   // On a slow line the screens come first and the suggestions join them.
async function load() { await mine1(); if (V.me) await think(); }

/* ---------- the screens ---------- */
let lit; film.addEventListener('close', () => { if (S.go === 'wrap') { lit?.light(); mile(); } });
const field = (id, label, input, hint = '') => `<div class="field up"><label for="${id}">${label}</label><span class="slot1">${input}<i class="okay" aria-hidden="true">${icon('check')}</i></span><small id="${id}-e" role="alert">${hint}</small></div>`;
// The badge of the club: gold with the position for the board, light for Mancomm, dark for Workcomm.
const badge = (member, post) => { if (!member) return ''; const p = (post || '').replace(/^(work|man)com$/i, '$1comm'), kind = !p ? '' : /^workcomm$/i.test(p) ? 'work' : /^mancomm$/i.test(p) ? 'man' : 'board'; return `<span class="member ${kind}"><img src="assets/logo.webp" alt="" width="13" height="17"><span>${p ? `Naqaab <b>${esc(p)}</b>` : 'Naqaab member'}</span></span>`; };
const wordMark = '<svg class="club" aria-hidden="true"><use href="#m-club"/></svg><svg class="title" aria-hidden="true"><use href="#m-title"/></svg>';
// What people do here, one line for each of the five big pictures (assets/scene0.webp and on).
const DOES = ['Rate every film you watched', 'Pick your winners', 'Write reviews', 'Get your movie wrap', 'Find your Theatre Twin'];
const scene = n => `assets/scene${n}${wide.matches ? '' : '-s'}.webp`;
// The next picture comes in through eight slats, like a shutter. Each slat slides while its part of the picture slides the other way, so the picture itself stands still.
async function shutter(box, src) {
  if (box.dataset.src === src) return; box.dataset.src = src;   // It is already there.
  const m = new Image; m.src = src; await m.decode().catch(() => {}); if (!box.isConnected || box.dataset.src !== src) return; const old = [...box.children], first = !old.length, k8 = wide.matches ? 8 : 6;
  const one = `<div class="sheet"><img src="${src}" alt=""></div>`; if (first || still.matches) { box.innerHTML = one; return; }
  box.insertAdjacentHTML('beforeend', `<div class="sheet">${Array.from({length: k8}, (_, k) => `<i style="left:${k * 100 / k8}%;width:calc(${100 / k8}% + 1px)"><img src="${src}" alt="" style="left:${-k * 100}%;width:${k8 * 100}%"></i>`).join('')}</div>`);
  const sheet = box.lastElementChild, all = [...sheet.children].map((s, k) => { const o = {duration: 1150, delay: k * 62, easing: 'cubic-bezier(.76,0,.18,1)', fill: 'backwards'}, y = k % 2 ? 101 : -101; s.firstChild.animate([{transform: `translate3d(0,${-y}%,0)`}, {transform: 'none'}], o); return s.animate([{transform: `translate3d(0,${y}%,0)`}, {transform: 'none'}], o).finished; });
  await Promise.all(all).catch(() => {}); if (box.isConnected) { sheet.innerHTML = `<img src="${src}" alt="">`; old.forEach(x => x.remove()); }
}
// Runs through the five steps: a line fills up, then the next one comes. Pointing at it or tapping holds it. "alive" ends it when the screen is left.
function steps(bars, ms, go) {
  let at = -1, run; const to = (n, stay) => { run?.cancel(); at = (n + bars.length) % bars.length; bars.forEach((b, k) => { b.classList.toggle('full', k < at); b.classList.toggle('now', k === at); }); go(at); if (still.matches || stay) { bars[at].classList.add('full'); return; }
    run = bars[at].firstChild.animate([{transform: 'scaleX(0)'}, {transform: 'none'}], {duration: ms, fill: 'both'}); run.onfinish = () => { if (bars[0].isConnected) to(at + 1); }; };
  return {to, next: d => to(at + d, true), hold: on => { if (run?.playState !== 'finished') on ? run?.pause() : run?.playState === 'paused' && run.play(); }};
}
const MAIL = /^[a-z0-9]+(?:\.[a-z0-9]+)*(?:\+[a-z0-9._-]{1,40})?@(?:gmail|googlemail)\.com$/, LEARN = /^[a-z0-9]+(?:[._-][a-z0-9]+)*@learner\.manipal\.edu$/;
const PRIVATE1 = 'Use the same email on every device. It is never shown. Your Theatre Twin will see your name and college. You can turn that off later.', PRIVATE2 = 'Use the same email on every device. It is never shown. Naqaab may email MIT students about recruitments. Your Theatre Twin will see your name and college. You can turn that off later.';
// What the guide shows for each step, on top of the picture: a small piece of the site that plays itself.
const avatar = (name, id, c = '') => `<span class="face ava ${c}" style="${shade(name)}">${face(name)}${id ? `<img alt="" src="/api/face?id=${id}">` : ''}</span>`;


const DEMO = [
  [() => `<b class="on1">Project Hail Mary</b><span class="big5">${[100, 100, 100, 100, 50].map(f => `<span><i class="st"></i><i class="st lit" style="--f:${f}%"></i></span>`).join('')}</span>`,
    d => { play(d.querySelector('.on1'), [{opacity: 0, transform: 'translate3d(0,24px,0)'}, {opacity: 1, transform: 'none'}], {delay: 500, duration: 800}); d.querySelectorAll('.lit').forEach((e, k) => play(e, [{opacity: 0, transform: 'scale(.2) rotate(-30deg)'}, {opacity: 1, transform: 'none'}], {duration: 620, delay: 1300 + k * 170, easing: BACK})); }],
  [() => `<span class="podium">${[[2, 62, 1], [1, 86, 0], [3, 50, 2]].map(([p, h, f]) => `<span class="pod" style="height:${h}%"><span><img src="assets/face${f}.webp" alt=""><b>${p}</b></span></span>`).join('')}</span>`,
    d => d.querySelectorAll('.pod>span').forEach((e, k) => play(e, [{transform: 'translate3d(0,103%,0)'}, {transform: 'none'}], {duration: 1300, delay: 620 + [1, 2, 0][k] * 240}))],
  [() => `<span class="said"><span class="by">${avatar(V.me.name, V.me.face)}<span><strong>You</strong>${shows(4.5)}</span></span><span class="quote">${'Watched it twice. Would go again.'.split(' ').map(w => `<span>${w}</span>`).join(' ')}</span><span class="likes">${icon('like')}<span>0</span></span></span>`,
    d => { play(d.firstChild, [{opacity: 0, transform: 'translate3d(0,60px,0)'}, {opacity: 1, transform: 'none'}], {delay: 500, duration: 900}); d.querySelectorAll('.quote span').forEach((e, k) => play(e, [{opacity: 0, transform: 'translate3d(0,.5em,0)'}, {opacity: 1, transform: 'none'}], {delay: 1000 + k * 130}));
      const n = d.querySelector('.likes span'); if (still.matches) n.textContent = 24; else [1, 3, 8, 15, 24].forEach((x, k) => setTimeout(() => { if (n.isConnected) rolls(n, x); }, 2300 + k * 330)); }],
  [() => '<canvas></canvas>', d => wallList().then(on => { if (d.firstChild.isConnected) swirl(d.firstChild, seeds(on, []).map(f => ({...f, own: true, always: true})), {rush: 60}); }, () => {})],
  [() => `<span class="pair2"><span>${avatar(V.me.name, V.me.face)}</span><span><span class="face ava who2"><img class="in" src="assets/logo.webp" alt=""></span></span></span>`,
    d => d.querySelectorAll('.pair2>span').forEach((e, k) => play(e, [{opacity: 0, transform: `translate3d(${k ? 130 : -130}%,0,0) rotate(${k ? 14 : -14}deg)`}, {opacity: 1, transform: 'none'}], {duration: 1700, delay: 600}))]
];
/* ---------- the sign-in: a wall of this year's films, and in front of it a poster with the visitor as the star ---------- */
const metal = document.createElement('canvas').getContext('2d');
// Sets a name in lines that are each as wide as the poster. The sizes are parts of the poster's width, so it fits on every screen.
function playbill(el) {
  const b = el.querySelector('b'), at = el.querySelector('p span'), WIDE = 84, TALL = 97, MOST = 58; let was = null, place1 = null;
  const set = (name, college) => {
    if (college !== place1) { place1 = college; at.textContent = college || 'Your college'; if (college) play(at, [{opacity: 0, transform: 'translate3d(0,60%,0)'}, {opacity: 1, transform: 'none'}], {duration: 620}); }
    const words = (name || 'You').toLocaleUpperCase().split(/\s+/), lines = []; for (const w of words) { const last = lines[lines.length - 1]; last && ([...last].length < 3 || [...w].length < 3 || lines.length > 2) ? lines[lines.length - 1] += ' ' + w : lines.push(w); }
    const all = lines.join('\n'); if (all === was) return; let same = 0; if (was !== null) while (same < all.length && all[same] === was[same]) same++; const first = was === null, fresh = !first && (!name || !same); was = all;
    metal.font = `100px ${getComputedStyle(b).fontFamily}`; const size = lines.map(l => Math.min(MOST, WIDE * 100 / Math.max(1, metal.measureText(l).width))), k = Math.min(1, TALL / size.reduce((a, x) => a + x, 0)); while (b.children.length > lines.length) b.lastChild.remove(); let n = 0;
    lines.forEach((l, j) => { const row = b.children[j] || b.appendChild(document.createElement('span')); row.style.fontSize = `${(size[j] * k).toFixed(2)}cqw`; const from = n; n += l.length + 1; const latin = /^[\p{Script=Latin}\p{N}\p{P}\s]*$/u.test(l); row.className = latin ? '' : 'other'; row.innerHTML = (latin ? [...l.normalize('NFC')] : [l]).map(c => `<i>${c === ' ' ? '&nbsp;' : esc(c)}</i>`).join(''); let x = from, turn = 0; for (const i of row.children) { if (!first && x >= same || fresh) play(i, [{transform: 'translate3d(0,102%,0)'}, {transform: 'none'}], {duration: 620, delay: turn++ * 28}); x++; } });
  };
  document.fonts?.load('100px "Naqaab Anton"').then(() => { const x = was; if (x !== null && el.isConnected) { was = null; set(x === 'YOU' ? '' : x.replace(/\n/g, ' '), place1); } }, () => {}); return set;
}
// Posters in columns that drift up and down without end. They are our own copies (pipeline/wall.py), bigger than they are shown, so they are there at once and sharp.
function foyer(box) {
  const wall = box.querySelector('.wall1'), stand = box.querySelector('.stand'), dusk = box.querySelector('.dusk'); let pool = [], shape = '', entered = false;
  const build = () => {
    const w = wall.clientWidth, h = wall.clientHeight; if (!w || !pool.length) return; const cols = Math.max(4, Math.min(7, Math.round(w / 165))), one = w / cols, per = Math.min(9, Math.ceil(h / (one * 1.5)) + 1), now = cols + ' ' + per; if (now === shape) return; shape = now;
    wall.innerHTML = Array.from({length: cols}, (_, c) => { const set = Array.from({length: per}, (_, k) => pool[(k * cols + c) % pool.length]).map(i => `<li><span class="poster" style="${tint(i)}"><img alt="" decoding="async" src="${ownArt(i, '-p')}"></span></li>`).join(''); return `<div><ul style="animation-duration:${Math.round(per * one * 1.5 / (11 + c * 7 % 5))}s">${set}${set}</ul></div>`; }).join('');
    wall.querySelectorAll('img').forEach(m => m.complete && m.naturalWidth ? m.classList.add('in') : m.addEventListener('load', () => m.classList.add('in', 'soft'), {once: true}));
  };
  const ready = wallList().catch(() => []).then(on => { pool = on.filter(i => OWN.has(i)).slice(0, 42); if (!pool.length) pool = D.own.slice(0, 42); build(); }), o = new ResizeObserver(() => box.isConnected ? build() : o.disconnect()); o.observe(box);
  // The poster turns a little towards the mouse, and the wall moves the other way.
  let x = 0, y = 0, tx = 0, ty = 0, run = 0; const step = () => { x += (tx - x) * .09; y += (ty - y) * .09; stand.style.transform = `perspective(1100px) rotateY(${(x * 9).toFixed(2)}deg) rotateX(${(-y * 7).toFixed(2)}deg)`; wall.style.transform = `translate3d(${(-x * 14).toFixed(1)}px,${(-y * 14).toFixed(1)}px,0)`; run = box.isConnected && Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(step) : 0; };
  if (mouse.matches && !still.matches) screen.querySelector('.form').parentNode.onpointermove = e => { if (!box.isConnected) return; const r = box.getBoundingClientRect(); tx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)); ty = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1)); run ||= requestAnimationFrame(step); };
  return {
    on: () => box.isConnected, light: k => { dusk.style.opacity = .66 - .46 * k; },
    async enter() { if (entered) return; entered = true; play(stand.firstChild, [{opacity: 0, transform: 'translate3d(0,70px,0) scale(.9)'}, {opacity: 1, transform: 'none'}], {duration: 1200, delay: 420}); await ready; [...wall.children].forEach((c, k) => play(c, [{opacity: 0, transform: `translate3d(0,${k % 2 ? -22 : 22}%,0)`}, {opacity: 1, transform: 'none'}], {duration: 1500, delay: k * 80})); },
    // Signed in: the poster comes forward and the lights go down.
    async leave(form) { if (still.matches || !box.isConnected) return; const o = {duration: 620, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards'}; form.animate([{opacity: 1}, {opacity: 0}], {...o, duration: 300}); dusk.animate([{opacity: getComputedStyle(dusk).opacity}, {opacity: 1}], o); await stand.firstChild.animate([{transform: 'none', opacity: 1, offset: 0}, {opacity: 1, offset: .45}, {transform: 'scale(1.35)', opacity: 0, offset: 1}], o).finished.catch(() => {}); }
  };
}
const SCREENS = {
  mine: MINE,
  join: {
    html: () => `<div class="show foyer" aria-hidden="true"><div class="wall1"></div><i class="dusk"></i><div class="stand"><div class="bill1"><div class="club1">${wordMark}</div><div class="star1"><small>Starring</small><b></b></div><p><span></span><span>2026</span></p></div></div></div><form class="form" novalidate autocomplete="on"><h1 class="up">Who is watching?</h1><p class="soft up lede">Rate this year's films, pick your winners and get your own movie wrap.</p><p class="alert" role="alert" hidden></p>
      ${field('name', 'Name', '<input id="name" name="name" autocomplete="name" maxlength="60" placeholder="Your full name">')}${field('email', 'Gmail or learner ID', '<input id="email" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="120" placeholder="you@gmail.com"><button type="button" class="suffix" hidden></button>')}
      ${field('college', 'College', `<button type="button" class="pick1" id="college" name="college" value="" aria-haspopup="dialog"><span>Choose your college</span>${icon('down')}</button><input type="hidden" name="otherCollege">`)}
      <div class="more2" hidden><fieldset class="field"><legend>Year of study</legend><div class="chips" id="year">${V.status.years.map(y => `<button type="button" data-year="${esc(y)}" aria-pressed="false">${esc(y)}</button>`).join('')}</div><small id="year-e" role="alert"></small></fieldset>${field('branch', 'Branch', '<input id="branch" name="branch" maxlength="60" placeholder="Computer Science">')}</div>
      <div class="more3" hidden>${field('pin', 'Your PIN', '<input id="pin" name="pin" class="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4 digits">', '')}</div>
      <div class="field up"><button class="go main big">Continue</button></div><p class="soft up fine" id="fine">${PRIVATE1}</p><p class="up turns"><button type="button" class="link" id="again">I have been here before</button><a class="link" href="#">Just look at the films</a></p></form>`,
    wire() {
      const f = screen.querySelector('form'), bad = (id, text) => { const e = $(id + '-e'); e.textContent = text; $(id)?.toggleAttribute('data-bad', !!text); $(id)?.setAttribute('aria-describedby', id + '-e'); return !!text; }; let year = '';
      const bill = playbill(screen.querySelector('.bill1')), wall = foyer(screen.querySelector('.foyer')), done = {}, first = [f.querySelector('h1').textContent, f.querySelector('.lede').textContent, $('fine').textContent]; let back = false; const go1 = f.querySelector('.go.main'), chip = f.querySelector('.suffix'), v = k => f[k].value.trim();
      // Every answer that is right gets a tick, and the films behind the poster get brighter with it.
      const tell = () => {
        const mail = v('email').toLowerCase(), mit = v('college') === V.status.mit, now = {name: v('name').length > 1, email: MAIL.test(mail) || LEARN.test(mail), college: !!v('college'), ...(mit && {year: !!year}), ...(mit && !back && {branch: v('branch').length > 1})}, all = Object.values(now); bill(v('name'), v('college') ? f.college.firstChild.textContent : '');
        for (const k in now) if (k !== 'year' && !!done[k] !== now[k]) { done[k] = now[k]; const box = $(k).closest('.field'); box.classList.toggle('good', now[k]); if (now[k]) play(box.querySelector('.okay'), [{opacity: 0, transform: 'scale(.3)'}, {opacity: 1, transform: 'none'}], {duration: 420, easing: BACK}); }
        wall.light(all.filter(Boolean).length / all.length); const [box, host = ''] = mail.split('@'), end = /(mit|mpl|mlr|blr)\w*\d/.test(box) || host && 'learner'.startsWith(host[0]) ? '@learner.manipal.edu' : '@gmail.com'; chip.hidden = box.length < 3 || now.email || !end.startsWith('@' + host); chip.textContent = end;
      };
      chip.addEventListener('click', () => { f.email.value = v('email').split('@')[0] + chip.textContent; bad('email', ''); tell(); f.college.focus({preventScroll: true}); });
      opening.revealed.then(() => { if (!wall.on()) return; wall.enter(); if (opening.kind !== 'none') rise(screen.querySelectorAll('.form>.up'), 250, 60); }); tell();
      // For someone who has an account: only what is needed to find it, and never a new one.
      const turn = on => {
        if (on === back) return; back = on; if (!on) pinned(false); const mit = v('college') === V.status.mit; f.querySelector('h1').textContent = on ? 'Welcome back' : first[0]; f.querySelector('.lede').textContent = on ? 'Enter the same details as the first time.' : first[1];
        $('fine').textContent = on ? 'Your ratings, picks and reviews come with you.' : mit ? PRIVATE2 : PRIVATE1; $('again').textContent = on ? 'I am new here' : 'I have been here before'; f.querySelector('.go.main').textContent = on ? 'Sign in' : 'Continue'; f.querySelector('.alert').hidden = true; for (const id of ['name', 'email', 'college', 'year', 'branch']) bad(id, '');
        $('branch').closest('.field').hidden = on; rise([f.querySelector('h1'), f.querySelector('.lede')], 0, 60); tell();
      };
      $('again').addEventListener('click', () => { turn(!back); f.scrollIntoView({block: 'nearest', behavior: still.matches ? 'auto' : 'smooth'}); });
      const pinned = on => { open(f.querySelector('.more3'), on); if (!on) { f.pin.value = ''; bad('pin', ''); } }, open = (el, on) => { if (el.hidden === !on) return; el.hidden = !on; if (on) rise(el.children, 0, 60); };
      f.college.addEventListener('click', () => pickCollege((c, name) => {
        const b = f.college, mit = c === V.status.mit; b.value = c; f.otherCollege.value = c === 'other' ? name : ''; b.classList.add('set'); b.firstChild.textContent = shortCollege(name); bad('college', ''); tell(); open(f.querySelector('.more2'), mit); if (!back) $('fine').textContent = mit ? PRIVATE2 : PRIVATE1;
      }));
      f.querySelector('.chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; year = b.dataset.year; bad('year', ''); tell(); f.querySelectorAll('[data-year]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
      f.addEventListener('input', e => { if (e.target.id) bad(e.target.id, ''); if (e.target === f.pin) { f.pin.value = f.pin.value.replace(/\D/g, ''); if (f.pin.value.length === 4 && !go1.disabled) f.requestSubmit(); } else if (e.target === f.email) pinned(false); tell(); });
      f.addEventListener('submit', async e => {
        e.preventDefault(); const mail = v('email').toLowerCase(), mit = v('college') === V.status.mit, box = f.querySelector('.alert'), go = f.querySelector('.go.main'); box.hidden = true;
        const wrong = [bad('name', v('name').length < 2 ? 'Enter your name.' : ''), bad('email', MAIL.test(mail) || LEARN.test(mail) ? '' : /@/.test(mail) && !/@(gmail|learner)/.test(mail) ? 'Use your Gmail, or your learner ID ending in @learner.manipal.edu.' : 'Enter your Gmail (…@gmail.com) or your learner ID (…@learner.manipal.edu).'), bad('college', v('college') ? '' : 'Choose your college.'), bad('year', mit && !year ? 'Choose your year of study.' : ''), bad('branch', mit && !back && v('branch').length < 2 ? 'Enter your branch.' : ''), bad('pin', !f.querySelector('.more3').hidden && v('pin').length < 4 ? 'Enter your 4-digit PIN.' : '')].includes(true);
        if (wrong) { play(go, [{transform: 'none'}, {transform: 'translate3d(-7px,0,0)'}, {transform: 'translate3d(6px,0,0)'}, {transform: 'translate3d(-3px,0,0)'}, {transform: 'none'}], {duration: 360, easing: 'ease-out'}); return f.querySelector('[data-bad]:not(#year),.field:has(#year-e:not(:empty)) button')?.focus(); }
        go.disabled = true; go.textContent = 'One moment';
        try {
          const asked = !f.querySelector('.more3').hidden, {back: known, pin: needs} = await api('join', {back, name: v('name'), email: mail, college: v('college'), otherCollege: v('otherCollege'), year, branch: v('branch'), ...(asked && {pin: v('pin')})});
          if (needs) { turn(true); pinned(true); f.querySelector('.lede').textContent = 'One more thing: the PIN you set.'; go.disabled = false; go.textContent = 'Sign in'; f.pin.focus(); return f.querySelector('.more3').scrollIntoView({block: 'center', behavior: still.matches ? 'auto' : 'smooth'}); }
          await load(); remember();
          if (V.wish) { for (const [s, n] of V.wish) { V.ratings.set(s, n); due.set(s, n); } V.wish = null; send(50); }
          await wall.leave(f); const next = V.next, seen = V.back; V.next = V.back = ''; S.go = known ? next === 'film' ? '' : next : 'guide'; try { history.replaceState(null, '', hash(S) || location.pathname); } catch { } dress(); if (known) { const n = V.ratings.size; toast(`Welcome back, ${V.me.name.split(' ')[0]}.${n > 1 ? ` Your ${n} films are here.` : ''}`); if (seen) show(where.get(seen), true); }
        } catch (x) { if (x.status === 403 && !f.querySelector('.more3').hidden) { go.disabled = false; go.textContent = 'Sign in'; f.pin.value = ''; bad('pin', `${x.message} Forgot it? Change it on a device where you are signed in, or ask the Naqaab team.`); return f.pin.focus(); } if (x.status === 409) turn(true); go.disabled = false; go.textContent = back ? 'Sign in' : 'Continue'; box.textContent = x.message; box.hidden = false; play(box, [{opacity: 0, transform: 'translate3d(0,-8px,0)'}, {opacity: 1, transform: 'none'}], {duration: 380}); if (x.status === 409) for (const k of ['name', 'college', 'year']) $(k).toggleAttribute('data-bad', true); if (x.status === 404) $('email').toggleAttribute('data-bad', true); box.scrollIntoView({block: 'center', behavior: still.matches ? 'auto' : 'smooth'}); }
      });
    }
  },
  guide: {
    html() {
      const say = ['Tap the stars on every film you saw this year. Tap the same star again for a half.', 'Your top 3, best actor, best actress and more.', prizes() ? 'The best reviews win. Everyone can read them.' : 'Say what you thought. Everyone can read it and like it.', 'What is in it stays a secret for now.', 'Somebody here has the same taste as you.'];
      return `<div class="show" aria-hidden="true"><div class="slats"></div><div class="demo"></div></div><div class="told"><h1 class="up">Welcome, ${esc(V.me.name.split(' ')[0])}</h1><ol class="up">${DOES.map((h, k) => `<li><span class="bar"><i></i></span><button type="button"><strong>${h}${k === 2 && prizes() ? ', win rewards' : ''}</strong><span>${say[k]}</span></button></li>`).join('')}</ol><p class="up"><a class="go main big" href="#">${votes() ? `${icon('rewind')}Start rating` : 'Look at the films'}</a></p></div>`;
    },
    // Plays through the five steps. A tap on a step shows it and stays there. On the picture, a tap goes on and holding it down waits.
    wire() {
      const all = [...screen.querySelectorAll('li')], box = screen.querySelector('.slats'), demo = screen.querySelector('.demo'), stage = screen.querySelector('.show'); let now = -1, down = 0;
      const run = steps(all.map(l => l.firstChild), 5600, n => {
        if (n === now) return; now = n; all.forEach((l, k) => { l.classList.toggle('now', k === n); k === n ? l.lastChild.setAttribute('aria-current', 'step') : l.lastChild.removeAttribute('aria-current'); }); shutter(box, scene(n));
        for (const d of demo.children) { const a = still.matches ? null : d.animate([{opacity: 1}, {opacity: 0}], {duration: 380, fill: 'forwards'}); a ? a.onfinish = () => d.remove() : d.remove(); }
        demo.insertAdjacentHTML('beforeend', `<div class="d d${n}">${DEMO[n][0]()}</div>`); DEMO[n][1](demo.lastElementChild);
      });
      run.to(0); all.forEach((l, k) => l.lastChild.addEventListener('click', () => run.to(k, true))); for (const n of [1, 2, 3, 4]) setTimeout(() => { new Image().src = scene(n); }, 900 * n);
      stage.addEventListener('pointerdown', e => { down = e.timeStamp; run.hold(true); }); stage.addEventListener('pointercancel', () => run.hold(false));
      stage.addEventListener('pointerup', e => { if (e.timeStamp - down > 350) return run.hold(false); const r = stage.getBoundingClientRect(); run.next(e.clientX - r.left < r.width * .3 ? -1 : 1); });
    }
  },
  awards: {
    html() {
      const at = (a, p = 1) => V.picks.find(x => x.award === a && x.place === p), pic = i => frame(i, `<img class="in" alt="" src="${esc(art(i))}">`), can = votes() ? '' : ' disabled', none = votes() ? 'Choose' : 'No pick', plus = votes() ? icon('plus') : '', [top, ...rest] = V.status.awards, SUB = {rewind: 'The film you would rewind and watch again'};
      const slot = n => { const i = where.get(at(top.id, n)?.film); return `<li><button type="button" class="slot" data-award="${top.id}" data-place="${n}"${can} aria-label="Number ${n}: ${i >= 0 ? esc(T[i]) : votes() ? 'choose a film' : 'no pick'}">${i >= 0 ? pic(i) : `<span class="poster empty">${plus}</span>`}<b>${n}</b><span class="name">${i >= 0 ? esc(T[i]) : none}</span></button></li>`; };
      const line = a => { const p = at(a.id), i = p ? where.get(p.film) : -1; return `<li class="up"><button type="button" class="award" data-award="${a.id}" data-place="1"${can}>${i >= 0 ? pic(i) : `<span class="poster empty">${plus}</span>`}<span><small>${esc(a.label)}</small><strong>${p ? esc(p.name || T[i] || p.film) : none}</strong><small>${p?.name ? esc(T[i]) : SUB[a.id] || ''}</small></span>${votes() ? icon('right') : ''}</button></li>`; };
      return `<div class="two"><div><h1 class="up">Your awards</h1><p class="up soft">${votes() ? 'Skip any you are not sure about. You can change your picks until voting closes. Results are coming soon.' : 'Voting has closed. These are the picks we counted.'}</p><h2 class="up">${esc(top.label)}</h2><ol class="tops up">${[1, 2, 3].slice(0, top.places).map(slot).join('')}</ol></div><div><ul class="awards">${rest.map(line).join('')}</ul><p class="saved up" role="status">${V.picks.length && votes() ? `${icon('check')}All picks are saved` : ''}</p></div></div>`;
    },
    wire() { screen.querySelector('.two').addEventListener('click', e => { const b = e.target.closest('[data-award]'); if (b) choose(V.status.awards.find(a => a.id === b.dataset.award), +b.dataset.place); }); }
  },
  // Nothing is told yet. Every film they rated is in colour, all others are grey until they rate them. A film can be touched to do just that.
  wrap: {
    html: () => `<div class="wind"><canvas aria-hidden="true"></canvas><div class="secret">${countOf('up')}<h1 class="up">${votes() ? 'Bring your year to colour' : 'Your wrap is coming soon'}</h1><p class="up">${votes() ? 'Every film you rate lights up in here. Tap a grey one you watched. The finished wrap is coming soon.' : 'These are the films you gave to it.'}</p><p class="up gold">And somebody here has the same taste as you.</p>${votes() ? `<p class="up"><a class="go main big" href="#">${icon('rewind')}Rate more films</a></p>` : ''}</div></div>`,
    wire() {
      const c = screen.querySelector('canvas'), mine = [...V.ratings].sort((a, b) => b[1] - a[1]).map(([x]) => where.get(x)).filter(i => i >= 0);
      wallList().then(on => { if (c.isConnected) lit = swirl(c, seeds(on, mine), {eye: wide.matches ? [.68, .46] : [.5, .34], tap: i => show(i, true)}); }, () => {});
    }
  },
  you: {
    html() {
      const m = V.me, n = Object.keys(V.reviews).length, line = (a, b, go) => `<li><button type="button" data-line="${go}"><span>${a}</span><span class="soft">${b}</span>${icon('right')}</button></li>`;
      return `<div class="mine1"><div class="card1 up"><label class="mug">${avatar(m.name, m.face)}<input type="file" accept="image/*" class="sr"><i>${icon('camera')}</i><span class="sr">${m.face ? 'Change' : 'Add'} your picture</span></label><div><h1>${esc(m.name)}</h1><p class="tagsof">${badge(m.member, m.position)}${uni(m.college)}</p>${m.face ? '<button type="button" class="link soft" data-line="noface">Remove picture</button>' : ''}</div></div><ul class="lines up">${line('Films watched', V.ratings.size, 'mine')}${line('Awards', `${new Set(V.picks.map(p => p.award)).size} of ${V.status.awards.length}`, 'awards')}${line('Reviews', n, 'reviews')}${votes() ? line('Bring films from Letterboxd', '', 'letterboxd') : ''}${line('How it works', '', 'guide')}${line('PIN for new devices', m.pin ? 'On' : 'Off', 'pin')}<li class="twin"><span id="tw">Let my Theatre Twin see my name</span><button type="button" class="switch" role="switch" aria-checked="${!!m.twin_ok}" aria-labelledby="tw"><i></i></button></li></ul>${m.member ? '<p class="up soft">As a Naqaab member, your awards count 1.5 times.</p>' : ''}<div class="line up"><button type="button" class="go" data-line="out">Sign out</button></div>${votes() ? '<p class="up"><button type="button" class="link danger" data-line="forget">Delete me and all my votes</button></p>' : ''}</div>`;
    },
    wire() {
      screen.querySelector('.mug input').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) crop(f); });
      screen.querySelector('.switch').addEventListener('click', async e => { const b = e.currentTarget, on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on); try { await api('twin', {ok: on}); V.me.twin_ok = on; } catch (x) { b.setAttribute('aria-checked', !on); toast(x.message); } });
      screen.querySelector('.mine1').addEventListener('click', e => { const k = e.target.closest('[data-line]')?.dataset.line; if (!k) return; if (k === 'awards' || k === 'guide' || k === 'mine') visit(k); else if (k === 'noface') busy(e.target.closest('button'), 'Removing', async () => { await api('face', {picture: ''}); V.me.face = null; place(true); }); else if (k === 'reviews') myReviews(); else if (k === 'letterboxd') DO.letterboxd(); else if (k === 'pin') myPin(); else if (k === 'out') signOut(); else forget(); });
    }
  }
};
async function signOut() { await flush(); try { await api('signout', {}); } catch (e) { return toast(e.message); } leaveMe('Signed out'); }
function leaveMe(words) { for (const k of ['rewind-drafts', 'rewind-miles', 'rewind-unseen', KEPT]) keep.set(k, null); skipped = new Set; oldRows = []; Object.assign(V, NOBODY(), {wish: null, next: ''}); due.clear(); S = {...S, go: ''}; Object.assign(DK, {now: -1, line: [], past: [], rated: false}); moving.clear(); yAt[''] = 0; try { history.replaceState(null, '', location.pathname); } catch { } dress(); toast(words); }

/* ---------- small windows ---------- */
function ask2(title, html, wire) { panel.innerHTML = `${CLOSE}<div class="panel"><h2 id="pt">${title}</h2>${html}</div>`; panel.scrollTop = 0; const was = panel.open; pop(); rise(panel.querySelector('.panel').children, was ? 0 : 60, 40, 14); wire?.(panel.querySelector('.panel')); }
const busy = async (b, words, work) => { const t = b.innerHTML; b.disabled = true; b.textContent = words; try { return await work(); } catch (e) { toast(e.message); if (e.status === 401) { panel.close(); visit('join'); } } finally { b.disabled = false; b.innerHTML = t; } };
// Only for those who want one. It is asked for when they sign in on another device, never here.
const myPin = () => ask2(V.me.pin ? 'Your PIN is on' : 'Add a PIN', `<p>${V.me.pin ? 'You need it when you sign in on another device. Enter a new one to change it.' : 'Optional. You will need it when you sign in on another device, so nobody else can get in as you.'}</p><form novalidate>${field('newpin', V.me.pin ? 'New PIN' : 'PIN', '<input id="newpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4 digits">')}<p class="soft fine">If you forget it, you can change it here.</p><div class="acts">${V.me.pin ? '<button type="button" class="go" data-off>Turn it off</button>' : ''}<button class="go main">${V.me.pin ? 'Change PIN' : 'Save PIN'}</button></div></form>`, p => {
  const f = p.querySelector('form'), q = $('newpin'), bad = t => { $('newpin-e').textContent = t; q.toggleAttribute('data-bad', !!t); }, put = (b, pin, words) => busy(b, 'Saving', async () => { try { V.me.pin = (await api('pin', {pin})).pin; } catch (e) { if (e.status !== 400) throw e; bad(e.message); return q.focus(); } remember(); shut(panel); place(true); toast(words); });
  q.addEventListener('input', () => { q.value = q.value.replace(/\D/g, ''); bad(''); }); f.addEventListener('submit', e => { e.preventDefault(); if (q.value.length < 4) { bad('Enter 4 digits.'); return q.focus(); } put(f.querySelector('.main'), q.value, 'Your PIN is on'); });
  f.querySelector('[data-off]')?.addEventListener('click', e => put(e.currentTarget, '', 'Your PIN is off')); if (wide.matches) q.focus();
});
const forget = () => ask2('Delete everything?', '<p>Your name, stars, awards and reviews will be gone. This can\'t be undone.</p><div class="acts"><button type="button" class="go" data-shut>Keep them</button><button type="button" class="go bad">Delete it all</button></div>', p => p.querySelector('.bad').addEventListener('click', e => busy(e.currentTarget, 'Deleting', async () => { due.clear(); await api('forget', {}); panel.close(); leaveMe('Everything of yours is deleted'); })));
const mini = i => `<span class="mini">${frame(i, `<img class="in" alt="" src="${esc(art(i))}">`)}</span>`;
function myReviews() {
  const a = Object.keys(V.reviews).map(s => where.get(s)).filter(i => i >= 0);
  ask2('Your reviews', `${a.length ? `<ul class="rowsof">${a.map(i => `<li><button type="button" data-i="${i}">${mini(i)}<span><strong>${esc(T[i])}</strong><small>${esc(V.reviews[slug(i)].slice(0, 90))}</small></span></button></li>`).join('')}</ul>` : '<p>You have not written one yet. Pick a film you watched and say what you thought.</p>'}${votes() ? '<div class="acts"><button type="button" class="go main" data-new>Write a review</button></div>' : ''}`, p => p.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { panel.close(); show(+b.dataset.i, true); } else if (e.target.closest('[data-new]')) ask2('Which film?', FIND, q => finder(q, '', write)); }));
}
// A profile picture: the square part to keep is chosen here, and only that part, 256 pixels wide, is sent.
async function crop(file) {
  const m = new Image, url = m.src = URL.createObjectURL(file); try { await m.decode(); } catch { URL.revokeObjectURL(url); return toast('That picture could not be opened. Try a JPEG or a PNG.'); }
  ask2('Your picture', '<div class="crop"><canvas width="512" height="512"></canvas></div><label class="zoom"><span class="sr">Size</span><input type="range" min="1" max="4" step=".01" value="1"></label><p class="soft">Move it until it fits. It shows on your profile and next to your reviews.</p><div class="acts"><button type="button" class="go" data-shut>Cancel</button><button type="button" class="go main">Use this picture</button></div>', p => {
    const c = p.querySelector('canvas'), x = c.getContext('2d'), range = p.querySelector('input'), fit = 512 / Math.min(m.naturalWidth, m.naturalHeight), down = new Map; let z = 1, cx = m.naturalWidth / 2, cy = Math.min(m.naturalHeight / 2, m.naturalWidth * .6);
    const put = (x, k, w) => { const h = w / (fit * z * k) / 2; cx = Math.max(h, Math.min(m.naturalWidth - h, cx)); cy = Math.max(h, Math.min(m.naturalHeight - h, cy)); x.imageSmoothingQuality = 'high'; x.drawImage(m, cx - h, cy - h, 2 * h, 2 * h, 0, 0, w, w); }, draw = () => put(x, 1, 512), size = n => { z = Math.max(1, Math.min(4, n)); range.value = z; draw(); };
    draw(); range.addEventListener('input', () => size(+range.value)); c.addEventListener('wheel', e => { e.preventDefault(); size(z * Math.exp(-e.deltaY / 500)); }, {passive: false});
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); down.set(e.pointerId, [e.clientX, e.clientY]); });
    c.addEventListener('pointermove', e => { const was = down.get(e.pointerId); if (!was) return; const gap = () => { const [a, b] = [...down.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, k = 512 / c.clientWidth / (fit * z) / down.size, g0 = down.size > 1 && gap(); down.set(e.pointerId, [e.clientX, e.clientY]); cx -= (e.clientX - was[0]) * k; cy -= (e.clientY - was[1]) * k; g0 ? size(z * gap() / g0) : draw(); });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => down.delete(e.pointerId));
    p.querySelector('.main').addEventListener('click', e => busy(e.currentTarget, 'Saving', async () => {
      const o = document.createElement('canvas'); o.width = o.height = 256; put(o.getContext('2d'), .5, 256); let q = .88, s; do s = o.toDataURL('image/jpeg', q).split(',')[1]; while (s.length > 78000 && (q -= .12) > .2);
      V.me.face = (await api('face', {picture: s})).face; shut(panel); if (S.go === 'you') place(true); toast('Looking good');
    }));
  }); panel.addEventListener('close', () => URL.revokeObjectURL(url), {once: true});
}

/* ---------- choosing a college ---------- */
// Old names and short forms of the cities, so "Bangalore" and "Trichy" find something too.
const ALSO = {bengaluru: 'bangalore blr', mumbai: 'bombay', bombay: 'mumbai', chennai: 'madras', madras: 'chennai', kolkata: 'calcutta', mangaluru: 'mangalore', mangalore: 'mangaluru', mysuru: 'mysore', visakhapatnam: 'vizag', tiruchirappalli: 'trichy', thiruvananthapuram: 'trivandrum', prayagraj: 'allahabad', gurugram: 'gurgaon', hubballi: 'hubli', kochi: 'cochin', kattankulathur: 'ktr', tirupati: 'andhra'};
// The colleges of Manipal come first, and "Other college" leads to the rest of India, where a name that is not there can be typed.
function pickCollege(tap) {
  const all = V.status.colleges.map(c => { const s = shortCollege(c.name), f = fold(`${s} ${c.name}`).replace(/[.,()-]/g, ' '); return {...c, s, f: ` ${f} ${f.split(' ').map(w => ALSO[w] || '').join(' ')}`, k: fold(s)}; }), row = c => `<li><button type="button" data-c="${esc(c.id)}"><span class="uni">${esc(c.s)}</span><span>${esc(c.name.replace(/ \([^()]+\).*$/, ''))}</span></button></li>`;
  const done = (id, name) => { shut(panel); tap(id, name); }, taps = ul => ul.addEventListener('click', e => { const b = e.target.closest('[data-c]'), c = b && all.find(x => x.id === b.dataset.c); if (c) done(c.id, c.name); });
  const near = () => ask2('Your college', `<ul class="rowsof unis">${all.filter(c => c.mahe).map(row).join('')}</ul><div class="foot1"><button type="button" class="go">Other college${icon('right')}</button></div>`, p => { taps(p.querySelector('ul')); p.querySelector('.foot1 .go').addEventListener('click', far); });
  const far = () => ask2('Other college', '<div class="find"><svg aria-hidden="true"><use href="#i-search"/></svg><label class="sr" for="cq">Search your college or type its name</label><input id="cq" type="search" maxlength="100" placeholder="Search or type your college" autocomplete="off" spellcheck="false" enterkeyhint="search"></div><button type="button" class="link back1">Manipal colleges</button><ul class="rowsof unis" aria-live="polite"></ul>', p => {
    const q = p.querySelector('input'), ul = p.querySelector('ul'), typed = () => q.value.trim().replace(/\s+/g, ' '), rest = all.filter(c => !c.mahe), fillIn = () => {
      const t = typed(), f = fold(t).replace(/[.,()-]/g, ' ').trim(), words = f.split(/\s+/); if (!f) { ul.innerHTML = rest.map(row).join(''); return; }
      const hits = all.filter(c => words.every(w => c.f.includes(' ' + w))).sort((a, b) => b.k.startsWith(f) - a.k.startsWith(f)); ul.innerHTML = hits.map(row).join('') + (t.length > 1 && !hits.some(c => c.k === f) ? `<li><button type="button" data-own><span>${hits.length ? 'Not here? ' : ''}Use <b>${esc(t)}</b></span></button></li>` : '');
    };
    fillIn(); taps(ul); if (wide.matches) q.focus(); q.addEventListener('input', () => { fillIn(); panel.scrollTop = 0; }); q.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (q.value.trim()) ul.querySelector('button')?.click(); } });
    ul.addEventListener('click', e => { if (e.target.closest('[data-own]')) done('other', typed()); }); p.querySelector('.back1').addEventListener('click', near);
  });
  near();
}

/* ---------- choosing for an award ---------- */
async function hunt(q) {
  let r = search(q); for (let k = 0; k < 2 && want.size; k++) { await Promise.all([...want].map(f => extra(f).catch(() => {}))); asked = crowdOf = null; r = search(q); }
  const a = r ? order('known').filter(i => r.score[i] && out(i)).sort((x, y) => r.score[y] - r.score[x]).slice(0, 24) : []; asked = crowdOf = null; return a;
}
// A search box with the person's best films under it, to pick one from.
const FIND = '<div class="find"><svg aria-hidden="true"><use href="#i-search"/></svg><label class="sr" for="pq">Search all films</label><input id="pq" type="search" placeholder="Search all films" autocomplete="off" spellcheck="false" enterkeyhint="search"></div><h3></h3><ul class="grid3"></ul>';
function finder(p, now, tap) {
  const grid = p.querySelector('ul'), h = p.querySelector('h3'), fillIn = (a, t) => { h.textContent = t; grid.innerHTML = a.map(i => `<li><button type="button" data-i="${i}" aria-pressed="${now === slug(i)}">${frame(i, `<img class="in" alt="" loading="lazy" src="${esc(art(i))}">`)}<span class="name">${esc(T[i])}</span>${V.ratings.has(slug(i)) ? shows(V.ratings.get(slug(i))) : ''}</button></li>`).join(''); };
  const mine = [...V.ratings].sort((x, y) => y[1] - x[1] || where.get(x[0]) - where.get(y[0])).map(x => where.get(x[0])).filter(i => i >= 0).slice(0, 24), start = () => mine.length ? fillIn(mine, 'The films you rated highest') : fillIn(guess.order().filter(i => IMG[i] && out(i)).slice(0, 24), 'Films many people watched');
  start(); const q = p.querySelector('input'); q.addEventListener('input', async () => { const t = q.value.trim(); if (!t) return start(); const r = await hunt(t); if (q.isConnected && q.value.trim() === t) fillIn(r, r.length ? 'Films found' : 'No film found. Films that are not out yet can\'t be picked.'); });
  grid.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; b.setAttribute('aria-pressed', 'true'); tap(+b.dataset.i); });
}
const NEEDS = {actor: [0], director: [1], writer: [2, 3], music: [4]};
function choose(a, place) {
  const now = V.picks.find(p => p.award === a.id && p.place === place), person1 = a.needs !== 'film', title = a.places > 1 ? `Your number ${place} film` : esc(a.label);
  const pickFilm = () => ask2(title, `${person1 ? '<p>First, which film was it in?</p>' : ''}${FIND}${now ? '<button type="button" class="link" data-none>Leave this one empty</button>' : ''}`, p => { finder(p, now?.film, i => person1 ? pickPerson(i) : done2({award: a.id, place, film: slug(i), name: ''})); p.querySelector('[data-none]')?.addEventListener('click', () => done2(null)); });
  const pickPerson = async i => {
    const c = await crew(i).catch(() => null); if (!c) return toast('The cast could not be loaded. Try again.');
    const all = NEEDS[a.needs].flatMap(k => c[k] || []).map(person).filter((x, k, l) => l.findIndex(y => y.name === x.name) === k), few = all.slice(0, 8);
    const line = x => `<li><button type="button" data-name="${esc(x.name)}" aria-pressed="${now?.film === slug(i) && now.name === x.name}"><span class="face" style="${shade(x.name)}">${face(x.name)}</span><span><strong>${esc(x.name)}</strong>${x.as ? `<small>${esc(x.as)}</small>` : ''}</span>${icon('check')}</button></li>`;
    ask2(title, `<div class="ofilm">${mini(i)}<span><strong>${esc(T[i])}</strong><button type="button" class="link" data-other>Choose another film</button></span></div><h3>${all.length ? 'Who was it?' : 'Nobody is listed for this film yet. Choose another one.'}</h3><ul class="rowsof">${few.map(line).join('')}</ul>${all.length > few.length ? `<button type="button" class="link" data-all>Show all ${all.length}</button>` : ''}${now ? '<button type="button" class="link" data-none>Leave this one empty</button>' : ''}`, p => p.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.name) { p.querySelectorAll('[data-name]').forEach(x => x.setAttribute('aria-pressed', x === b)); done2({award: a.id, place, film: slug(i), name: b.dataset.name}); }
      else if ('other' in b.dataset) pickFilm(); else if ('none' in b.dataset) done2(null); else if ('all' in b.dataset) { p.querySelector('ul').innerHTML = all.map(line).join(''); b.remove(); }
    }));
  };
  const done2 = async pick => {
    const old = V.picks; let next = old.filter(p => !(p.award === a.id && p.place === place));
    if (pick) { const twin = next.find(p => p.award === a.id && p.film === pick.film && p.name === pick.name); next = next.filter(p => p !== twin); if (twin && now) next.push({...now, place: twin.place}); next.push(pick); }   // The same film in two places: the two change places.
    V.picks = next; setTimeout(() => { if (panel.open) shut(panel); }, 220); redraw(); const s = screen.querySelector('.saved'); if (s) s.textContent = 'Saving';
    try { await api('ballot', {picks: next.map(({award, place, film, name}) => ({award, place, film, name}))}); const e = screen.querySelector('.saved'); if (e) { e.innerHTML = V.picks.length ? `${icon('check')}All picks are saved` : ''; play(e.querySelector('svg'), [{transform: 'scale(.2)'}, {transform: 'none'}], {duration: 420, easing: BACK}); } }
    catch (e) { V.picks = old; redraw(); toast(e.message); if (e.status === 401) visit('join'); }
  };
  const redraw = () => { if (S.go !== 'awards') return; const y = scrollY; screen.innerHTML = SCREENS.awards.html(); SCREENS.awards.wire(); scrollTo(0, y); const b = screen.querySelector(`[data-award="${a.id}"][data-place="${place}"]`); play(b?.querySelector('.poster'), [{transform: 'scale(.8)'}, {transform: 'none'}], {duration: 560, delay: 160, easing: BACK}); b?.focus({preventScroll: true}); };
  person1 && now ? pickPerson(where.get(now.film)) : pickFilm();
}

/* ---------- Letterboxd ---------- */
// The export is a zip with many lists in it. It is opened here, in the browser, without any help from outside, and only this year's films leave it.
// ratings.csv has the stars, watched.csv has every film they marked as seen. A zip that was packed again, with a folder around them, works too. The folders "deleted" and "orphaned" hold what they took away.
async function unzip(file) {
  if (file.size > 5e7) throw new Error('That file is too big to be a Letterboxd export.');
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), read = x => new TextDecoder().decode(x), out = {}; if (b[0] !== 0x50 || b[1] !== 0x4b) return {[file.name]: read(b)};
  try {
    let e = b.length - 22; while (v.getUint32(e, true) !== 0x06054b50) e--; let p = v.getUint32(e + 16, true);
    for (let k = v.getUint16(e + 10, true); k--;) {
      const size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), path = read(b.subarray(p + 46, p + 46 + nl)), name = path.split(/[\\/]/).pop(), at = v.getUint32(p + 42, true), how = v.getUint16(p + 10, true);
      if (/^(ratings|watched)\.csv$/i.test(name) && !/(^|[\\/])(deleted|orphaned|__MACOSX)[\\/]/i.test(path)) { const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = b.subarray(s, s + size); out[name.toLowerCase()] ??= how ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : read(data); }
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
  } catch { throw new Error(typeof DecompressionStream === 'undefined' ? 'This browser can\'t open zip files. Unzip it and add ratings.csv.' : 'That zip file is broken. Download it from Letterboxd again.'); }
  if (!Object.keys(out).length) throw new Error('That zip is not from Letterboxd. There are no films in it.'); return out;
}
// This year's films in those lists: title and stars, or 0 stars for a film they only marked as watched.
function logged(files) {
  const all = new Map, read = new Set; let ok = false, last = 0; for (const text of Object.values(files)) { const [h, ...rows] = readCsv(text.replace(/^\ufeff/, '')), [t, y, r] = ['Name', 'Year', 'Rating'].map(k => (h || []).indexOf(k)); if (t < 0 || y < 0) continue; ok = true; for (const x of rows) if (x[t]) { read.add(x[t] + x[y]); last = Math.max(last, +x[y] || 0); if (x[y] !== '2026') continue; const n = +x[r] || 0; if (n || !all.has(x[t])) all.set(x[t], n); } }
  if (!ok) throw new Error('Add the zip file from Letterboxd, or the ratings.csv in it.'); return {films: [...all].map(([title, stars]) => ({title, year: 2026, stars})).slice(0, 1000), read: read.size, last};
}
function readCsv(s) { const R = []; let r = [''], q = false; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c !== '"') r[r.length - 1] += c; else if (s[i + 1] === '"') { r[r.length - 1] += '"'; i++; } else q = false; } else if (c === '"') q = true; else if (c === ',') r.push(''); else if (c === '\n') { R.push(r); r = ['']; } else if (c !== '\r') r[r.length - 1] += c; } if (r.length > 1) R.push(r); return R; }
// Indian titles are written in many ways with English letters: Angam or Ankam, Thalaivar or Talaivar, Vaazha or Vazha. Two titles that sound the same get the same key.
const plain1 = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/(?<= )(ii|iii|iv)$|(?<= )(ii|iii|iv)(?= )/g, x => ({ii: 2, iii: 3, iv: 4})[x]), digits = s => (s.match(/\d+/g) || []).join(' ');
const heard = s => plain1(s).replace(/^(the|a|an) /, '').replace(/ /g, '').replace(/zh/g, 'l').replace(/ch/g, 'c').replace(/sh/g, 's').replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/h/g, '').replace(/ee|y/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/[gq]/g, 'k').replace(/d/g, 't').replace(/b/g, 'p').replace(/z/g, 's').replace(/(\D)\1+/gu, '$1');
function apart(a, b, most) {   // How many letters have to change to get from one word to the other, or more than "most".
  if (Math.abs(a.length - b.length) > most) return most + 1; let was = Array.from({length: b.length + 1}, (_, k) => k);
  for (let i = 1; i <= a.length; i++) { const now = [i]; let low = i; for (let k = 1; k <= b.length; k++) { now[k] = Math.min(was[k] + 1, now[k - 1] + 1, was[k - 1] + (a[i - 1] !== b[k - 1])); low = Math.min(low, now[k]); } if (low > most) return most + 1; was = now; } return was[b.length];
}
// Looks for a film whose title is written differently here. book: [[film, title], …]. Gives [film, sure]: sure when it is the only one that sounds the same, otherwise the closest one, for the person to decide.
function near(title, book) {
  const a = plain1(title), key = heard(title), n = digits(a), same = new Map, the = s => /^(the|a|an) /.test(s), all = book.filter(x => digits(x[2] ??= plain1(x[1])) === n); if (key.length < 3) return null;
  for (const x of all) if ((x[3] ??= heard(x[1])) === key) same.set(x[0], same.get(x[0]) || the(x[2]) === the(a)); if (same.size === 1) return [...same].map(([i, alike]) => [i, alike && key.length > 5])[0]; if (same.size) return null;
  const most = Math.floor(a.length / 6); let best = null, far = most + 1, tie = false; for (const x of all) { const d = apart(a, x[2], Math.min(most, far)); if (d < far) { far = d; best = x[0]; tie = false; } else if (d === far && d <= most && x[0] !== best) tie = true; }
  if (best !== null && !tie) return [best, false]; const longer = [...new Set(all.filter(x => a.length > 4 && (x[2].startsWith(a + ' ') || x[2].length > 4 && a.startsWith(x[2] + ' '))).map(x => x[0]))]; return longer.length === 1 ? [longer[0], false] : null;
}
const DO = {
  letterboxd: () => ask2('Letterboxd import', '<p>Add the zip file you exported from Letterboxd.</p><label class="go main file"><input type="file" accept=".zip,.csv,application/zip,application/x-zip-compressed,text/csv" class="sr"><span>Open the zip file</span></label><p class="soft">On letterboxd.com: Settings, Data, Export your data.</p><div class="found" aria-live="polite"></div><form class="lb"><div><label for="lb">Or your username</label><input id="lb" placeholder="Finds your latest films" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="16"></div><button class="go">Find</button></form><p class="soft">We never ask for your password.</p>', p => {
    const box = p.querySelector('.found'), pick = p.querySelector('.file'), count = (n, w) => `${n} ${n === 1 ? w : w + 's'}`, offer = (films, sent, file) => {
      const found = Object.entries(films).map(([s, n]) => [where.get(s), n]).filter(([i]) => i >= 0 && out(i)), got = new Set(found.map(([i]) => fold(T[i]))), has = new Set(found.map(x => x[0])), twins = []; let lost = [], book = null;
      // Two films of the same name: both are shown, and the person ticks the one they saw.
      sent &&= [...new Map(sent.map(f => [f.title, f])).values()]; for (const f of (sent || []).filter(f => !got.has(fold(f.title)))) { const same = order('known').filter(i => fold(T[i]) === fold(f.title) && out(i)).slice(0, 3); same.length ? twins.push(...same.map(i => [i, f.stars, 1])) : 0; if (same.length) continue;
        book ||= order('known').filter(out).flatMap(i => O[i] && O[i] !== T[i] ? [[i, T[i]], [i, O[i]]] : [[i, T[i]]]); const [i, sure] = near(f.title, book) || []; if (i === undefined) lost.push(f.title); else if (!has.has(i)) { has.add(i); twins.push([i, f.stars, sure ? 2 : 1, f.title]); }
      }
      if (!file && lost.length > (sent || []).length - found.length) lost = [];   // The feed also names films by number, so a film under quite another title was found all the same.
      const a = [...found, ...twins].sort((x, y) => y[1] - x[1] || x[0] - y[0]), rated = a.filter(x => x[1]), loose = a.filter(([i, n]) => !n && !V.ratings.has(slug(i)));
      box.innerHTML = `${a.length ? '' : `<p>${file && !sent.length ? `<b>We read all ${num(file.read)} films in your file.</b> None of them is from 2026${file.last ? `, the newest is from ${file.last}` : ''}. Rewinds'26 is only about this year's films.` : 'No films from this year found there.'}</p><a class="go main" data-tab="" href="#">Rate this year's films</a>`}${rated.length ? `<h3>${count(new Set(rated.map(([i]) => fold(T[i]))).size, 'film')} from this year found</h3><ul class="rowsof tick">${rated.map(([i, n, twin, name]) => { const had = V.ratings.get(slug(i)); return `<li><button type="button" role="checkbox" aria-checked="${!had && twin !== 1}" data-s="${slug(i)}" data-n="${n}">${mini(i)}<span><strong>${esc(T[i])}</strong>${shows(n)}${had ? `<small>You gave it ${had} here</small>` : name ? `<small>${twin === 1 ? `Is it ${esc(name)}? Tick it.` : `${esc(name)} on Letterboxd`}</small>` : twin ? '<small>Same name twice. Tick yours.</small>' : ''}</span><i class="box">${icon('check')}</i></button></li>`; }).join('')}</ul><button type="button" class="go main" data-add></button>` : ''}${loose.length ? `<h3>${count(loose.length, 'film')} you watched, without stars</h3><p class="soft">Tap the stars to add them.</p><ul class="rowsof loose">${loose.map(([i]) => `<li>${mini(i)}<span><strong>${esc(T[i])}</strong>${stars(i)}</span></li>`).join('')}</ul>` : ''}${lost.length ? `<p class="soft">We could not find ${esc(lost.slice(0, 8).join(', '))}${lost.length > 8 ? ` and ${lost.length - 8} more` : ''}.</p>` : ''}`; rise(box.querySelectorAll('li'), 0, 35, 12); label(); box.scrollIntoView({block: 'nearest', behavior: still.matches ? 'auto' : 'smooth'});
    }, label = () => { const n = box.querySelectorAll('[aria-checked=true]').length, b = box.querySelector('[data-add]'); if (b) { b.textContent = `Add ${count(n, 'rating')}`; b.disabled = !n; } };
    const open = async f => { const s = pick.lastElementChild; s.textContent = 'Opening'; try { const file = logged(await unzip(f)), {films} = file; offer(films.length ? (await api('letterboxd', {films})).films : {}, films, file); } catch (x) { toast(x.message); } s.textContent = 'Open the zip file'; };
    p.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const name = p.querySelector('#lb').value.trim(); if (name) busy(p.querySelector('form .go'), 'Looking', async () => { const r = await api('letterboxd', {username: name}); offer(r.films, r.sent); }); });
    p.querySelector('[type=file]').addEventListener('change', async e => { const f = e.target.files[0]; if (f) await open(f); e.target.value = ''; }); p.addEventListener('dragover', e => e.preventDefault()); p.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) open(f); });
    box.addEventListener('click', e => { const c = e.target.closest('[role=checkbox]'); if (c) { c.setAttribute('aria-checked', c.getAttribute('aria-checked') !== 'true'); play(c.querySelector('.box'), [{transform: 'scale(.7)'}, {transform: 'none'}], {duration: 420, easing: BACK}); return label(); } if (e.target.closest('[data-add]')) { const all = box.querySelectorAll('[aria-checked=true]'); all.forEach(x => rate(x.dataset.s, +x.dataset.n)); send(50); refresh(); toast(`${count(all.length, 'rating')} added`); if (box.querySelector('.loose')) { box.querySelectorAll('.tick,[data-add],h3:first-child').forEach(x => x.remove()); return; } shut(panel); } });
  })
};

/* ---------- on a film's page: your stars, and what others wrote ---------- */
const ago = t => { const m = (Date.now() - new Date(t)) / 6e4, say = (n, w) => `${Math.floor(n)} ${w}${n >= 2 ? 's' : ''} ago`; return m < 1 ? 'just now' : m < 60 ? say(m, 'minute') : m < 1440 ? say(m / 60, 'hour') : m < 2880 ? 'yesterday' : say(m / 1440, 'day'); };
const mineBox = i => { const s = slug(i); if (V.stage === 'offline' || V.stage === 'before') return ''; if (!out(i)) return votes() ? '<p class="soft">You can rate this one once it is out.</p>' : ''; const n = V.ratings.get(s), own = V.reviews[s];
  if (!votes()) return n ? `<section class="mine"><div class="line"><h3>Your rating</h3>${shows(n)}</div></section>` : '';
  return `<section class="mine"><div class="line"><h3>${n ? 'Your rating' : 'Seen it?'}</h3><span class="val">${n || ''}</span></div>${stars(i)}<button type="button" class="go" data-write>${own ? 'Change your review' : 'Write a review'}</button></section>`; };
let board = {sort: 'top', page: 0};
function talk(i) {
  const box = film.querySelector('.talk'); if (V.stage === 'offline' || V.stage === 'before' || !out(i)) return; board = {sort: 'top', page: 0}; box.hidden = false;
  box.innerHTML = '<div class="line"><h3>Reviews</h3><div class="chips" role="group" aria-label="Order" hidden><button type="button" data-order="top" aria-pressed="true">Top</button><button type="button" data-order="new" aria-pressed="false">Newest</button></div></div><div class="all" aria-live="polite"></div><button type="button" class="go" data-next hidden>Show more reviews</button>'; hear(i);
}
async function hear(i, fresh) {
  const box = film.querySelector('.talk'), all = box.querySelector('.all'), {sort, page} = board; let r;
  try { r = await api(`reviews?film=${slug(i)}&sort=${sort}&page=${page}${fresh ? '&t=' + Date.now() : ''}`); } catch (e) { if (openFilm === i && !page) all.innerHTML = `<p class="soft">${esc(e.message)}</p>`; return; }
  if (openFilm !== i || board.sort !== sort || board.page !== page) return; if (!page) all.innerHTML = '';
  box.querySelector('h3').textContent = r.total ? `${r.total} ${r.total === 1 ? 'review' : 'reviews'}` : 'Reviews'; box.querySelector('.chips').hidden = r.total < 2; box.querySelector('[data-next]').hidden = !r.more;
  if (!r.total) { all.innerHTML = `<p class="soft">Nobody has written about this one yet.${votes() ? ' Be the first.' : ''}</p>`; return; }
  const n0 = all.children.length; all.insertAdjacentHTML('beforeend', r.reviews.map(v => { const own = V.ids[slug(i)] === v.id, on = V.liked.has(v.id); return `<article data-r="${v.id}"><div class="from">${avatar(v.name, v.face)}<div><p class="by"><strong>${esc(v.name)}</strong>${badge(v.member, v.position)}${uni(v.college)}</p><p class="by">${v.stars ? shows(v.stars) : ''}<span class="soft">${ago(v.at)}</span></p></div></div><p class="body">${esc(v.body)}</p><p class="by tools2"><button type="button" class="like" aria-pressed="${on}"${own ? ' disabled' : ''}>${icon('like')}<span>${v.likes}</span><span class="sr">likes</span></button>${own ? '<button type="button" class="soft" data-write>Edit your review</button>' : `<button type="button" class="soft" data-report>${icon('flag')}Report</button>`}</p></article>`; }).join('')); rise([...all.children].slice(n0), 0, 45, 16);
}
film.addEventListener('click', async e => {
  const b = e.target.closest('button'), i = openFilm; if (!b || i < 0) return; const v = b.closest('[data-r]')?.dataset.r, need = () => { if (V.me) return false; V.next = 'film'; V.back = slug(i); visit('join'); return true; };
  if (b.dataset.order) { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); board = {sort: b.dataset.order, page: 0}; hear(i); }
  else if ('next' in b.dataset) { board.page++; hear(i); }
  else if ('write' in b.dataset) need() || write(i);
  else if (b.matches('.like')) { if (need()) return; const on = b.getAttribute('aria-pressed') !== 'true', c = b.querySelector('span'), was = +c.textContent, put = (o, n) => { b.setAttribute('aria-pressed', o); rolls(c, n); o ? V.liked.add(v) : V.liked.delete(v); }; put(on, was + (on ? 1 : -1)); play(b.querySelector('svg'), [{transform: 'none'}, {transform: on ? 'scale(1.4) rotate(-14deg)' : 'scale(.8)', offset: .4}, {transform: 'none'}], {duration: 480, easing: BACK}); try { rolls(c, (await api('like', {review: v, on})).likes); } catch (x) { put(!on, was); toast(x.message); } }
  else if ('report' in b.dataset) need() || ask2('What is wrong with this review?', `<div class="picks" role="radiogroup" aria-label="Reason">${[['rude', 'It is rude or hurtful'], ['spoiler', 'It gives away the story'], ['spam', 'It is spam'], ['other', 'Something else']].map(([k, t]) => `<button type="button" role="radio" aria-checked="false" data-why="${k}">${t}${icon('check')}</button>`).join('')}</div><div class="acts"><button type="button" class="go main" disabled>Send report</button></div><p class="soft">The Naqaab team looks at every report. The writer is not told who sent it.</p>`, p => {
    let why = ''; const s = p.querySelector('.go'); p.addEventListener('click', x => { const r = x.target.closest('[data-why]'); if (r) { why = r.dataset.why; s.disabled = false; p.querySelectorAll('[data-why]').forEach(y => y.setAttribute('aria-checked', y === r)); } }); s.addEventListener('click', () => busy(s, 'Sending', async () => { await api('report', {review: v, reason: why}); shut(panel); b.textContent = 'Reported'; b.disabled = true; toast('Thank you. The team will look at it.'); })); });
});
// What is typed is kept on this device until it is posted, so nothing is lost when the box closes. The phone's Back button closes the box and nothing else.
function write(i) {
  const s = slug(i), old = V.reviews[s] || '', drafts = () => keep.get('rewind-drafts') || {}, draft = drafts()[s], hold = v => { const d = drafts(); v ? d[s] = v : delete d[s]; keep.set('rewind-drafts', d); };
  ask2('Your review', `<div class="ofilm">${mini(i)}<span><strong>${esc(T[i])}</strong>${stars(i)}</span></div><div class="field"><label for="rv">What did you think of it?</label><textarea id="rv" rows="7" maxlength="1500">${esc(draft ?? old)}</textarea><small class="left" aria-live="polite"></small></div><p>Your name, ${V.me.face ? 'picture, ' : ''}college and rating will be public.</p><div class="acts">${old ? '<button type="button" class="go" data-drop>Delete it</button>' : ''}<button type="button" class="go main" data-post>Post review</button></div>${prizes() ? '<p class="soft">The best reviews win rewards, chosen by Naqaab. Likes do not decide it.</p>' : ''}`, p => {
    const t = p.querySelector('textarea'), left = p.querySelector('.left'), post = p.querySelector('[data-post]'), count = () => { const n = t.value.trim().length; left.textContent = n < 20 ? `${20 - n} more letters to go` : `${num(n)} of 1,500 letters`; post.disabled = n < 20 || t.value.trim() === old; }; count(); if (draft) left.textContent = 'We kept what you wrote. ' + left.textContent;
    t.addEventListener('input', () => { count(); hold(t.value.trim() && t.value !== old ? t.value : ''); });
    const h = panel.querySelector('#pt'); h.tabIndex = -1; (wide.matches ? t : h).focus({preventScroll: true}); if (wide.matches) t.setSelectionRange(t.value.length, t.value.length);
    if (!history.state?.box) { try { history.pushState({...history.state, box: 1}, ''); } catch { } panel.addEventListener('close', () => { if (history.state?.box) history.back(); }, {once: true}); }
    const save = (b, words, body) => busy(b, words, async () => {
      await api('review', {film: s, body}); hold(''); await load(); if (!still.matches && body) await play(post, [{transform: 'none'}, {transform: 'scale(.96)', offset: .4}, {transform: 'none'}], {duration: 260})?.finished;
      if (openFilm === i) { shut(panel); film.querySelector('.minebox').innerHTML = mineBox(i); board = {sort: 'new', page: 0}; film.querySelectorAll('[data-order]').forEach(x => x.setAttribute('aria-pressed', x.dataset.order === 'new')); hear(i, true); }
      else { const stay = S.go === 'mine' || !S.go && i === DK.now; if (S.go === 'you') place(true); if (!stay) addEventListener('popstate', () => setTimeout(() => { if (body) show(i, true); }), {once: true}); shut(panel); }
      toast(body ? 'Your review is up' : 'Your review is deleted');
    });
    post.addEventListener('click', () => save(post, 'Posting', t.value.trim())); p.querySelector('[data-drop]')?.addEventListener('click', e => save(e.currentTarget, 'Deleting', ''));
  });
}

/* ---------- the start ---------- */
// Voting may open or close while the page is on screen, so it looks again when the moment comes and whenever someone returns to the page.
let bell; const stageOf = s => s.open ? 'open' : new Date < new Date(s.opens_at) ? 'before' : 'closed';
async function look() { const s = await api('status'); V.status = s; const stage = stageOf(s), t = new Date(stage === 'before' ? s.opens_at : s.closes_at) - Date.now(); clearTimeout(bell); if (stage !== 'closed') bell = setTimeout(() => again(), Math.min(2 ** 31 - 1, Math.max(5000, t + 16000))); const news = stage !== V.stage; V.stage = stage; return news; }
const again = () => look().then(news => { if (news) dress(); }, () => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden && V.status) again(); });
/* A refresh shows at once what was there before: the page keeps it on this device, draws it, and only then asks the server. If the server is slow or away, nothing disappears. */
const KEPT = 'rewind-kept', reloaded = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type);
function remember() {
  if (V.stage === 'offline' || !V.status) return; const rows = [...$('rows').children].map(({r}) => ({head: r.head, from: r.from < 0 ? '' : slug(r.from), films: r.films.slice(0, 40).map(slug)}));
  keep.set(KEPT, {v: 1, at: Date.now(), status: V.status, me: V.me && {person: V.me, ratings: Object.fromEntries(V.ratings), picks: V.picks, reviews: V.reviews, review_ids: V.ids, liked: [...V.liked]}, due: [...new Map([...flying, ...due])], deck: [DK.now, ...DK.line].filter(i => i >= 0).slice(0, 8).map(slug), rows});
  try { sessionStorage['rewind-y'] = JSON.stringify({go: S.go, y: Math.round(scrollY)}); } catch { }
}
function resume() {
  const k = keep.get(KEPT), film1 = s => where.get(s) ?? -1; if (k?.v !== 1 || !k.status || Date.now() - k.at > 30 * 864e5) return false;
  try {
    const t = Date.now(); V.status = {...k.status, open: t >= Date.parse(k.status.opens_at) && t < Date.parse(k.status.closes_at)}; V.stage = stageOf(V.status); if (k.me) for (const [s, n] of k.due) due.set(s, n); take(k.me);
    [DK.now = -1, ...DK.line] = k.deck.map(film1).filter(i => i >= 0); oldRows = V.me ? k.rows.map(r => ({head: r.head, from: r.from ? film1(r.from) : -1, films: r.films.map(film1).filter(i => i >= 0)})) : [];
    if (reloaded) yHeld = JSON.parse(sessionStorage['rewind-y'] ?? 'null'); return true;
  } catch (e) { console.warn('Starting anew', e); keep.set(KEPT, null); due.clear(); Object.assign(V, NOBODY(), {stage: 'offline', status: null}); Object.assign(DK, {now: -1, line: []}); oldRows = []; yHeld = null; return false; }
}
addEventListener('pagehide', remember); document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });
addEventListener('storage', e => { if (e.key !== KEPT || V.stage === 'offline') return; let here; try { here = !!JSON.parse(e.newValue)?.me; } catch { } if (here !== !!V.me) mine1().then(news => { if (news) dress(); }, () => {}); });   // Signed in or out in another tab.
// Nothing has changed, so only what is out of sight is brought up to date.
const wake = () => guess.work().then(() => { oldRows = []; if (due.size) send(50); if (S.go === 'mine') { if (votes()) fillAgain(); } else if (!S.go && V.me && votes()) freshRows(); });
async function begin() {
  if (location.protocol === 'file:') return; const awake = () => document.documentElement.classList.remove('waking', 'going'), want = S.go, kept = window.opening.kind === 'none' && resume() && (!!V.me || !want || want === 'join');   // Somebody who asks for a page of their own is asked about at the server first, or they might be sent to the sign-in for nothing.
  const first = () => { if (V.stage === 'open' && !V.me && !S.film && !S.who && !S.go && (window.opening.kind !== 'none' || window.opening.fresh)) S.go = 'join'; };   // Sign in comes first on every new visit.
  if (window.opening.kind === 'none' && window.opening.fresh) play($('head').querySelector('.title'), [{clipPath: 'inset(0 100% 0 0)'}, {clipPath: 'inset(0 0 0 0)'}], {duration: 1100, delay: 120});
  if (kept) { first(); dress(); awake(); const ask = async () => { const news = await Promise.all([look(), mine1()]); if (news.includes(true)) { await think(); if (due.size) send(50); dress(); } else wake(); }; ask().catch(() => retry(ask, 2500)); return; }
  const ask = () => Promise.all([look(), load()]).catch(e => { V.stage = 'offline'; V.status = null; clearTimeout(bell); throw e; });
  // One lost answer must not cost anyone their vote: it asks once more, then shows the plain list and keeps asking behind it.
  try { await ask().catch(() => rest(900).then(ask)); first(); if (!V.me) await think(); } catch { retry(() => ask().then(() => { if (want && !S.go) S.go = want; dress(); }), 5000); }
  dress(); awake();
}
function retry(ask, ms) { const go1 = () => { clearTimeout(t); removeEventListener('online', go1); ask().catch(() => retry(ask, Math.min(60000, ms * 2))); }, t = setTimeout(go1, ms * (.8 + Math.random() * .4)); addEventListener('online', go1); }
