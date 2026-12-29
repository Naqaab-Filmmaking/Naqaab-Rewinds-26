{
const $ = id => document.getElementById(id), D = window.FILMS, col = k => D[k].split('\n');
const [T, O, DATE, DIR, L, C, G, IMG, TINT, WIKI, IMDB, SLUG] = [...'todplcgihwms'].map(col), N = T.length;
const ids = a => a.map(s => s ? s.split(',').map(Number) : []), LI = ids(L), CI = ids(C), GI = ids(G);
const still = matchMedia('(prefers-reduced-motion:reduce)'), wide = matchMedia('(min-width:720px)');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = x => x.toLocaleString('en-IN'), names = (k, a) => a.map(i => D[k][i]);

// Links are stored without the parts every link shares; "~" stands for the film's own title.
const first = new Map, own = i => (first.get(i) ?? T[i]).replace(/ /g, '_'), enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
// The best-known films have a light poster and a still here on our own site (pipeline/wall.py), so what people see first never waits for another one.
const OWN = new Set(D.own), ownArt = (i, c = '') => `assets/own/${slug(i)}${c}.webp`, uncut = i => !TINT[i].endsWith('!');
// A poster in one of three sizes: 0 is the light copy (300 px wide), 1 is 500 px and 2 is 780 px. Wikipedia has only a light copy and the original file.
const art = (i, full) => { const s = IMG[i]; if (!full && OWN.has(i) && uncut(i)) return ownArt(i, '-p'); if (!s || s.startsWith('https:')) return s.replace(/\?w=\d+$/, '?w=' + [300, 500, 780][+full || 0]);
  if (s === '+' || s === '@') return `https://${s === '+' ? 'live' : 'images'}.metahub.space/poster/${['small', 'medium', 'large'][+full || 0]}/tt${IMDB[i]}/img`;
  const [, thumb, wiki, h, name] = s.match(/^([!=]?)([\w-]+)\/(\w\w)\/(.+)$/), f = name.replace('~', () => enc(own(i))), copy = thumb === '!' ? 330 : thumb && !full ? 250 : 0, p = `${wiki}/${copy ? 'thumb/' : ''}${h[0]}/${h}/${f}`;
  return copy ? `https://thumb.wikimedia.org/wikipedia/${p}/${copy}px-${f}` : 'https://upload.wikimedia.org/wikipedia/' + p; };
const article = i => { const s = WIKI[i]; if (!s) return ''; return 'https://en.wikipedia.org/wiki/' + s.replace('~', () => enc(own(i)).replace(/%(2F|3A|28|29|2C|21|27)/g, decodeURIComponent)); };

/* ---------- search ---------- */
const fold = s => s.normalize('NFKD').replace(/[\u0300-\u036f'’ʻ`]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/[đð]/g, 'd').replace(/ł/g, 'l').replace(/ı/g, 'i').replace(/æ/g, 'ae');
const words = s => fold(s).match(/[\p{L}\p{N}\p{M}]+/gu) || [];
// Indian titles are spelled many ways in English, so "Raamaayan" and "Ramayan" share one sound.
const sound = w => w.replace(/ph/g, 'f').replace(/([tdbgkjc])h/g, '$1').replace(/w/g, 'v').replace(/ck|q/g, 'k').replace(/z/g, 's').replace(/ee|ii|y/g, 'i').replace(/oo|uu|ou/g, 'u').replace(/(.)\1+/g, '$1');
const NUMBER = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9};
// "Spider-Man" is also filed under "spiderman", and "Part Three" or "III" under "3".
const filed = s => { const w = words(s), more = w.filter(x => NUMBER[x]).map(x => String(NUMBER[x])); for (const h of fold(s).match(/[\p{L}\p{N}\p{M}]+(?:[-.][\p{L}\p{N}\p{M}]+)+/gu) || []) more.push(h.replace(/[-.]/g, '')); return more.length ? [...w, ...more] : w; };
const FIELD = [1, .95, .72, .5], SMALL = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'movie', 'film', 'movies', 'films']), address = s => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let IX;
const post = new Map, tight = new Array(N), at = new Int32Array(N + 1), facet = {}; let filedTo = 0, len = 1;
// Files films into the search index until "more" says stop, so it can be built in slices between frames.
function file(more) {
  const add = (ws, i, f) => { for (const w of ws) { const p = post.get(w); p ? p.push(i * 4 + f) : post.set(w, [i * 4 + f]); } };
  if (!filedTo) for (const k of ['langs', 'countries', 'genres']) facet[k] = D[k].map(words);
  for (; filedTo < N && (filedTo % 64 || more()); filedTo++) {
    const i = filedTo;
    const t = words(T[i]); add(filed(T[i]), i, 0); if (O[i]) add(filed(O[i]), i, 1); if (DIR[i]) add(words(DIR[i]), i, 2);
    for (const l of LI[i]) add(facet.langs[l], i, 3); for (const c of CI[i]) add(facet.countries[c], i, 3); for (const g of GI[i]) add(facet.genres[g], i, 3);
    tight[i] = t.join(''); at[i] = len; len += tight[i].length + 1;
  }
}
function index() {
  if (IX) return IX;
  file(() => true); at[N] = len;
  const vocab = [...post.keys()].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const mask = w => { let m = 0; for (let k = 0; k < w.length; k++) m |= 1 << (w.charCodeAt(k) & 31); return m; };
  return IX = {vocab, posts: vocab.map(w => post.get(w)), masks: Int32Array.from(vocab, mask), sounds: vocab.map(sound), mask, text: '\n' + tight.join('\n') + '\n', at};
}
const bits = v => { v -= v >>> 1 & 0x55555555; v = (v & 0x33333333) + (v >>> 2 & 0x33333333); return (v + (v >>> 4) & 0xf0f0f0f) * 0x1010101 >>> 24; };
// Number of typing slips between two words (added, missing, wrong or swapped letters), given up on once it passes "max".
function slips(a, b, max) {
  let p2, p = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const r = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1]; let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      r[j] = v; if (v < low) low = v;
    }
    if (low > max) return 99; p2 = p; p = r;
  }
  return p[b.length];
}
function hits(w, loose, last) {
  const {vocab, posts, masks, sounds, mask} = IX, s = new Float32Array(N);
  const give = (k, v) => { for (const x of posts[k]) { const i = x >> 2, y = v * FIELD[x & 3]; if (y > s[i]) s[i] = y; } };
  let lo = 0, hi = vocab.length; while (lo < hi) { const m = lo + hi >> 1; vocab[m] < w ? lo = m + 1 : hi = m; }
  for (let k = lo; k < vocab.length && vocab[k].startsWith(w); k++) give(k, vocab[k] === w ? 100 : 62 + 30 * w.length / vocab[k].length);
  if (w.length > 2 || /[^\x00-\x7f]/.test(w)) for (let k = 0; k < vocab.length; k++) if (vocab[k].indexOf(w, 1) > 0) give(k, 34);
  if (loose) {
    const max = w.length < 4 ? 0 : w.length < 8 ? 1 : 2, q = sound(w), qm = mask(w);
    for (let k = 0; k < vocab.length; k++) {
      const v = vocab[k];
      if (q.length > 2 && sounds[k].startsWith(q)) give(k, sounds[k] === q ? 58 : 44);
      if (!max || v.length < w.length - max || bits(qm & ~masks[k]) > max) continue;
      let d = v.length <= w.length + max ? slips(w, v, max) : 99;
      if (d > 1 && last && w.length > 4 && v.length > w.length) d = Math.min(d, slips(w, v.slice(0, w.length), max) + .5);
      if (d <= max + .5) give(k, 54 - 14 * d);
    }
  }
  return s;
}
// Small files that are only loaded when they are needed. They name films by their row on this page, so they carry the page's stamp.
const asks = new Map;
function extra(file) {
  if (!asks.has(file)) asks.set(file, new Promise((yes, no) => { const s = document.createElement('script'); s.src = `${file}?v=${D.stamp}`; s.onload = yes; s.onerror = () => { asks.delete(file); s.remove(); no(); }; document.head.append(s); }));
  return asks.get(file);
}
// Rows are written as two of the 90 signs from # to ~, without \ and `.
const digit = c => c - 35 - (c > 92) - (c > 96), row = (s, k) => digit(s.charCodeAt(k)) * 90 + digit(s.charCodeAt(k + 1));
const shelf = s => { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)) % 4294967296; return h % 256; };

/* ---------- people in the search box ---------- */
// Files that the current search still misses. It is drawn with what is there, and again once they have arrived.
const want = new Set, have = (folder, name, n) => { const v = window[name]?.[n]; if (v === undefined) want.add(`${folder}/${n}.js`); return v; };
// The names lie in 256 files, sorted by the first three letters of each word. The longest word typed decides which file is needed. File 999 holds the best-known people.
const nameFile = ws => { const w = ws.filter(w => !SMALL.has(w)).sort((a, b) => b.length - a.length)[0]; return w?.length > 1 ? shelf(w.slice(0, 3)) : -1; };
function nameList(n) {
  if (n < 0) return []; const v = have('names', 'NAMES', n); if (typeof v !== 'string') return v || [];
  return window.NAMES[n] = v.split('\n').filter(Boolean).map(l => {
    const [name, at, jobs] = l.split('|', 3), start = name.length + at.length + jobs.length + 3; let end = start; while (end < l.length && l[end] !== '|') end += 2;   // A row can hold a | itself, but only as its second sign.
    const [also, by, woman] = l.slice(end + 1).split('|'); return {name, at: at || address(name), jobs, rows: l.slice(start, end), by: by && by.split(','), woman, keys: [name, ...also ? also.split('/') : []].map(words)};
  });
}
// Everybody who may be meant, as [how sure, person]: 3 is the full name, 2 whole words of it, 1 its beginning, 0 a guess at the spelling. The files hold the best-known people first.
function folk(ws, guess) {
  const all = nameList(nameFile(ws)), one = ws.join(''), out = [];
  for (const p of all) {
    let sure = 0;
    for (const k of p.keys) {
      const left = [...k]; let whole = 0, ok = true;
      for (const w of ws) { let j = left.indexOf(w); if (j >= 0) whole++; else j = left.findIndex(x => x.startsWith(w)); if (j < 0) { ok = false; break; } left.splice(j, 1); }
      const same = k.join('');
      sure = Math.max(sure, same === one ? 3 : ok ? whole < ws.length ? 1 : left.length ? 2 : 3 : one.length > 3 && same.startsWith(one) ? 1 : 0);
    }
    if (sure) out.push([sure, p]);
  }
  if (guess && !out.length && one.length > 4) for (const p of all) if (p.keys.some(k => ws.every(w => k.some(x => sound(x) === sound(w) || w.length > 4 && Math.abs(x.length - w.length) < 2 && slips(w, x, 1) < 2)))) out.push([0, p]);
  return out.sort((a, b) => b[0] - a[0]);
}
let crowdOf = null, crowd = [];
const people = q => q === crowdOf ? crowd : (crowdOf = q, crowd = folk(words(q), true));
const filmsOf = (p, job) => { const out = []; for (let k = 0; k < p.rows.length; k += 2) if (!job || [...job].some(j => (p.by ? p.by[k / 2] : p.jobs).includes(j))) out.push(row(p.rows, k)); return out; };

