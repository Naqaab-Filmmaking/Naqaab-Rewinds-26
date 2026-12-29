/* ---------- which films someone probably watched ---------- */
// Plain sums, done here in the browser after every answer. README.md in this folder explains them, and where the starting numbers come from.
//   1. Every film starts with a chance: how many people in India looked it up this year. As people vote here, their real numbers take over.
//   2. Two films are close when they share a language, a kind (28 of them, found beforehand), a star, director or composer, or stand in each other's list of similar films.
//   3. Every answer, watched or not seen, moves the films close to it up or down, and all answers are weighed together. So not having seen one big film says little,
//      and a film few people know that somebody did watch says a lot. The sums are a Gaussian process with yes and no answers.
//   4. The next question is the likeliest film. When more misses come in a row than it expected, it changes direction, as a friend would: away from what was just turned down, to something it knows little about.
const guess = (() => {
  const KINDS = 28, P = new Float32Array(N), base = new Float32Array(N), score = new Float32Array(N), push = new Float32Array(N), prime = new Int16Array(N), kinds = new Float32Array(N * KINDS), home = new Uint8Array(N), folk = [], links = Array.from({length: N}, () => []);   // folk[p]: {name, at, films: [film, weight, …]}. links[i]: [person, weight, job (a, d or m), …]
  const W = {pop: 1, all: 1, land: .8, lang: 2, kind: .9, both: .7, folk: 1.4, near: .8, cap: 3.2, ask: 1, last: .5, calm: 1, rush: 1.5};   // How much each part counts. Tried out on invented people, see README.md.
  let ready = false, line = null, told1 = -1, mine = [], not = [], ends = new Map; const cols = new Map, recent = [];   // recent: the last answers of this visit, newest first: [film, watched?, how likely it seemed]. ends: film -> what its answer says.
  async function fetchAll() {
    if (ready) return; const [, seen] = await Promise.all([extra('watch.js'), api('seen').catch(() => null)]), s = window.WATCH, india = D.countries.indexOf('India'), first = ['Tamil', 'Telugu', 'Malayalam', 'Kannada', 'Hindi', 'Bengali', 'Marathi', 'Gujarati', 'Punjabi', 'English'].map(l => D.langs.indexOf(l));
    for (let i = 0; i < N; i++) {
      let p = 10 ** (4 * (digit(s.charCodeAt(i * 7)) / 89 - 1)); const n = seen?.films[slug(i)] || 0; if (seen?.people >= 10) p = (p * 30 + n) / (30 + seen.people);
      P[i] = Math.min(.95, Math.max(1e-5, p)); base[i] = W.pop * Math.log(P[i] / (1 - P[i])); home[i] = CI[i].includes(india) ? 1 : 0; prime[i] = first.find(l => LI[i].includes(l)) ?? LI[i][0] ?? -1;
      let q = 0; for (let k = 1; k < 7; k += 2) { const w = digit(s.charCodeAt(i * 7 + k + 1)) / 89; kinds[i * KINDS + digit(s.charCodeAt(i * 7 + k))] += w; } for (let k = 0; k < KINDS; k++) q += kinds[i * KINDS + k] ** 2; if (q) for (let k = 0; k < KINDS; k++) kinds[i * KINDS + k] /= Math.sqrt(q);
    }
    for (const l of window.FOLK.split('\n')) { const [name, at] = l.split('|', 2), r = l.slice(name.length + at.length + 2), films = [], p = folk.length; for (let k = 0; k < r.length; k += 4) { const i = row(r, k), w = digit(r.charCodeAt(k + 2)) / 89; films.push(i, w); links[i].push(p, w, r[k + 3]); } folk.push({name, at, films}); }   // The signs of the films can hold a bar themselves, so it is cut only twice.
    ready = true;
  }
  const tongues = (i, j) => { let n = 0; for (const l of LI[i]) if (LI[j].includes(l)) n++; return n ? n / Math.sqrt(LI[i].length * LI[j].length) : 0; }, kindly = (i, j) => { let s = 0; for (let k = 0; k < KINDS; k++) s += kinds[i * KINDS + k] * kinds[j * KINDS + k]; return s; };
  // How close every film is to film j. Worked out once for each answer.
  async function column(j) {
    if (cols.has(j)) return cols.get(j); const c = new Float32Array(N); for (let i = 0; i < N; i++) { const l = tongues(i, j), k = kindly(i, j); c[i] = W.all + (home[i] === home[j] ? W.land : 0) + W.lang * l + W.kind * k + W.both * l * k; }
    for (let k = 0; k < links[j].length; k += 3) { const {films} = folk[links[j][k]]; for (let q = 0; q < films.length; q += 2) c[films[q]] += W.folk * links[j][k + 1] * films[q + 1]; }
    (await alike(j).catch(() => [])).forEach((i, k) => { c[i] += W.near * (1 - k / 12); }); cols.set(j, c); return c;
  }
  // Weighs all answers together: for each one, how much it still says after what the others already say (Newton steps, each a Cholesky solution).
  function weigh(I, Y, C) {
    const n = I.length, K = I.map((_, a) => Float64Array.from(I, i => C[a][i])); for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) K[a][b] = K[b][a] = (K[a][b] + K[b][a]) / 2;
    let a = Float64Array.from(I, i => ends.get(i) || 0), L, s;
    for (let step = 0; step < 7; step++) {
      const f = K.map(r => r.reduce((t, x, b) => t + x * a[b], 0)), p = f.map((x, k) => 1 / (1 + Math.exp(-x - base[I[k]]))), w = p.map(x => Math.max(1e-4, x * (1 - x))); s = w.map(Math.sqrt);
      const b = f.map((x, k) => w[k] * x + Y[k] - p[k]), Kb = K.map(r => r.reduce((t, x, k) => t + x * b[k], 0)); L = K.map(() => new Float64Array(n));
      for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let t = s[i] * s[j] * K[i][j] + (i === j ? 1.02 : 0); const li = L[i], lj = L[j]; for (let k = 0; k < j; k++) t -= li[k] * lj[k]; li[j] = i === j ? Math.sqrt(t) : t / lj[j]; }
      const y = under(L, Kb.map((x, k) => s[k] * x)); for (let i = n - 1; i >= 0; i--) { let t = y[i]; for (let k = i + 1; k < n; k++) t -= L[k][i] * y[k]; y[i] = t / L[i][i]; }
      let far = 0; a = Float64Array.from(b, (x, k) => { const v = x - s[k] * y[k]; far = Math.max(far, Math.abs(v - a[k])); return v; }); if (far < .004) break;
    }
    return {a, L, s};
  }
  const under = (L, b) => { const y = new Float64Array(b.length); for (let i = 0; i < b.length; i++) { let t = b[i]; for (let k = 0; k < i; k++) t -= L[i][k] * y[k]; y[i] = t / L[i][i]; } return y; };
  let sure = null, job = Promise.resolve(); const breathe = () => window.scheduler?.yield?.();   // Lets the page draw in between, so nothing stutters on a slow phone.
  async function work() {
    if (!votes()) { line = null; return; } const now = V.ratings.size + skipped.size; await fetchAll();
    mine = [...V.ratings].map(([s, n]) => [where.get(s), n]).filter(([i]) => i >= 0); not = [...skipped].map(s => where.get(s)).filter(i => i >= 0 && !V.ratings.has(slug(i)));
    const I = [...mine.slice(-220).map(x => x[0]), ...not.slice(-120)], Y = I.map((_, k) => k < Math.min(220, mine.length) ? 1 : 0), C = []; for (const i of I) { if (!cols.has(i)) await breathe(); C.push(await column(i)); } await breathe(); score.set(base); push.fill(0); ends = new Map; sure = null;
    // What speaks for a film has a limit, so a film nobody has heard of does not pass the ones everybody knows.
    if (I.length) { const {a, L, s} = weigh(I, Y, C); I.forEach((j, k) => { ends.set(j, a[k]); const c = C[k], x = a[k]; for (let i = 0; i < N; i++) push[i] += x * c[i]; }); for (let i = 0; i < N; i++) score[i] += push[i] < 0 ? push[i] : W.cap * Math.tanh(push[i] / W.cap); sure = {L, s, C}; } await breathe();
    const place = i => V.ratings.has(slug(i)) ? 3 : !out(i) ? 2 : skipped.has(slug(i)) ? 1 : 0; line = order('known').map(i => [place(i), score[i], i]).sort((a, b) => a[0] - b[0] || b[1] - a[1] || a[2] - b[2]).map(x => x[2]); told1 = now;
  }
  const on = () => !!line && votes() && !!V.me, fresh = i => IMG[i] && out(i) && !V.ratings.has(slug(i)) && !skipped.has(slug(i));
  // How unsure it still is about a film.
  const own1 = i => { let f = 0; for (let k = 0; k < links[i].length; k += 3) f += links[i][k + 1] ** 2; return W.all + W.land + W.lang + W.kind + W.both + W.folk * f + W.near; }, doubt = i => { if (!sure) return Math.sqrt(own1(i)); const y = under(sure.L, sure.C.map((c, k) => sure.s[k] * c[i])); let v = own1(i); for (const x of y) v -= x * x; return Math.sqrt(Math.max(.01, v)); };
  function next(held = []) {
    const missed = recent.findIndex(x => x[1]), lost = Math.min(1, Math.max(0, recent.slice(0, missed < 0 ? 99 : missed).reduce((t, x) => t + x[2], 0) - W.calm) / W.rush), last = lost ? recent.slice(0, 4) : [], few = []; for (const i of line || []) if (fresh(i) && IMDB[i] && !held.includes(i) && few.push(i) > (lost ? 120 : 0)) break;
    let best, top = -1e9; for (const i of few) { let s = score[i]; if (lost) { s += lost * W.ask * doubt(i); for (const [j] of last) if (prime[i] === prime[j]) s -= lost * W.last * (.4 + .6 * kindly(i, j)); } if (s > top) { top = s; best = i; } }
    return best;
  }
  // A true little fact about a film that was just rated, when there is one: the third film with somebody, the fifth in a language.
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  function note(i) {
    if (!ready || i < 0) return ''; const had = new Set([...V.ratings.keys()].map(s => where.get(s))); had.add(i); let best = null; for (let k = 0; k < links[i].length; k += 3) { const p = folk[links[i][k]]; let n = 0; for (let q = 0; q < p.films.length; q += 2) if (had.has(p.films[q])) n++; if (n > 1 && n > (best?.n || 0)) best = {n, name: p.name, job: links[i][k + 2]}; }
    if (best) return `Your ${nth(best.n)} film ${best.job === 'd' ? 'by' : best.job === 'm' ? 'with music by' : 'with'} ${best.name} this year`; const l = prime[i], n = [...had].filter(j => prime[j] === l).length, name = D.langs[l]; return !name || had.size < 4 ? '' : n === 1 ? `Your first ${name} film this year` : n % 5 === 0 ? `Your ${nth(n)} ${name} film this year` : '';
  }
  // The rows above the list: what each is called, the film it hangs on, and its films, likeliest first. A film stands in one row only, at least among the first ones.
  function rows(held = []) {
    if (!on()) return []; const used = new Set(held), all = line.filter(fresh), rows = [], add = (head, f, least = 6, from = -1) => { const a = all.filter(i => !used.has(i)).map(i => [f(i), i]).filter(x => x[0] > -90).sort((a, b) => b[0] - a[0]).slice(0, 90).map(x => x[1]); if (a.length < least) return false; a.slice(0, 12).forEach(i => used.add(i)); rows.push({head, films: a, from}); return true; };
    add(mine.length > 2 ? 'You probably watched these' : 'Films many people watched', i => score[i] + (mine.length > 2 ? .7 * push[i] : 0));   // Leans further towards their own answers than the questions do.
    // The two films they liked best that are not alike, and what goes with them.
    const loved = [...mine].map((x, k) => [...x, k]).filter(x => x[1] >= 3.5).sort((a, b) => b[1] - a[1] || b[2] - a[2]), took = [];
    for (const [j] of loved) { if (took.length > 1) break; if (took.some(x => kindly(x, j) > .5) || !cols.has(j)) continue; const c = cols.get(j); if (add(`More like ${T[j]}`, i => home[i] === home[j] && kindly(i, j) > .5 ? c[i] * .9 + score[i] * .75 : -99, 6, j)) took.push(j); }
    if (mine.length > 2) { const by = new Map; for (const [j, n] of mine) for (let k = 0; k < links[j].length; k += 3) { const p = folk[links[j][k]]; for (let q = 0; q < p.films.length; q += 2) by.set(p.films[q], (by.get(p.films[q]) || 0) + links[j][k + 1] * p.films[q + 1] * n / 4); } add('From people you keep watching', i => by.get(i) > .15 ? by.get(i) * 2 + score[i] * .5 : -99, 5); }
    const said = new Map; for (const [i] of mine) said.set(prime[i], (said.get(prime[i]) || 0) + 1); const own = [...said].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(l => said.get(l) > 1).slice(0, 2);
    for (const l of own) add(`More in ${D.langs[l]}`, i => prime[i] === l ? score[i] : -99);
    for (const n of ['Hindi', 'English', 'Tamil', 'Telugu', 'Malayalam']) { const l = D.langs.indexOf(n); if (rows.length > 4) break; if (!own.includes(l)) add(`Big in ${n}`, i => prime[i] === l ? score[i] : -99); }
    return rows;
  }
  return {
    work: () => job = job.then(work).catch(e => console.warn('No suggestions', e)), on, next, note, rows, W,
    told(i, yes) { recent.unshift([i, yes, line ? 1 / (1 + Math.exp(-score[i])) : 0]); recent.length = Math.min(12, recent.length); },
    back() { recent.shift(); },
    stale: () => votes() && told1 !== V.ratings.size + skipped.size, order: () => !line || !votes() ? order('known') : line
  };
})();