/* ---------- what a sentence asks for ---------- */
// "Tamil thrillers with music by Anirudh" is taken apart into a language, a genre and a person with a job, and a film has to fit all of them.
const FILLER = new Set('the a an of and in to for with by from on at is are was were who whose what which that it its some any all best top good great new latest movie movies film films cinema flick flicks show me find about featuring has have his her their where 2026'.split(' '));
const CUE = {}; for (const [k, s] of Object.entries({d: '+director +directed +directs +direction +filmmaker', c: '+actor +cast +acted +acting starring star hero heroine lead', m: '+composer +composed +scored +musicdirector +musicby music song soundtrack score bgm', ws: '+writer +wrote +written +screenwriter screenplay script story'})) for (const w of s.split(' ')) CUE[w.replace('+', '')] = [k, w[0] === '+'];
CUE.actress = CUE.actresses = ['c', true, true];
const NICK = {srk: 'shah rukh khan', rdj: 'robert downey jr', arr: 'a r rahman', fafa: 'fahadh faasil', dq: 'dulquer salmaan', thalaivar: 'rajinikanth', thalapathy: 'c joseph vijay'};
const ALIAS = {bollywood: 'Hindi', kollywood: 'Tamil', tollywood: 'Telugu', mollywood: 'Malayalam', sandalwood: 'Kannada', nollywood: 'Nigeria', hollywood: 'United States', american: 'United States', usa: 'United States', british: 'United Kingdom', uk: 'United Kingdom', indian: 'India', kdrama: 'Korean', southkorean: 'South Korea', nigerian: 'Nigeria', mexican: 'Mexico', brazilian: 'Brazil', australian: 'Australia', canadian: 'Canada', egyptian: 'Egypt', irish: 'Ireland', pakistani: 'Pakistan', bangladeshi: 'Bangladesh', argentinian: 'Argentina', iranian: 'Iran', belgian: 'Belgium', austrian: 'Austria',
  scifi: 'Science fiction', funny: 'Comedy', romantic: 'Romance', lovestory: 'Romance', animated: 'Animation', cartoon: 'Animation', anime: 'Japanese Animation', biopic: 'Biography', biographical: 'Biography', historical: 'History', musical: 'Music', kid: 'Family', kids: 'Family', children: 'Family', doc: 'Documentary', docu: 'Documentary', religious: 'Religion', short: 'Short film', romcom: 'Romance Comedy', farsi: 'Persian', oriya: 'Odia'};
// The same rule as in taste/sense.py.
const single = w => w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w;
let KIND; const kindOf = w => {
  if (!KIND) { KIND = new Map; const by = new Map; for (const [k, idx] of [['countries', CI], ['langs', LI], ['genres', GI]]) D[k].forEach((v, n) => { by.set(v, [idx, n]); KIND.set(words(v).join(''), [[idx, n]]); }); for (const k in ALIAS) { const v = by.has(ALIAS[k]) ? [ALIAS[k]] : ALIAS[k].split(' '); if (v.every(x => by.has(x))) KIND.set(k, v.map(x => by.get(x))); } }
  return KIND.get(w) || KIND.get(single(w));
};
// The films an everyday word is about, the best first. They are worked out beforehand (taste/sense.py).
function sense(w) {
  w = single(w); if (w.length < 3) return ''; const n = shelf(w.slice(0, 3)); let v = have('sense', 'SENSE', n);
  if (typeof v === 'string') v = window.SENSE[n] = new Map(v.split('\n').map(l => { const k = l.indexOf('|'); return [l.slice(0, k), l.slice(k + 1)]; })); return v?.get(w) || '';
}
const rowsIn = s => { const a = []; for (let k = 0; k < s.length; k += 2) a.push(row(s, k)); return a; };
// The film with this title, or the best-known one that starts with it.
function titled(ws, whole) {
  const q = ws.join(''); if (q.length < 2) return -1; let start = -1;
  for (let i = 0; i < N; i++) { const t = tight[i].startsWith('the') && !q.startsWith('the') ? tight[i].slice(3) : tight[i]; if (t === q) return i; if (!whole && start < 0 && q.length > 4 && t.startsWith(q)) start = i; }
  return start;
}
const sharp = a => a[0]?.[0] > 1 ? a.filter(p => p[0] > 1) : a;   // Beginnings of names count only while no whole name fits.
function parse(ws) {
  const out = [], n = ws.length;
  for (let i = 0; i < n;) {
    let took = 0;
    for (let k = Math.min(4, n - i); k && !took; k--) {
      const span = ws.slice(i, i + k), w = span.join(''), cue = CUE[w] || CUE[single(w)], last = i + k === n; let x;
      if (k > 1 && (FILLER.has(span[0]) && span[0].length > 1 || FILLER.has(span[k - 1]) && span[k - 1].length > 1)) continue;
      if (cue) x = {cue: cue[0], sure: cue[1], woman: cue[2], many: /s$/.test(w) && w !== 'actress'};
      else if (k === 1 && FILLER.has(w)) x = {fill: w};
      else if (k === 1) x = {kinds: kindOf(w), sense: sense(w), folk: w.length > 2 ? sharp(folk(span).filter(p => p[0] > (kindOf(w) ? 2 : 1) || last && w.length > 3 && !kindOf(w))) : []};
      else {
        const kinds = kindOf(w), who = kinds ? [] : folk(span).filter(p => p[0] > 1 || last && w.length > 5), s = kinds || who.length ? '' : sense(w);
        if (kinds || s) x = {kinds, sense: s, folk: []}; else if (who.length) x = {full: true, folk: who.filter(p => p[0] === who[0][0]).slice(0, 6)};
      }
      if (x) { x.ws = span; out.push(x); took = k; }
    }
    i += took;
  }
  return out;
}
const fame = i => 24 * Math.exp(-i / 700) + 4 * (1 - i / N);
// Returns the films that fit every part of the sentence, with the people in it, or null when it is only a title or a name.
function meaning(ws, titles, plainly) {
  const at = ws.findIndex((w, k) => (w === 'like' || w === 'similar') && k < ws.length - 1); let like = null, liked = null;
  if (at >= 0) {
    const rest = ws.slice(at + 1).filter((w, k) => k || w !== 'to'), i = titled(rest.filter(w => !['movies', 'films'].includes(w))), who = folk(rest).filter(p => p[0] > 1), next = i => { const p = Math.floor(i / PART), v = have('alike', 'ALIKE', p); return v ? rowsIn((typeof v === 'string' ? window.ALIKE[p] = v.split('\n') : v)[i % PART]) : []; };
    if (who[0]?.[0] === 3 || i < 0 && who.length) { liked = who[0][1]; like = new Map; const own = filmsOf(liked).slice(0, 8); for (const x of own) next(x).forEach((j, k) => like.set(j, Math.max(like.get(j) || 0, 74 - 4 * k))); for (const x of own) like.set(x, 100); }
    else if (i >= 0) { like = new Map(next(i).map((j, k) => [j, 100 - 4 * k])); }
    if (like) ws = ws.slice(0, at);
  }
  const rest = a => { a = a.flatMap(x => x.ws); while (a.length > 1 && FILLER.has(a[0])) a.shift(); return a; };   // The words of a title, without "of the" before it.
  const all = parse(ws), solid = all.filter(x => !x.fill); let bound = 0;
  // A job belongs to the names after it ("music by Anirudh"), else to the one before it ("Anirudh songs").
  const fits = (x, c) => x && !x.cue && !x.fill && !x.job && x.folk.some(([, p]) => [...c.cue].some(j => p.jobs.includes(j)));
  for (const c of all.filter(x => x.cue)) {
    const after = all.indexOf(c) + 1; if (['of', 'from', 'in'].includes(all[after]?.fill) && titled(rest(all.slice(after))) >= 0) continue;   // "Composer of King" asks about the film.
    let k = all.indexOf(c) + 1, hit = 0; while (all[k]?.fill && !['and'].includes(all[k].fill)) k++;
    for (; fits(all[k], c); k++) { all[k].job = c.cue; hit++; if (all[k + 1]?.fill === 'and') k++; }
    if (!hit) { k = all.indexOf(c) - 1; if (fits(all[k], c) && (all[k].full || !all[k].kinds && !(c.sure && c.many))) { all[k].job = c.cue; hit++; } }
    if (hit) { c.done = true; bound++; }
  }
  let parts = solid.filter(x => !x.cue); const free = solid.filter(x => x.cue && !x.done), next = c => ['of', 'from', 'in'].includes(all[all.indexOf(c) + 1]?.fill); let film = -1, ask = free.find(c => c.sure || next(c));
  // "Cast of Ramayana", "who directed Peddi": the answer is people.
  if (ask && !bound && parts.length && !(parts.every(x => x.kinds) && ask.many)) { const k = all.indexOf(ask), right = all.slice(k + 1); film = titled(rest(right.length ? right : all.slice(0, k)), ask.many && !next(ask)); }
  if (film >= 0) {
    const f = have('film', 'CREW', Math.floor(film / FEW)), c = f?.[film % FEW] || [], who = [...ask.cue].flatMap(j => c[{c: 0, d: 1, w: 2, s: 3, m: 4}[j]] || []).map(person).filter((p, k, a) => a.findIndex(x => x.at === p.at) === k).slice(0, 12);
    const score = new Float32Array(N); score[film] = 200; return {score, n: 1, who: who.map(p => ({...p, jobs: ask.cue[0]})), clear: true};
  }
  const loose = free.filter(c => c !== ask || !(ask.many || ask.woman)); for (const c of loose) { const w = c.ws.join(''); parts.push({ws: c.ws, kinds: kindOf(w), sense: sense(w), folk: []}); }   // "Music" and "story" without a name are ordinary words.
  if (loose.includes(ask)) ask = null;
  if (!parts.length && !like) { if (!ask) return null; const who = best(ask), score = new Float32Array(N); let n = 0; for (const p of who) for (const i of filmsOf(p, ask.cue)) if (!score[i]) { score[i] = 40 + fame(i); n++; } return {score, n, who, clear: true}; }
  const clear = bound || like || ask || parts.some(x => x.kinds || x.full && x.folk[0][0] > 1 || x.sense && x.ws.length > 1);
  if (!clear && (titles >= 3 || plainly || parts.length < 2 && !parts[0].sense && !(parts[0].folk[0]?.[0] > 1))) return null;
  const by = new Map, weigh = x => {
    const s = new Float32Array(N), give = (i, v) => { if (v > s[i]) s[i] = v; };
    if (!x.job && !x.full) {
      const h = hits(x.ws.join(''), false, false), known = x.kinds || x.sense || x.folk.length; for (let i = 0; i < N; i++) if (h[i] > (known ? 90 : 0)) s[i] = h[i];
      if (x.kinds) for (let i = 0; i < N; i++) if (x.kinds.every(([idx, n]) => idx[i].includes(n))) give(i, 60);
      if (x.sense) { const a = rowsIn(x.sense); a.forEach((i, k) => give(i, 70 - 32 * k / a.length)); }
    }
    let k = 0; for (const [sure, p] of x.folk) { const a = filmsOf(p, x.job); if (!a.length) continue; for (const i of a) { give(i, sure === 3 ? 95 : Math.max(45, (x.full || x.job ? 88 : 66) - 2 * k)); by.has(i) ? by.get(i).add(p) : by.set(i, new Set([p])); } if (++k > 14) break; }
    return s;
  };
  const each = parts.map(weigh); if (like) { const s = new Float32Array(N); for (const [i, v] of like) s[i] = v; each.push(s); }
  const join = a => { const score = new Float32Array(N); let n = 0; for (let i = 0; i < N; i++) { let t = 0; for (const e of a) { if (!e[i]) { t = 0; break; } t += e[i]; } if (t) { score[i] = t / a.length + (like ? fame(i) / 6 : fame(i)); n++; } } return {score, n}; };
  let r = join(each), near = false;
  // "Serial killer" with nothing found: films about a killer come close.
  if (!r.n && !want.size && parts.some(x => x.sense && x.ws.length > 1)) { parts.forEach((x, j) => { if (x.sense && x.ws.length > 1) for (const w of x.ws) rowsIn(sense(w)).forEach((i, k) => { if (!each[j][i]) each[j][i] = 40 - k / 10; }); }); r = join(each); near = !!r.n; }
  // When nothing fits everything, one part gives way: a subject before a person.
  if (!r.n && clear && each.length > 1 && !want.size) { const drop = each.map((_, j) => [!parts[j] || parts[j].job || parts[j].full ? 0 : parts[j].kinds || parts[j].folk.length ? 1 : 2, join(each.filter((_, k) => k !== j))]).filter(d => d[1].n).sort((a, b) => b[0] - a[0] || a[1].n - b[1].n)[0]; if (drop) { r = drop[1]; near = true; } }
  const who = new Map; for (const x of parts) for (const [, p] of x.folk) if (filmsOf(p, x.job).some(i => r.score[i])) who.set(p.at, p);
  return {...r, near, clear, by, who: ask ? best(ask, r.score) : [...liked ? [liked] : [], ...who.values()].slice(0, 12)};
}
// The best-known people of a job, among these films when some are given: "Malayalam actors".
function best(ask, score) {
  const out = []; for (const p of nameList(999)) if (!ask.woman || p.woman) { let s = 0; for (const i of filmsOf(p, ask.cue)) if (!score || score[i]) s += 1 / (1 + i / 300); if (s) out.push([s, p]); }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]);
}
let asked = '', answer = null;
const via = new Map;   // Films found through a person, and that person's name.
// Returns one score per film, or null when nothing was typed. "near" says the match is a guess at the spelling.
function search(q) {
  if (q === asked) return answer;
  asked = q; via.clear(); want.clear(); let ws = words(q).flatMap(w => NICK[w]?.split(' ') || w); if (!ws.length) return answer = null;
  if (ws.length > 1 && ws.every(w => w.length === 1)) ws = [ws.join('')];   // "G.D.N" is one name.
  index();
  const key = ws.filter(w => !SMALL.has(w)), need = key.length ? key : ws, phrase = ws.join(''), whole = new Float32Array(N);
  if (phrase.length > 1) for (let p = IX.text.indexOf(phrase); p >= 0; p = IX.text.indexOf(phrase, p + 1)) {
    let lo = 0, hi = N; while (lo < hi) { const m = lo + hi + 1 >> 1; IX.at[m] <= p ? lo = m : hi = m - 1; }
    const start = p === IX.at[lo], end = IX.text[p + phrase.length] === '\n';
    whole[lo] = Math.max(whole[lo], start ? end ? 160 : 72 : phrase.length > 3 ? 26 : 0);
  }
  const run = (loose, all = true) => {
    const each = need.map((w, k) => hits(w, loose, k === need.length - 1)), out = new Float32Array(N); let n = 0;
    for (let i = 0; i < N; i++) {
      let s = 0, m = 0; for (const e of each) if (e[i]) { s += e[i]; m++; }
      if (all ? m < each.length && !whole[i] : !m) continue;
      out[i] = s / each.length + whole[i] + (all ? 0 : m * 40) + 24 * Math.exp(-i / 700) + 4 * (1 - i / N); n++;
    }
    return {score: out, n};
  };
  let r = run(false), near = false;
  // The films of the person who is meant follow the titles. When hardly any title fits, a surname is enough.
  let exact = false; for (let i = 0; i < N && !exact; i++) exact = whole[i] >= 160;
  const lone = ws.length === 1 && !exact && !kindOf(ws[0]), who = people(ws.join(' ')).filter(p => p[0] > 2 || ws.length > 1 || !sense(ws[0])), full = who.filter(p => p[0] === 3).slice(0, 6), meant = lone ? who.filter(p => p[0] > 1).slice(0, 12) : full.length ? full : r.n < 3 ? who.filter(p => p[0] === 2).slice(0, 12) : [];
  for (const [, p] of meant) for (let k = 0; k < p.rows.length; k += 2) { const i = row(p.rows, k); if (!r.score[i]) { r.score[i] = (lone ? 72 : 40) + fame(i); r.n++; via.set(i, p.name); } }
  if (r.n < 3 && !meant.length) {
    const l = run(true);
    if (l.n > r.n) { // Guesses stay only if they come close to the best match, so an exact title is not followed by noise.
      let top = 0; for (const s of l.score) if (s > top) top = s;
      for (let i = 0; i < N; i++) if (l.score[i] && l.score[i] < top * .55 && !r.score[i]) { l.score[i] = 0; l.n--; }
      near = !r.n; r = l;
    }
  }
  // A sentence: the films that fit all of it, after a title that is written just like it.
  const m = (ws.length > 1 || CUE[ws[0]]?.[1] || CUE[single(ws[0])]?.[1] || ALIAS[ws[0]]) && !(who[0]?.[0] > 1) ? meaning(ws, r.n, who.length || whole.some(v => v)) : null;
  if (m && (m.clear || !exact)) {
    if (m.score && m.n) { for (let i = 0; i < N; i++) if (whole[i] >= 72 && r.score[i] && m.who?.length !== 1) { if (!m.score[i]) m.n++; m.score[i] = Math.max(m.score[i], r.score[i]); } via.clear(); m.by?.forEach((a, i) => { if (m.score[i]) via.set(i, [...a].slice(0, 2).map(p => p.name).join(', ')); }); r = m; near = m.near; }
    return answer = {...r, near, who: m.who?.length ? m.who : null};
  }
  // One word also finds the films that are about it, below those that have it in the title.
  if (ws.length === 1 && !kindOf(ws[0]) && !near) { let a = rowsIn(sense(ws[0])); if (exact && a.length < 200) a = []; a.forEach((i, k) => { if (!r.score[i]) { r.score[i] = 30 - 25 * k / a.length + fame(i) / 8; r.n++; } }); }
  if (!r.n && need.length > 1) { r = run(true, false); near = true; }
  return answer = {...r, near, who: ws.join(' ') === words(q).join(' ') ? null : who.map(p => p[1]).slice(0, 12)};
}

/* ---------- sorting and filtering ---------- */
const abc = new Intl.Collator('en', {numeric: true, sensitivity: 'base'}), done = {};
const plain = s => { const f = fold(s); return f.replace(/^(the|an?) (?=\S)/, '').replace(/^[^\p{L}\p{N}]+/u, '') || f; };
let KEYS; const keys = () => KEYS ||= T.map(plain);
// Each order is worked out once and kept, so changing the sort afterwards costs nothing.
function order(k) {
  if (done[k]) return done[k];
  const a = Array.from({length: N}, (_, i) => i);
  if (k === 'new' || k === 'old') { const v = DATE.map(d => d.length > 1 ? +d.padEnd(4, '0') : 0), s = k === 'new' ? -1 : 1; a.sort((x, y) => !v[x] - !v[y] || s * (v[x] - v[y]) || x - y); }
  else if (k === 'az') { const t = keys(); a.sort((x, y) => abc.compare(t[x], t[y])); }
  else if (k === 'za') return done[k] = [...order('az')].reverse();
  else if (k === 'dir') a.sort((x, y) => !DIR[x] - !DIR[y] || abc.compare(DIR[x], DIR[y]) || x - y);
  return done[k] = a;
}
const LABEL = {'?': 'Not known', yes: 'With a poster', no: 'Without a poster'}, NAMES = {lang: 'Language', country: 'Country', genre: 'Genre', poster: 'Poster'}, NONE = {lang: '', country: '', genre: '', poster: ''};
const START = {q: '', lang: '', country: '', genre: '', poster: '', sort: 'known', view: 'grid', film: '', who: '', go: ''}, ONLY = ['country', 'genre', 'poster'];
let S = {...START};
const inn = (idx, list, v) => { const k = list.indexOf(v); return v === '?' ? i => !idx[i].length : i => idx[i].includes(k); };
const TEST = {lang: v => inn(LI, D.langs, v), country: v => inn(CI, D.countries, v), genre: v => inn(GI, D.genres, v), poster: v => i => (v === 'yes') === !!IMG[i]};
function pick(skip) {
  const f = search(S.q), t = Object.keys(TEST).filter(k => S[k] && k !== skip).map(k => TEST[k](S[k]));
  let a = S.sort === 'known' && !f ? guess.order() : order(S.sort); if (!f && votes() && V.ratings.size) { const r = new Set([...V.ratings.keys()].map(s => where.get(s))); a = a.filter(i => !r.has(i)); } if (f) a = a.filter(i => f.score[i]); for (const g of t) a = a.filter(g);
  return f && S.sort === 'known' ? (a === done.known ? [...a] : a).sort((x, y) => f.score[y] - f.score[x]) : a;
}

/* ---------- cards ---------- */
const HUE = {Horror: 22, Thriller: 215, Crime: 235, Action: 38, War: 95, Western: 58, Comedy: 75, Family: 85, Animation: 175, Adventure: 150, Fantasy: 165, 'Science fiction': 200, Documentary: 120, History: 65, Biography: 50, Romance: 5, Drama: 245, Music: 15, Mystery: 225, Sport: 135}, SPARE = [25, 55, 90, 140, 190, 230];
const hue = i => { for (const g of GI[i]) { const h = HUE[D.genres[g]]; if (h !== undefined && D.genres[g] !== 'Drama') return h; } return GI[i].length ? 245 : SPARE[(T[i].length * 7 + T[i].charCodeAt(0)) % 6]; };
const titleCard = i => `<span class="title${T[i].length > 44 ? ' s' : T[i].length > 20 ? ' m' : ''}" style="--h:${hue(i)}"><b>${esc(T[i])}</b></span>`;
const hexes = i => TINT[i].replace('!', '').replace(/./g, c => (c * 2 + 1).toString(16));   // Stored as 0 to 7 per channel.
const tint = i => { const t = hexes(i), a = '#' + t.slice(0, 3), c = '#' + t.slice(3); return t ? `--a:${a};--b:color-mix(in srgb,${a},${c});--c:${c}` : ''; };
const frame = (i, img, odd = TINT[i].endsWith('!')) => `<span class="poster${odd ? ' fit' : ''}" style="${tint(i)}${odd ? esc(`;--pic:url("${art(i)}")`) : ''}">${IMG[i] ? img : titleCard(i)}</span>`;
const mark = i => { const ws = S.q && words(S.q); if (!ws || !ws.length) return esc(T[i]);
  return T[i].split(/([\p{L}\p{N}\p{M}'’]+)/u).map((p, k) => { if (!(k % 2)) return esc(p); const f = fold(p), w = ws.filter(w => f.startsWith(w)).sort((a, b) => b.length - a.length)[0]; return w ? f.length === p.length ? `<mark>${esc(p.slice(0, w.length))}</mark>${esc(p.slice(w.length))}` : `<mark>${esc(p)}</mark>` : esc(p); }).join(''); };
const kind = i => [names('langs', LI[i]).join(', '), names('genres', GI[i]).slice(0, 2).join(', ')].filter(Boolean).join(' · ');
const why = i => via.has(i) ? `<mark>${esc(via.get(i))}</mark>` : esc(kind(i));   // The person's name, when that is why the film is here.
// In the list: 500 px where the screen can show it, the light copy anywhere else.
let fine = false;
const card = i => art(i, fine && !'=!'.includes(IMG[i][0]) && !(OWN.has(i) && uncut(i)) ? 1 : 0);
// Our own copy stands there at once, and the 500 px one takes its place when it has arrived.
function finer(m, i) { if (!fine || !OWN.has(i) || !uncut(i) || '=!'.includes(IMG[i][0])) return; const o = new Image; o.fetchPriority = 'low'; o.src = art(i, 1); o.decode().then(() => { if (!m.isConnected || !m.getAttribute('src')) return; m.t = performance.now(); m.src = o.src; }, () => {}); }
const inside = i => `<a class="card" href="#film=${slug(i)}">${frame(i, `<img alt="" decoding="async" data-src="${esc(art(i))}">`)}<span class="text"><span class="name">${mark(i)}</span><span class="when">${why(i)}</span></span></a>${starry(i) ? stars(i) : votes() ? '<p class="notyet">Not out yet</p>' : ''}`;
const slug = i => SLUG[i] || address(T[i]);

/* ---------- the list: only the cards near the screen exist ---------- */
const list = $('list'), made = new Map;
let shown = [], cols = 2, rowH = 0, top0 = 0, dock0 = 0, from = -1, to = -1, lastY = 0, lastT = 0, speed = 0, settle, spell = '';
for (const li of list.children) { li.i = +li.dataset.i; made.set(li.i, li); }
function measure() {
  const cs = getComputedStyle(list), gap = parseFloat(cs.rowGap) || 0, w = list.clientWidth;
  cols = cs.gridTemplateColumns.split(' ').length;
  fine = S.view !== 'list' && !navigator.connection?.saveData && (w - parseFloat(cs.columnGap) * (cols - 1)) / cols * devicePixelRatio > 330;
  rowH = S.view === 'list' ? 80 : (w - parseFloat(cs.columnGap) * (cols - 1)) / cols * 1.5 + (votes() ? 96 : 68) + gap;
  top0 = list.getBoundingClientRect().top + scrollY; dock0 = $('lead').offsetTop + $('lead').offsetHeight;
  list.style.height = Math.max(0, Math.ceil(shown.length / cols) * rowH - gap) + 'px'; list.style.boxSizing = 'border-box';
}
function node(i) {
  let li = made.get(i);
  if (li) { made.delete(i); const g = li.querySelector('.rate'); if (g) paint(g); } else { li = document.createElement('li'); li.i = i; li.innerHTML = inside(i); }
  made.set(i, li); return li;
}
function render(force) {
  const y = scrollY - top0, h = innerHeight, a = Math.max(0, Math.floor((y - h * .8) / rowH)) * cols, b = Math.min(shown.length, Math.max(cols, Math.ceil((y + h * 1.9) / rowH) * cols));
  if (!force && a === from && b === to) return;
  from = a; to = b; list.style.paddingTop = a / cols * rowH + 'px';
  const want = shown.slice(a, b), keep = new Set(want);
  for (const li of [...list.children]) if (!keep.has(li.i)) { const m = li.querySelector('img[src]:not(.in)'); if (m) { m.dataset.src = m.src; m.removeAttribute('src'); } li.remove(); }   // Stops downloads nobody is waiting for.
  let at = list.firstElementChild;
  want.forEach((i, k) => { const li = node(i); li.ariaPosInSet = a + k + 1; li.ariaSetSize = shown.length; if (li === at) at = at.nextElementSibling; else list.insertBefore(li, at); });
  for (const i of made.keys()) { if (made.size < 260) break; if (!keep.has(i)) made.delete(i); }
}
// Posters on screen are asked for first, then the ones just past it. During a fast fling nothing is asked for until it slows.
function fetchPosters() {
  const h = innerHeight, late = [];
  for (const li of list.children) { const m = li.querySelector('img[data-src]'); if (!m) continue; const r = li.getBoundingClientRect(); r.bottom > 0 && r.top < h ? ask(m, 'high') : late.push(m); }
  late.forEach(m => ask(m, 'low'));
}
function ask(m, p) {
  m.fetchPriority = p; m.t = performance.now(); const { i } = m.closest('li'); m.src = card(i); m.removeAttribute('data-src'); race(m, i); finer(m, i);
}
// The light copy goes first. Wikipedia can take seconds to make one that nobody has looked at lately, so the original joins in and whichever arrives first is shown.
// While other posters keep arriving the line is only busy, and a heavier file would slow them all down, so the original waits until they go quiet.
let came = 0;
function race(m, i, since = performance.now(), wait = 1200) {
  if (IMG[i][0] !== '=') { setTimeout(() => { if (m.isConnected && m.getAttribute('src') && !m.complete && !m.previousElementSibling) m.insertAdjacentHTML('beforebegin', titleCard(i)); }, 1500); return; }   // Slow: show the title until it is here.
  const waits = () => m.isConnected && m.getAttribute('src') && !m.complete && !m.again;
  setTimeout(() => {
    if (!waits()) return; const t = performance.now();
    if (t - since < 4000 && (t - came < 500 || navigator.connection?.saveData)) return race(m, i, since, 300);
    const o = new Image; o.onload = () => { if (waits()) { m.again = true; m.src = o.src; } }; o.src = art(i, true);
  }, wait);
}
let ok = 0, bad = 0;
document.addEventListener('load', e => { const m = e.target; if (m.tagName !== 'IMG') return; came = performance.now(); if (!still.matches && came - (m.t || 0) > 60) m.classList.add('soft'); m.classList.add('in'); if (m.previousElementSibling?.matches('.title,.face>b')) m.previousElementSibling.remove(); if (!ok++) $('blocked').hidden = true; }, true);
document.addEventListener('error', e => { const m = e.target; if (m.tagName !== 'IMG' || !m.closest('.poster')) return; const i = m.closest('li')?.i ?? openFilm; if (++bad > 5 && !ok) $('blocked').hidden = false; if (i < 0) return;
  if (!m.again && IMG[i][0] === '=') { m.again = true; m.src = art(i, true); return; }
  // Wikipedia turns visitors away for a moment when they ask for a lot at once, so ask again a little later. Until then the card shows its title.
  m.removeAttribute('srcset'); m.tries = (m.tries || 0) + 1; if (m.tries === 1) m.insertAdjacentHTML('beforebegin', titleCard(i));
  if (m.tries < 4) setTimeout(() => { if (m.isConnected) m.src = art(i, true); }, 1500 * m.tries); else m.remove(); }, true);

/* ---------- dock and scrolling ---------- */
let turnY = 0;
// Browsers send one scroll event per frame, just before drawing, so the cards are ready in the same frame.
function onScroll() {
  if (S.go || swiping()) return;
  const t = performance.now(), y = scrollY, dy = y - lastY; speed = Math.abs(dy) / Math.max(1, t - lastT); lastY = y; lastT = t;
  render();
  if (speed < 3) fetchPosters();
  clearTimeout(settle); settle = setTimeout(fetchPosters, 110);
  if (Math.sign(dy) !== Math.sign(y - turnY - dy)) turnY = y - dy;
  const d = $('dock').classList, past = y > dock0; d.toggle('stuck', past); if (!past) d.remove('tuck'); else if (y - turnY > 40) d.add('tuck'); else if (turnY - y > 24) d.remove('tuck');
  $('up').classList.toggle('on', y > innerHeight * 2);
  if (!$('az').hidden) letterAt();
}

/* ---------- drawing a new result ---------- */
const QUICK = ['English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam', 'Kannada', 'Bengali', 'Marathi', 'Gujarati', 'Spanish', 'French', 'Japanese', 'Korean'];
const chips = new Map; let counted = 0, rolling;
function buildChips() {
  $('langs').innerHTML = '<span class="pill" id="pill"></span>' + ['', ...QUICK].map(l => `<button type="button" data-v="${l}">${l || 'All'}</button>`).join('');
  for (const b of $('langs').querySelectorAll('button')) chips.set(b.dataset.v, b);
}
function movePill() { const b = chips.get(S.lang), p = $('pill'); p.style.setProperty('--w', b ? b.offsetWidth + 'px' : 0); if (b) { p.style.setProperty('--x', b.offsetLeft + 'px'); p.style.setProperty('--y', b.offsetTop - 2 + 'px'); } }
function roll(n) {
  const el = $('count').querySelector('strong'); if (!el) return; cancelAnimationFrame(rolling); const a = counted, t0 = performance.now(); counted = n;
  if (still.matches || a === n) return el.textContent = num(n);
  const step = t => { const k = Math.min(1, Math.max(0, t - t0) / 320), e = 1 - (1 - k) ** 3; el.textContent = num(Math.round(a + (n - a) * e)); if (k < 1) rolling = requestAnimationFrame(step); }; step(t0);
}
// The people who fit what was typed, above the films. One tap opens their page.
const JOB = {c: 'Actor', d: 'Director', w: 'Writer', s: 'Writer', m: 'Composer'}, jobs = s => [...new Set([...s].map(k => JOB[k]))].join(', ').replace(/, \w/g, x => x.toLowerCase());
const face = name => { const w = name.split(/[\s.]+/).filter(Boolean); return `<b>${esc([w[0], w.length > 1 ? w[w.length - 1] : ''].map(x => [...x || ''][0] || '').join('').toUpperCase())}</b>`; }, shade = name => `--h:${shelf(name) * 1.4 | 0}`;
let rail = '';
function faces() {
  const typed = words(S.q).join('').length, a = !S.q ? [] : search(S.q)?.who || people(S.q).filter(([sure]) => sure > 2 || (sure !== 1 || typed > 3) && (/\s/.test(S.q) || !sense(fold(S.q)) && !kindOf(fold(S.q)))).slice(0, 12).map(x => x[1]);
  const h = a.map(p => `<a href="#who=${esc(p.at)}"><span class="face" style="${shade(p.name)}">${face(p.name)}</span><span><b>${esc(p.name)}</b><small>${jobs(p.jobs)}</small></span></a>`).join('');
  if (h !== rail) { $('crowd').innerHTML = rail = h; $('crowd').scrollLeft = 0; } $('crowd').hidden = !h; rails($('crowd').parentNode);
}
// Every filter in use is shown above the list and goes away with one tap.
let tagged = '';
function tags(used) {
  const now = used.map(k => k + S[k]).join('|'); if (now === tagged) return; const old = tagged.split('|'); tagged = now; $('on').hidden = !used.length;
  $('on').innerHTML = used.map(k => `<button type="button" data-k="${k}" aria-label="Remove filter: ${esc(LABEL[S[k]] || S[k])}"${old.includes(k + S[k]) ? ' style="animation:none"' : ''}>${S[k] === '?' ? NAMES[k] + ' not known' : esc(LABEL[S[k]] || S[k])}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`).join('') + (used.length > 1 ? '<button class="all" type="button">Clear all</button>' : '');
}
function draw(move) {
  if (S.go || swiping()) return save();   // Another screen is showing; place() draws the list when it comes back.
  const before = new Map; if (move && !still.matches) for (const li of list.children) { const r = li.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) before.set(li.i, r); }
  search(S.q); const mode = [S.view, S.q, via.size].join('|'); if (mode !== spell) { for (const [i, li] of made) if (spell) { li.querySelector('.name').innerHTML = mark(i); li.querySelector('.when').innerHTML = why(i); } spell = mode; }
  shown = pick(); list.classList.toggle('rows', S.view === 'list');
  const f = search(S.q), n = shown.length;
  const c = new Map; for (const i of S.lang ? pick('lang') : shown) { for (const l of LI[i]) c.set(l, (c.get(l) || 0) + 1); c.set('', (c.get('') || 0) + 1); }
  for (const [v, b] of chips) { const k = c.get(v && D.langs.indexOf(v)) || 0; b.setAttribute('aria-pressed', S.lang === v); b.hidden = !k && S.lang !== v && !!v; }
  movePill();
  $('count').innerHTML = `<strong>${num(counted)}</strong> ${S.lang && S.lang !== '?' ? esc(S.lang) + ' ' : ''}${n === 1 ? 'movie' : 'movies'}${f?.near && n ? `, closest to “${esc(S.q)}”` : ''}`; roll(n);
  const used = (S.lang && !chips.has(S.lang) ? ['lang'] : []).concat(ONLY.filter(k => S[k])), on = used.length;
  { const b = $('filter'); b.querySelector('.n')?.remove(); if (on) b.insertAdjacentHTML('beforeend', `<span class="n">${on}</span>`); b.ariaLabel = on ? `Filters, ${on} on` : 'Filters'; }
  tags(used); faces();
  $('sort').options[0].textContent = S.q ? 'Best match' : guess.on() ? 'For you' : 'Best known'; $('sort').value = S.sort; $('sortname').textContent = $('sort').selectedOptions[0].textContent;
  if ($('q').value.trim() !== S.q) $('q').value = S.q; $('wipe').classList.toggle('on', !!S.q);
  $('vgrid').setAttribute('aria-pressed', S.view === 'grid'); $('vrows').setAttribute('aria-pressed', S.view === 'list');
  $('none').hidden = !!n; $('nonetext').textContent = n ? '' : S.q ? `Nothing matches “${S.q}”${S.lang || on ? ' with these filters' : ''}. You can search by title, person, language, genre or subject, also together, like “Tamil thriller Anirudh”.` : 'Nothing matches these filters.';
  $('rows').hidden = !!(S.q || S.lang || on || S.sort !== 'known');
  const az = (S.sort === 'az' || S.sort === 'za') && !S.q && n > 80; $('az').hidden = !az; document.body.classList.toggle('has-az', az); if (az) buildAz();
  measure(); const start = Math.max(0, top0 - $('dock').offsetHeight - 52); if (move && scrollY > start) scrollTo(0, start);
  render(true); fetchPosters(); document.documentElement.classList.remove('wait');
  if (before.size) for (const li of list.children) {
    const r = li.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) continue; const p = before.get(li.i);
    if (p) { const dx = p.left - r.left, dy = p.top - r.top; if (dx || dy) li.animate([{transform: `translate(${dx}px,${dy}px)`}, {transform: 'none'}], {duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)'}); }
    else li.animate([{opacity: 0, transform: 'scale(.95)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: 'ease-out'});
  }
  save();
}
const hash = o => { const p = new URLSearchParams; for (const k in o) if (o[k] !== START[k]) p.set(k, o[k]); return p.size ? '#' + p : ''; };
function save() { if (S.film || S.who) return; try { history.replaceState(null, '', hash(S) || location.pathname + location.search); } catch { links = false; /* Some previews do not allow it; only the shareable address is lost. */ } }
const set = o => { S = {...S, ...o}; draw(true); };

/* ---------- jump to a letter ---------- */
let marks = [];
const letter = i => { const c = keys()[i][0]?.toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
function buildAz() {
  marks = []; let l = ''; shown.forEach((i, k) => { const x = letter(i); if (x !== l && !marks.some(m => m[0] === x)) marks.push([x, k]); l = x; });
  $('az').innerHTML = marks.map(m => `<span>${m[0]}</span>`).join('');
}
function letterAt() { const k = Math.max(0, Math.floor((scrollY + $('dock').offsetHeight - top0) / rowH)) * cols; let j = 0; marks.forEach((m, x) => { if (m[1] <= k) j = x; }); [...$('az').children].forEach((s, x) => s.classList.toggle('on', x === j)); }
const scrub = e => { const r = $('az').getBoundingClientRect(), j = Math.min(marks.length - 1, Math.max(0, Math.floor((e.clientY - r.top - 8) / (r.height - 16) * marks.length))); scrollTo(0, top0 + Math.floor(marks[j][1] / cols) * rowH - $('dock').querySelector('.tools').offsetHeight - 6); render(); };
$('az').addEventListener('pointerdown', e => { $('az').setPointerCapture(e.pointerId); scrub(e); });
$('az').addEventListener('pointermove', e => { if (e.buttons) scrub(e); });

/* ---------- rows that go sideways ---------- */
// A finger swipes them. With a mouse there is an arrow at each end that still has films, and the row can be dragged. A trackpad and Shift with the wheel work by themselves.
const RAILS = '.row ul,.shelf1 ul,.alike ul,.stills ul,.shots ul,.crowd', mouse = matchMedia('(hover:hover) and (pointer:fine)'), turned = new ResizeObserver(a => a.forEach(e => ends(e.target)));
function ends(ul) {
  const n = ul.arrows; if (!n) return; const max = ul.scrollWidth - ul.clientWidth, [a, b] = n.children, pic = ul.querySelector('.poster,.face,img'); n.hidden = max < 12 || !ul.clientWidth; if (n.hidden) return;
  a.disabled = ul.scrollLeft < 8; b.disabled = ul.scrollLeft > max - 8; n.style.top = `${ul.offsetTop + (pic ? pic.getBoundingClientRect().top - ul.getBoundingClientRect().top + pic.offsetHeight / 2 : ul.offsetHeight / 2)}px`;
}
function rails(root) {
  if (!mouse.matches) return;
  for (const ul of root.querySelectorAll(RAILS)) {
    if (ul.arrows) { ends(ul); continue; } const n = ul.arrows = document.createElement('div'); n.className = 'ends'; n.innerHTML = `<button type="button" tabindex="-1" aria-label="Back">${'<svg aria-hidden="true"><use href="#i-left"/></svg>'}</button><button type="button" tabindex="-1" aria-label="More">${'<svg aria-hidden="true"><use href="#i-right"/></svg>'}</button>`; ul.after(n);
    n.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const by = b === n.firstChild ? -1 : 1, one = ul.closest('.shots'); ul.scrollBy({left: by * ul.clientWidth * (one ? 1 : .8), behavior: still.matches ? 'auto' : 'smooth'}); });
    ul.addEventListener('scroll', () => ends(ul), {passive: true}); turned.observe(ul); new MutationObserver(() => ends(ul)).observe(ul, {childList: true}); ends(ul);
  }
}
document.addEventListener('dragstart', e => { if (e.target.closest?.(RAILS)) e.preventDefault(); });
document.addEventListener('pointerdown', e => {
  const ul = e.pointerType === 'mouse' && !e.button && e.target.closest(RAILS); if (!ul || ul.scrollWidth - ul.clientWidth < 12) return;
  const x0 = e.clientX, s0 = ul.scrollLeft; let on = false, x = x0, t = e.timeStamp, v = 0; cancelAnimationFrame(ul.glide);
  const move = e => { if (!on && Math.abs(e.clientX - x0) < 7) return; if (!on) { on = true; ul.classList.add('held'); ul.setPointerCapture(e.pointerId); } const dt = Math.max(1, e.timeStamp - t); v = .7 * v + .3 * (x - e.clientX) / dt; x = e.clientX; t = e.timeStamp; ul.scrollLeft = s0 + x0 - x; };
  const up = e => {
    for (const [n, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) removeEventListener(n, f); if (!on) return;
    const stop = c => { c.preventDefault(); c.stopPropagation(); }; addEventListener('click', stop, {capture: true, once: true}); setTimeout(() => removeEventListener('click', stop, {capture: true}), 60);   // Letting go of a row does not open a film.
    const done = () => ul.classList.remove('held'); if (e.timeStamp - t > 90 || Math.abs(v) < .05 || still.matches) return done(); if (ul.closest('.shots')) { done(); return ul.scrollTo({left: (Math.round(s0 / ul.clientWidth) + Math.sign(v)) * ul.clientWidth, behavior: 'smooth'}); }
    let last = performance.now(); const go = now => { const dt = Math.min(40, now - last); last = now; ul.scrollLeft += v * dt; v *= Math.exp(-dt / 260); if (Math.abs(v) > .03) ul.glide = requestAnimationFrame(go); else done(); }; ul.glide = requestAnimationFrame(go);
  };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});

/* ---------- one film ---------- */
const film = $('film'), panel = $('panel'); let openFilm = -1, openWho = '', pushed = 0, leaving = false, links = true;
const CLOSE = '<div class="grip"><button class="x" type="button" aria-label="Close" autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
// A synopsis that is not our own is read when the film is opened, so it adds nothing to the page. Stremio's film catalogue has most of them, Wikipedia's first paragraph fills in.
const told = new Map;
// Synopses arrive with long dashes. Between numbers or inside a word they become a hyphen, anywhere else a comma.
const undash = s => s.replace(/(\d)\s?[\u2013-\u2015]\s?(?=\d)/g, '$1-').replace(/(\S)\u2013(?=\S)/g, '$1-').replace(/\s*(?:[\u2013-\u2015]|--)+(?=["'\u2019\u201d)]?(?:\s*$|["'\u2019\u201d)]\s))/g, '')
  .replace(/\s*(?:[\u2013-\u2015]|--)[\u2013-\u2015\s-]*/g, ', ').replace(/^, /, '').replace(/([(\u201c]), /g, '$1').replace(/([.,;:!?\u2026]), /g, '$1 ').replace(/, (?=[.,;:!?\u2026)])/g, '');
// They also come as people typed them: with stars, double spaces, no space after a full stop, no full stop at the end, or cut off after 230 characters.
const neat = s => {
  s = undash(s.replace(/^(.{230})\.\.\.$/s, (_, x) => x.match(/^.{90,}[.!?](?= )/s)?.[0] || x.slice(0, x.lastIndexOf(' ')) + '\u2026').replace(/[\u200b-\u200f\u2060\ufeff*]/g, '').replace(/\s+/g, ' ').trim())
    .replace(/([a-z\d][.!?])(?=[A-Z][a-z ])|([a-z)],)(?=[A-Za-z])/g, '$1$2 ').replace(/ +(?=[,;:!?.](?:\s|$))/g, '');
  return s.charAt(0).toUpperCase() + s.slice(1) + (/[\p{L}\d]$/u.test(s) ? '.' : '');
};
function tale(i) {
  if (!told.has(i)) told.set(i, (async () => {
    let lost = false; const get = u => fetch(u, {signal: AbortSignal.timeout?.(9000), referrerPolicy: 'no-referrer'}).then(r => r.ok ? r.json() : null).catch(() => { lost = true; });
    let text = '', from = ''; if (IMDB[i]) for (const host of ['v3-cinemeta', 'cinemeta-live']) { text = (await get(`https://${host}.strem.io/meta/movie/tt${IMDB[i]}.json`))?.meta?.description; if (text) break; }   // The first answers at once, the second takes seconds but knows a few more.
    if (!text && WIKI[i]) { text = (await get('https://en.wikipedia.org/api/rest_v1/page/summary/' + article(i).slice(30).replace(/\//g, '%2F')))?.extract; from = article(i); }
    if (!text && lost) told.delete(i);   // Tried again next time.
    const tidy = neat(text || ''); return {text: tidy, from, lost, edited: tidy !== text};
  })());
  return told.get(i);
}
// Which films are most like each film is worked out beforehand (see the taste folder), and only the result comes here: the films, nothing about why. They come in files of 500 films, and only the one that is needed is loaded.
const PART = 500, FEW = 25;
async function alike(i) {
  const p = Math.floor(i / PART); await extra(`alike/${p}.js`); const all = window.ALIKE[p], r = (typeof all === 'string' ? window.ALIKE[p] = all.split('\n') : all)[i % PART], out = [];
  for (let c = 0; c < r.length; c += 2) out.push(row(r, c)); return out;
}
function similar(i) {
  alike(i).catch(() => []).then(a => {
    if (openFilm !== i || !a.length) return; const box = film.querySelector('.alike'); box.hidden = false;
    box.innerHTML = `<h3>Similar films</h3><ul>${a.map(x => `<li><a class="card" href="#film=${slug(x)}">${frame(x, `<img alt="" loading="lazy" decoding="async" src="${esc(art(x))}">`)}<span class="name">${esc(T[x])}</span></a></li>`).join('')}</ul>`;
    box.querySelectorAll('li').forEach((li, k) => { li.i = a[k]; }); rails(box);
  });
}
// Cast, director, screenplay, story, music, and the synopsis where it is our own. 25 films to a file.
async function crew(i) { const n = Math.floor(i / FEW); await extra(`film/${n}.js`); return recast(i, window.CREW[n][i % FEW] || []); }
// What the team corrected since these pages were built (the admin panel). It comes after the first screen, and without it everything still works.
const fixes = new Map, recasts = new Set, facetId = (k, v) => { const n = D[k].indexOf(v); return n < 0 ? D[k].push(v) - 1 : n; };
function recast(i, c) {
  if (!fixes.has(i) || recasts.has(c)) return c; recasts.add(c);
  for (const {job, was, name} of fixes.get(i).people ?? []) {
    const lists = NEEDS[job], has = s => s.split('|')[0] === was;
    if (was && name) for (const k of lists) c[k] = (c[k] || []).map(s => { if (!has(s)) return s; const p = person(s); return `${name}|${p.at}|${p.as}`; });
    else if (was) for (const k of lists) c[k] = (c[k] || []).filter(s => !has(s));
    else { for (let k = 0; k <= lists[0]; k++) c[k] ||= []; if (!lists.some(k => (c[k] || []).some(s => s.split('|')[0] === name))) c[lists[0]].push(name); }
  }
  return c;
}
async function corrected() {
  let all; try { const r = await fetch('/api/fixes'); if (!r.ok) return; all = await r.json(); } catch { return; }
  for (const [s, f] of Object.entries(all)) {
    const i = where.get(s); if (i === undefined) continue; fixes.set(i, f);
    if (f.title) { SLUG[i] = s; first.set(i, T[i]); T[i] = f.title; }
    if (f.languages) LI[i] = f.languages.map(v => facetId('langs', v)); if (f.genres) GI[i] = f.genres.map(v => facetId('genres', v));
    if ('poster' in f) { IMG[i] = f.poster ?? ''; OWN.delete(i); }
    if ('out_on' in f) DATE[i] = f.out_on?.startsWith('2026') ? f.out_on.slice(5).replace('-', '') : '';   // No date, or another year: it can't be rated.
    for (const {job, was, name} of f.people ?? []) if (job === 'director') { const d = DIR[i] ? DIR[i].split(', ') : []; DIR[i] = (was ? d.map(x => x === was ? name : x) : [...d, name]).filter(Boolean).join(', '); }
  }
  if (!fixes.size) return;
  if (fixes.has(openFilm)) fillFilm(openFilm);
  if (filedTo) { IX = undefined; filedTo = 0; len = 1; post.clear(); idle(slice); }
  for (const li of document.querySelectorAll('li')) { const f = fixes.get(li.i); if (!f) continue; const n = li.querySelector('.name'), m = li.querySelector('.poster img'); if (n && f.title) n.textContent = f.title; if (m?.getAttribute('src') && f.poster) m.src = art(li.i); }
}
// Stills from the trailers. The black bars that some of them have are cut off by making the picture a little larger than its frame.
const shot = (v, big, s, full) => `<img alt="" loading="lazy" decoding="async" draggable="false" src="https://i.ytimg.com/vi/${v}/${full ? (big ? 'maxres' : 'sd') : 'mq'}${s[0]}.jpg"${+s.slice(1) ? ` style="transform:scale(${(1 / (1 - .02 * s.slice(1)) + .01).toFixed(3)})"` : ''}>`;
function pictures(i, list) {
  const box = film.querySelector('.stills'), a = (list || '').split(';').filter(Boolean).flatMap(x => { const [v, big, ...s] = x.split(','); return s.map(s => [v, +big, s]); }); if (!a.length) return; box.hidden = false;
  box.innerHTML = `<h3>Pictures</h3><ul>${a.map((x, k) => `<li><button type="button" data-shot="${k}" aria-label="Picture ${k + 1} of ${a.length}">${shot(...x)}</button></li>`).join('')}</ul>`; rails(box);
  box.onclick = e => { const b = e.target.closest('[data-shot]'); if (b) gallery(i, a, +b.dataset.shot); };
}
// The same stills, large, one at a time.
function gallery(i, a, k) {
  panel.innerHTML = `${CLOSE}<h2 class="sr" id="pt">Pictures of ${esc(T[i])}</h2><div class="shots"><ul>${a.map(x => `<li>${shot(...x, true)}</li>`).join('')}</ul><p aria-live="polite"></p></div>`; panel.classList.add('cinema'); panel.addEventListener('close', () => panel.classList.remove('cinema'), {once: true}); pop();
  const ul = panel.querySelector('ul'), at = () => Math.round(ul.scrollLeft / ul.clientWidth), say = () => { panel.querySelector('.shots p').textContent = `${at() + 1} of ${a.length}`; }; ul.tabIndex = 0; ul.scrollLeft = k * ul.clientWidth; ul.focus({preventScroll: true}); say(); ul.addEventListener('scroll', say, {passive: true}); rails(panel);
  ul.addEventListener('keydown', e => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (by) { e.preventDefault(); ul.scrollTo({left: (at() + by) * ul.clientWidth, behavior: still.matches ? 'auto' : 'smooth'}); } });
}
const person = s => { const [name, at, as] = s.split('|'); return {name, at: at || address(name), as: as || ''}; };
const link = p => `<a class="link" href="#who=${esc(p.at)}">${esc(p.name)}</a>`, bones = n => '<i class="bone"></i>'.repeat(n);
const lines = rows => rows.filter(r => r[1]).map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('');
let cast = [];
function fillFilm(i) {
  const tap = (k, a) => a.map(v => `<button class="link" type="button" data-go="${k}" data-v="${esc(v)}">${esc(v)}</button>`).join(', '), last = [['Genre', tap('genre', names('genres', GI[i]))], ['Language', tap('lang', names('langs', LI[i]))]];
  film.style.cssText = tint(i);
  film.innerHTML = `${CLOSE}<div class="film"><div class="scene" aria-hidden="true">${IMDB[i] ? stillOf(i) : ''}</div>${frame(i, `<img class="in" alt="Poster of ${esc(T[i])}" src="${esc(IMG[i] && card(i))}">`)}<div><h2 id="ft">${esc(T[i])}</h2>${O[i] ? `<p class="orig">${esc(O[i])}</p>` : ''}<div class="story" aria-live="polite">${bones(4)}</div><dl>${lines([['Starring', bones(1)], ['Director', bones(1)], ...last])}</dl></div><div class="minebox">${mineBox(i)}</div><section class="stills" aria-label="Pictures" hidden></section><section class="talk" aria-label="Reviews" hidden></section><section class="alike" aria-label="Similar films" hidden></section></div>`;
  similar(i); talk(i); setTimeout(() => { if (openFilm === i) sharpStill(film.querySelector('.scene .still')); }, 520);
  const tell = (text, from, edited) => { if (openFilm === i) film.querySelector('.story').innerHTML = `<p>${esc(text)}</p>${from ? `<a class="link soft" href="${esc(from)}" target="_blank" rel="noopener">${edited ? 'Adapted' : 'Text'} from Wikipedia</a>` : ''}`; };
  crew(i).catch(() => null).then(async c => {
    if (openFilm !== i) return; const [who = 0, ...rest] = c || [], [director, writer, story, music] = [0, 1, 2, 3].map(k => (rest[k] || []).map(person)); cast = (who || []).map(person);
    const all = a => a.map(link).join(', '), few = cast.length > 8 ? cast.slice(0, 6) : cast, more = cast.length - few.length;
    film.querySelector('dl').innerHTML = lines([['Starring', all(few) + (more || cast.some(p => p.as) ? ` <button class="link soft more" type="button">${more ? `and ${more} more` : 'show roles'}</button>` : '')], ['Director', all(director)], [rest[4] === 'W' ? 'Writer' : 'Screenplay', all(writer)], ['Story', story.length === writer.length && story.every(p => writer.some(w => w.at === p.at)) ? '' : all(story)], ['Music', all(music)], ...last]);   // The same people twice say nothing new.
    const gaps = [[cast, 'cast'], [director, 'director'], [[...writer, ...story], 'screenplay'], [music, 'music']].filter(g => !g[0].length).map(g => g[1]);
    if (gaps.length) film.querySelector('dl').insertAdjacentHTML('afterend', `<p class="soft gaps">${c ? 'Not found yet: ' + gaps.join(', ') + '.' : 'Cast and crew could not be loaded. Check your connection and open the film again.'}</p>`);
    pictures(i, rest[6]); if (rest[5]) return tell(rest[5]);
    const t = IMDB[i] || WIKI[i] ? await tale(i) : {}; if (t.text) tell(t.text, t.from, t.edited); else if (openFilm === i) film.querySelector('.story').innerHTML = `<p class="soft">${t.lost ? 'The synopsis could not be loaded. Check your connection and open the film again.' : 'No synopsis has been published yet.'}</p>`;
  });
  film.scrollTop = 0;
  // The light poster shows at once and the sharp one takes its place when it is here.
  if (IMG[i] && !navigator.connection?.saveData) setTimeout(() => sharpen(i), 500);
}
// The film catalogue sometimes holds another artwork in another size, and a poster must not change while it is looked at. So there the two are compared first.
const seen = src => new Promise((ok, no) => { const m = new Image; m.crossOrigin = 'anonymous'; m.onload = () => ok(m); m.onerror = no; m.src = src; });
const greys = m => { const c = document.createElement('canvas'); c.width = 16; c.height = 24; const x = c.getContext('2d'); x.drawImage(m, 0, 0, 16, 24); return x.getImageData(0, 0, 16, 24).data; };
const samePicture = (a, b) => { const x = greys(a), y = greys(b); let d = 0; for (let k = 0; k < x.length; k++) d += Math.abs(x[k] - y[k]); return d / x.length < 9; };
async function sharpen(i) {
  const m = openFilm === i && film.querySelector('.poster img'); if (!m) return;
  const src = art(i, film.querySelector('.poster').clientWidth * devicePixelRatio > 500 ? 2 : 1); if (src === m.src) return;
  try {
    let o; if ('+@'.includes(IMG[i])) { const now = await seen(m.src); o = await seen(src); if (!samePicture(now, o)) return; }
    else { o = new Image; o.src = src; await o.decode(); }
    if (openFilm === i && m.isConnected && o.naturalWidth > m.naturalWidth) { if (o.crossOrigin) m.crossOrigin = o.crossOrigin; m.src = o.src; }
  } catch { }   // The light one stays.
}
// One person: who they are, and all of their films of 2026. Everybody lies in one of 256 files, found by their address.
const commons = f => f[0] === '-' ? `https://upload.wikimedia.org/wikipedia/commons/${f[1]}/${f.slice(1)}` : `https://thumb.wikimedia.org/wikipedia/commons/thumb/${f[0]}/${f}/250px-${f.slice(3)}`;
function fillWho(at) {
  film.style.cssText = ''; film.innerHTML = `${CLOSE}<div class="who"><div class="top"><span class="face"></span><div><h2 id="ft">${bones(1)}</h2></div></div></div>`; film.scrollTop = 0;
  extra(`who/${shelf(at)}.js`).then(() => window.WHO[shelf(at)][at], () => null).then(p => {
    if (openWho !== at) return; const box = film.querySelector('.who');
    if (!p) { box.innerHTML = `<h2 id="ft">${p === null ? 'This page could not be loaded' : 'This page has moved'}</h2><p class="soft">${p === null ? 'Check your connection and open it again.' : 'Search for the name to find it again.'}</p>`; return; }
    const [name, films, about, pic, by, licence] = p, rows = films.map(f => { const [did, ...as] = f.slice(2).split(':'); return {i: row(f, 0), did, as: as.join(':')}; }), kinds = new Set(rows.flatMap(r => [...r.did]));
    const what = r => [r.did.includes('c') ? r.as || (kinds.size > 1 ? 'Actor' : '') : '', ...[...r.did].filter(k => k !== 'c').map(k => ({d: 'Director', w: 'Screenplay', s: 'Story', m: 'Music'})[k])].filter(Boolean).join(', ');
    box.innerHTML = `<div class="top">${pic ? `<a class="face" href="https://commons.wikimedia.org/wiki/File:${esc(pic.replace(/^-?\w\w\//, ''))}" target="_blank" rel="noopener" style="${shade(name)}">${face(name)}<img class="in" alt="${esc(name)}" src="${esc(commons(pic))}"></a>` : `<span class="face" style="${shade(name)}">${face(name)}</span>`}<div><h2 id="ft">${esc(name)}</h2><p>${jobs([...kinds].join(''))}</p>${about ? `<p class="soft">${esc(about)}</p>` : ''}</div></div>
      <h3>${rows.length > 1 ? 'Films' : 'Film'} of 2026</h3><ul class="films">${rows.map(r => `<li><a class="card" href="#film=${slug(r.i)}">${frame(r.i, `<img alt="" loading="lazy" decoding="async" src="${esc(art(r.i))}">`)}<span class="name">${esc(T[r.i])}</span>${what(r) ? `<span class="as">${esc(what(r))}</span>` : ''}</a></li>`).join('')}</ul>`;
    box.querySelectorAll('.films li').forEach((li, k) => { li.i = rows[k].i; });
  });
}
function meet(at, tapped) {
  if (openWho === at) return; openWho = at; openFilm = -1; S.who = at; S.film = ''; film.classList.remove('off', 'vt');
  fillWho(at); if (!film.open) film.showModal(); if (tapped) step();
}
// Every film and every person opened gets its own address, so the phone's Back button returns to the one before.
function step() { if (links) try { history.pushState({n: ++pushed, up: /[#&](film|who)=/.test(location.hash)}, '', hash(S)); } catch { location.hash = hash(S); } }
// A tap on a genre or language lists all of its films. Back returns to where you were.
function go(o) { openFilm = -1; openWho = ''; pushed = 0; S.film = S.who = ''; still.matches ? film.close() : shut(film); const away = !!S.go; set({...NONE, q: '', sort: 'known', go: '', ...o}); if (away) place(); }
const cardPoster = i => { const p = made.get(i)?.isConnected && made.get(i).querySelector('.poster'); if (!p) return null; const r = p.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight ? p : null; };
// The tapped poster itself grows into the big one, and shrinks back when closed. Browsers without this feature slide the sheet instead.
// One poster at a time carries the name that links the two, also when a film is closed before it has finished opening.
let named = null, turn = 0;
const tag = el => { if (named) named.style.viewTransitionName = ''; named = el; if (el) el.style.viewTransitionName = 'film'; };
function morph(p, q, change) {
  if (!document.startViewTransition || still.matches || !p) return change();
  const me = ++turn; film.classList.add('vt'); tag(p);
  // Now and then a browser holds the change back for seconds. After a quarter of a second it is made without the animation.
  let made = false; const once = () => { if (made) return; made = true; clearTimeout(late); tag(null); change(); tag(q()); };
  const t = document.startViewTransition(once), late = setTimeout(() => { t.skipTransition(); once(); }, 250);
  t.ready.catch(() => {}); t.finished.catch(() => {}).finally(() => { if (me === turn) tag(null); });
}
// "from" is the poster that was tapped, when it is not a card of the list.
function show(i, tapped, from) {
  if (openFilm === i) return; openFilm = i; openWho = ''; S.film = slug(i); S.who = '';
  film.classList.remove('off', 'vt');
  morph(tapped && (from || cardPoster(i)), () => film.querySelector('.poster'), () => { if (openFilm !== i) return; fillFilm(i); if (!film.open) film.showModal(); });
  if (tapped) step();
}
function hide(quick) {
  if (openFilm < 0 && !openWho) return; const i = openFilm; openFilm = -1; openWho = ''; S.film = S.who = '';
  const p = film.querySelector('.poster'), c = !quick && i >= 0 && cardPoster(i);
  if (c && document.startViewTransition && !still.matches) morph(p, () => cardPoster(i), () => film.close());
  else if (quick || still.matches) film.close(); else shut(film);
  if (pushed) { const n = pushed; pushed = 0; leaving = true; history.go(-n); } else save();
}
function shut(d) { d.classList.remove('vt'); d.classList.add('off'); d.addEventListener('animationend', () => { d.classList.remove('off'); if (d !== film || openFilm < 0 && !openWho) d.close(); }, {once: true}); }
// The X and Esc go back to the film or person before, and close the window when there is none. A tap beside it or a pull down closes it at once.
const back = () => history.state?.up ? history.back() : hide();
// A tap beside a window closes it. Selecting words inside and letting go outside is not a tap, and a window that is being written in stays.
let pressed = null; document.addEventListener('pointerdown', e => { pressed = e.target; }, true);
const beside = (e, d) => e.target === d && (pressed === d || !e.detail) && !d.querySelector('textarea');
film.addEventListener('cancel', e => { e.preventDefault(); back(); }); panel.addEventListener('cancel', e => { e.preventDefault(); shut(panel); });
film.addEventListener('click', e => {
  const g = e.target.closest('[data-go]'), a = e.target.closest('a[href^="#"]');
  if (a) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); a.hash.startsWith('#who=') ? meet(a.hash.slice(5), true) : show(a.closest('li').i, true, a.querySelector('.poster')); }
  else if (e.target.closest('.more')) { const d = e.target.closest('dd'); d.innerHTML = `<ul class="cast">${cast.map(p => `<li>${link(p)}${p.as ? ` <span class="soft">${esc(p.as)}</span>` : ''}</li>`).join('')}</ul>`; d.querySelector('a').focus({preventScroll: true}); }
  else if (g) go({[g.dataset.go]: g.dataset.v}); else if (e.target.closest('.x')) back(); else if (beside(e, film)) hide();
});
$('crowd').addEventListener('click', e => { const a = e.target.closest('a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); meet(a.hash.slice(5), true); });
panel.addEventListener('click', e => { if (beside(e, panel) || e.target.closest('.x,[data-shut]')) shut(panel); });
// On a phone the sheet follows the finger down, and closes when it is pulled far or fast enough.
for (const d of [film, panel]) {
  let y0 = null, dy = 0, t0 = 0;
  d.addEventListener('touchstart', e => { y0 = !wide.matches && d.scrollTop <= 0 && e.touches.length === 1 && !e.target.closest('select,textarea,input,.crop,.alike ul') ? e.touches[0].clientY : null; dy = 0; t0 = e.timeStamp; }, {passive: true});
  d.addEventListener('touchmove', e => { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy <= 0 && !d.style.translate) { y0 = null; return; } e.preventDefault(); d.style.translate = `0 ${Math.max(0, dy)}px`; }, {passive: false});
  d.addEventListener('touchend', e => { if (y0 === null || !d.style.translate) return; y0 = null; const go = dy > 130 || dy > 30 && dy / (e.timeStamp - t0) > .6, h = d.offsetHeight;
    d.animate([{translate: `0 ${Math.max(0, dy)}px`}, {translate: go ? `0 ${h}px` : '0 0'}], {duration: go ? 200 : 320, easing: go ? 'ease-in' : 'cubic-bezier(.2,.8,.2,1)'}).onfinish = () => { if (go) d === film ? hide(true) : d.close(); }; if (!go) d.style.translate = ''; else setTimeout(() => d.style.translate = '', 210); });
}

/* ---------- filters and about ---------- */
const FACET = {lang: [i => LI[i], D.langs], country: [i => CI[i], D.countries], genre: [i => GI[i], D.genres], poster: [i => [IMG[i] ? 'yes' : 'no']]};
// How many films each choice would leave, given the other filters.
function tally(k, a = pick(k)) {
  const [idx, list] = FACET[k], c = new Map; for (const i of a) { const v = idx(i); for (const x of v.length ? v : ['?']) c.set(x, (c.get(x) || 0) + 1); }
  return {n: new Map([...c].map(([x, n]) => [x === '?' || !list ? x : list[x], n]).sort((x, y) => (x[0] === '?') - (y[0] === '?') || y[1] - x[1] || abc.compare(x[0], y[0])))};
}
const whole = {};
function select(k, label) {
  const {n} = tally(k); if (S[k] && !n.has(S[k])) n.set(S[k], 0);
  return `<label>${NAMES[k]}<select data-k="${k}" class="${S[k] ? 'on' : ''}"><option value="">${label}</option>${[...n].map(([v, c]) => `<option value="${esc(v)}"${S[k] === v ? ' selected' : ''}>${esc(LABEL[v] || v)}${k === 'lang' ? '' : ` (${num(c)})`}</option>`).join('')}</select></label>`;
}
// The buttons keep one order, so nothing moves under the finger while filters change.
function choice(k) {
  const {n} = tally(k), order = whole[k] ||= [...tally(k, done.known).n.keys()];
  return `<fieldset><legend>${NAMES[k]}</legend><div class="chips">${order.map(v => `<button type="button" data-k="${k}" data-v="${esc(v)}" aria-pressed="${S[k] === v}"${n.get(v) || S[k] === v ? '' : ' disabled'}>${esc(LABEL[v] || v)}<small>${num(n.get(v) || 0)}</small></button>`).join('')}</div></fieldset>`;
}
function fillFilters() {
  panel.innerHTML = `${CLOSE}<div class="panel"><h2 id="pt">Filters</h2><div class="fields"><div class="pair">${select('lang', 'All languages')}${select('country', 'All countries')}</div>${choice('genre')}${choice('poster')}</div><div class="acts foot">${Object.keys(NONE).some(k => S[k]) ? '<button class="go" id="clear" type="button">Clear</button>' : ''}<button class="go main" type="button" data-shut>${shown.length ? `Show ${num(shown.length)} ${shown.length === 1 ? 'movie' : 'movies'}` : 'No matches'}</button></div></div>`;
}
const pop = () => { panel.classList.remove('off'); if (!panel.open) panel.showModal(); };
$('filter').addEventListener('click', () => { fillFilters(); pop(); });
$('on').addEventListener('click', e => { const b = e.target.closest('button'); if (b) set(b.dataset.k ? {[b.dataset.k]: ''} : NONE); });
panel.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { set({[k]: e.target.value}); fillFilters(); panel.querySelector(`[data-k="${k}"]`).focus({preventScroll: true}); } });
panel.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const {k, v} = b.dataset;
  if (k) { set({[k]: S[k] === v ? '' : v}); fillFilters(); panel.querySelector(`[data-k="${k}"][data-v="${v}"]`).focus({preventScroll: true}); }
  else if (b.id === 'clear') { set(NONE); fillFilters(); }
});
$('csv').addEventListener('click', async () => { const b = $('csv'), t = b.textContent; if (b.disabled) return; b.disabled = true; b.textContent = 'Preparing the list'; await Promise.all([...new Set(shown.map(i => Math.floor(i / FEW)))].map(n => extra(`film/${n}.js`).catch(() => {}))); csv(); b.textContent = t; b.disabled = false; });
function csv() {
  const q = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, iso = d => !d ? '' : d === '0' ? '2026' : '2026-' + d.slice(0, 2) + (d.length > 2 ? '-' + d.slice(2) : '');
  const rows = shown.map(i => [T[i], O[i], iso(DATE[i]), names('langs', LI[i]).join('; '), names('countries', CI[i]).join('; '), DIR[i], ...[0, 2, 3, 4].map(k => (window.CREW?.[Math.floor(i / FEW)]?.[i % FEW]?.[k] || []).map(s => s.split('|')[0]).join('; ')), names('genres', GI[i]).join('; '), art(i, true)]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [['Title', 'Original title', 'Release date', 'Languages', 'Countries', 'Director', 'Starring', 'Screenplay', 'Story', 'Music', 'Genres', 'Poster'], ...rows].map(r => r.map(q).join(',')).join('\r\n')], {type: 'text/csv'}));
  a.download = 'movies-2026.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- wiring ---------- */
// The small files for what is being typed usually arrive before the next letter, so the list waits a moment for them and is drawn once instead of twice. What they say may call for others, so it looks again, three times at most.
async function reach(q) {
  for (let round = 0; round < 3; round++) { asked = crowdOf = null; search(q); const files = [...want]; if (!files.length) return; await Promise.all(files.map(f => extra(f).catch(() => {}))); if ($('q').value.trim() !== q && S.q !== q) return; }
}
const ready = q => { asked = crowdOf = null; search(q); return !want.size; };
function seek(q, draws) {
  if (ready(q)) return draws(); let late = false;
  const wait = setTimeout(() => { late = true; if ($('q').value.trim() === q) draws(); }, 160);
  reach(q).then(() => { clearTimeout(wait); asked = crowdOf = null; if (late ? S.q === q : $('q').value.trim() === q) draws(); });
}
$('q').addEventListener('input', () => { const q = $('q').value.trim(); if (q !== S.q) seek(q, () => set({q})); });
$('q').addEventListener('focus', () => index(), {once: true});
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') $('q').blur(); if (e.key === 'Escape') { set({q: ''}); $('q').value = ''; } });
$('wipe').addEventListener('click', () => { $('q').value = ''; set({q: ''}); $('q').focus({preventScroll: true}); });
addEventListener('keydown', e => { if (e.key === 'Escape' && (openFilm >= 0 || openWho) && !film.open) hide(); if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.target.closest('input,select,dialog')) { e.preventDefault(); $('dock').classList.remove('tuck'); $('q').focus({preventScroll: true}); $('q').select(); } });
for (const e of ['pointerdown', 'focus']) $('sort').addEventListener(e, () => setTimeout(order, 60, 'az'), {once: true});   // Ready before a choice is made.
$('sort').addEventListener('change', e => set({sort: e.target.value}));
$('langs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set({lang: b.dataset.v}); $('langs').scrollTo({left: b.offsetLeft - ($('langs').clientWidth - b.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth'}); });
$('vgrid').addEventListener('click', () => set({view: 'grid'})); $('vrows').addEventListener('click', () => set({view: 'list'}));
$('reset').addEventListener('click', () => set({...NONE, q: ''}));
$('up').addEventListener('click', () => scrollTo({top: 0, behavior: scrollY < innerHeight * 6 && !still.matches ? 'smooth' : 'auto'}));
list.addEventListener('click', e => { const a = e.target.closest('a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); show(a.closest('li').i, true); });
addEventListener('scroll', onScroll, {passive: true});
let width = innerWidth; addEventListener('resize', () => { if (S.go || swiping()) return; if (innerWidth === width) return render(); width = innerWidth; const k = Math.max(0, Math.round((scrollY - top0) / rowH)) * cols, far = scrollY > top0; measure(); if (far) scrollTo(0, top0 + Math.floor(k / cols) * rowH); render(true); fetchPosters(); movePill(); });
function sync(first) {
  const next = {...START}; new URLSearchParams(location.hash.slice(1)).forEach((v, k) => { if (k in next) next[k] = v; }); if (next.view !== 'list') next.view = 'grid';
  const same = Object.keys(START).every(k => k === 'film' || k === 'who' || k === 'go' || next[k] === S[k]), want = next.film; if (S.go !== next.go) yAt[S.go] = scrollY; S = next;
  if (panel.open) panel.close();
  if (first || !same) { draw(!first); if (S.q && !ready(S.q)) reach(S.q).then(() => { asked = crowdOf = null; draw(); }); }
  if (V.stage !== 'offline') place();
  if (leaving) { leaving = false; if (want || next.who) { S.film = S.who = ''; return save(); } }   // The first page was a shared link to a film or person: closing leaves that one too.
  pushed = (want || next.who) && history.state?.n || 0;
  if (!want && !next.who) { if (openFilm >= 0 || openWho) hide(); return; }
  if (!want) return meet(next.who);
  let i = SLUG.indexOf(want); if (i < 0) i = T.findIndex((_, k) => !SLUG[k] && slug(k) === want);
  if (i >= 0) show(i); else { S.film = ''; save(); }
}
addEventListener('hashchange', () => sync()); addEventListener('popstate', () => sync());
/*SWIRL*/
/*GUESS*/
/*VOTE*/
done.known = Array.from({length: N}, (_, i) => i); counted = N;
buildChips(); sync(true);
// The first cards came with the page, so their posters may have failed or stalled before this script was listening.
for (const li of list.children) { const m = li.querySelector('img[src]'); if (m) m.complete && !m.naturalWidth ? m.dispatchEvent(new Event('error')) : race(m, li.i), finer(m, li.i); }
// The search index is built in the gaps between frames, so the first search is instant and scrolling never waits for it.
const idle = window.requestIdleCallback || (f => setTimeout(() => { const t = performance.now(); f({timeRemaining: () => 8 - performance.now() + t}); }, 50));
const slice = d => { if (IX) return; file(() => d.timeRemaining() > 2); idle(filedTo < N ? slice : index); }; opening.ended.then(() => idle(slice)); setTimeout(corrected, 300);
// The opening waits until it is known who is here, so the right screen is behind the title.
opening.play(begin().catch(e => console.error(e)));
}
