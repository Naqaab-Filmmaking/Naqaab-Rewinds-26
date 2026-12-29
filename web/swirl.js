/* ---------- the spiral of posters ---------- */
// About 250 posters stand like the seeds of a sunflower: each one turns 137.5 degrees further than the one before and is a little larger.
// So the pattern looks the same at every size, and flying into it never ends. Films they rated are in colour, the others are grey.
// Drawn by the graphics card in one go. cells: for every place its film {i, own}. eye: where the middle is, 0 to 1. tap: called with a film that was touched.
const SEEDS = 252, wallList = () => wallList.job ||= fetch('assets/wall.json').then(r => r.json()).then(a => a.map(s => where.get(s) ?? -1)).catch(e => { wallList.job = null; throw e; });
const wall = () => wall.job ||= Promise.all([wallList(), fetch(`assets/wall${wide.matches && roomy() ? '' : '-s'}.webp`).then(r => r.blob()).then(createImageBitmap)]).then(([films, sheet]) => ({films, sheet})).catch(e => { wall.job = null; throw e; });
function swirl(canvas, films, {eye = [.5, .5], rush = 85, speed = 5, tap} = {}) {
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: true, premultipliedAlpha: true}); if (!gl) { canvas.remove(); return {light() {}}; }
  const GROW = .0165, TURN = 2.39996323, COLS = 14, ROWS = 17, p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, `uniform sampler2D D;uniform vec4 V;uniform vec4 E;uniform float F,A;uniform int B;out vec2 q;flat out vec4 c;flat out vec3 k1,k2;out float z;
    void main(){int j=gl_InstanceID,n=(j+B)%${SEEDS};float s=float(j)+F;z=s/${SEEDS}.;float r=E.z*exp(${GROW}*s),a=${TURN}*float(j)+A;vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1);
    c=texelFetch(D,ivec2(n,0),0);k1=texelFetch(D,ivec2(n,1),0).rgb;k2=texelFetch(D,ivec2(n,2),0).rgb;float l=.07*sin(a*3.);vec2 w=(v-.5)*vec2(.24,.36)*r*(.7+.3*c.y+.3*smoothstep(0.,1.,z)*(1.-c.y));
    vec2 o=E.xy+V.zw*(1.-z)*(1.-z)+vec2(cos(a),sin(a)*.94)*r+mat2(cos(l),sin(l),-sin(l),cos(l))*w;q=v;gl_Position=vec4(o.x/V.x*2.-1.,1.-o.y/V.y*2.,0,1);}`],
  [gl.FRAGMENT_SHADER, `uniform sampler2D S;uniform float R;in vec2 q;in float z;flat in vec4 c;flat in vec3 k1,k2;out vec4 o;
    void main(){vec2 g=abs(q-.5)*vec2(1,1.5)-vec2(.5,.75)+.055;float d=length(max(g,0.))+min(max(g.x,g.y),0.)-.055,e=fwidth(d),a=(1.-smoothstep(-e,e,d))*smoothstep(.02,.16,z);if(a<.004)discard;
    vec2 u=(vec2(mod(c.x,${COLS}.),floor(c.x/${COLS}.))+clamp(q,.006,.994))/vec2(${COLS},${ROWS});vec3 t=mix(mix(k1,k2,q.y)*.8,texture(S,u).rgb,c.z*R);float l=dot(t,vec3(.3,.59,.11));
    t=mix(vec3(l)*vec3(.50,.48,.455)+.014,t,c.y);t*=mix(.25,1.,smoothstep(.05,.5,z));o=vec4(t*a,a);}`]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;precision highp int;' + s); gl.compileShader(h); gl.attachShader(p, h); }
  gl.linkProgram(p); gl.useProgram(p); const [uV, uE, uF, uA, uB, uR, uD, uS] = ['V', 'E', 'F', 'A', 'B', 'R', 'D', 'S'].map(n => gl.getUniformLocation(p, n)); gl.bindVertexArray(gl.createVertexArray()); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform1i(uD, 0); gl.uniform1i(uS, 1);
  // What is known of each place: its picture on the sheet, how much colour it has, if the picture is there, and two colours until then.
  const facts = new Float32Array(SEEDS * 3 * 4), want = new Float32Array(SEEDS), rgb = h => [0, 1, 2].map(k => parseInt(h[k] || '2', 16) / 15); films.forEach((f, n) => { const t = hexes(f.i) || '221110'; want[n] = +!!f.own; facts.set([0, 0, 0, 0], n * 4); facts.set([...rgb(t.slice(0, 3)), 1], (SEEDS + n) * 4); facts.set([...rgb(t.slice(3)), 1], (SEEDS * 2 + n) * 4); });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); const tell = () => { gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SEEDS, 3, 0, gl.RGBA, gl.FLOAT, facts); }; tell();
  let ready = 0, ink = 0, w = 0, h = 0, t = 0, v = still.matches ? 0 : rush, last = 0, held = null, busy1 = true, lx = 0, ly = 0, gx = 0, gy = 0;
  wall().then(({films: on, sheet}) => {
    const cw = sheet.width / COLS, ch = cw * 1.5; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 5, gl.RGBA8, sheet.width, ch * ROWS); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    // A film they rated that is not on the sheet gets one of the free places under it, up to 42 of them.
    const cell = new Map(on.map((i, n) => [i, n])), c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch; const x2 = c2.getContext('2d'); let free = on.length;
    films.forEach((f, n) => { if (cell.has(f.i)) { facts[n * 4] = cell.get(f.i); facts[n * 4 + 2] = 1; } }); const more = [...new Set(films.filter(f => !cell.has(f.i)).map(f => f.i))];
    for (const i of more) { if (free >= COLS * ROWS || !IMDB[i]) continue; const at = free++, m = new Image; m.crossOrigin = 'anonymous'; m.onload = () => { if (gl.isContextLost()) return; const s = Math.max(cw / m.naturalWidth, ch / m.naturalHeight), a = m.naturalWidth * s, b = m.naturalHeight * s; x2.drawImage(m, (cw - a) / 2, (ch - b) / 2, a, b); gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, at % COLS * cw, Math.floor(at / COLS) * ch, gl.RGBA, gl.UNSIGNED_BYTE, c2); gl.generateMipmap(gl.TEXTURE_2D); films.forEach((f, n) => { if (f.i === i) { facts[n * 4] = at; facts[n * 4 + 2] = 1; } }); busy1 = true; if (still.matches) draw(); }; m.src = `https://live.metahub.space/poster/small/tt${IMDB[i]}/img`; }
    ready = 1; busy1 = true; if (still.matches) { ink = 1; draw(); }
  }, () => {});
  const size = () => { const d = Math.min(2, devicePixelRatio); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); };
  const first = () => { const x = Math.max(eye[0], 1 - eye[0]) * w, y = Math.max(eye[1], 1 - eye[1]) * h; return Math.hypot(x, y) * 1.22 / Math.exp(GROW * SEEDS); }, spin = () => (-TURN * Math.floor(t) - t * .004) % (Math.PI * 2);
  function draw() {
    if (!w) size(); if (still.matches) for (let n = 0; n < SEEDS; n++) facts[n * 4 + 1] = want[n]; if (busy1 || still.matches) { tell(); busy1 = false; } const b = Math.floor(t); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform4f(uV, w, h, lx, ly); gl.uniform4f(uE, eye[0] * w, eye[1] * h, first(), 0); gl.uniform1f(uF, t - b); gl.uniform1f(uA, spin()); gl.uniform1i(uB, ((-b % SEEDS) + SEEDS) % SEEDS); gl.uniform1f(uR, ink); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, SEEDS);
  }
  const see = new ResizeObserver(() => { size(); draw(); }); see.observe(canvas);
  const frame = now => {
    if (!canvas.isConnected) { see.disconnect(); return gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    const dt = Math.min(.05, (now - (last || now)) / 1000), soft = r => 1 - Math.exp(-dt * r); last = now; if (!held) { v += (speed - v) * soft(1.7); t += v * dt; } ink += (ready - ink) * soft(4); lx += (gx - lx) * soft(3); ly += (gy - ly) * soft(3);
    for (let n = 0; n < SEEDS; n++) { const d = want[n] - facts[n * 4 + 1]; if (Math.abs(d) > .002) { facts[n * 4 + 1] += d * soft(2.4); busy1 = true; } } draw(); requestAnimationFrame(frame);
  };
  // The film under a finger, the nearest one first.
  const hit = (x, y) => { const b = Math.floor(t), r0 = first(), a0 = spin(); for (let j = SEEDS - 1; j > 40; j--) { const z = (j + t - b) / SEEDS, r = r0 * Math.exp(GROW * (j + t - b)), a = TURN * j + a0, n = (((j - b) % SEEDS) + SEEDS) % SEEDS, k = r * (.7 + .3); if (Math.abs(x - eye[0] * w - lx * (1 - z) ** 2 - Math.cos(a) * r) < .12 * k && Math.abs(y - eye[1] * h - ly * (1 - z) ** 2 - Math.sin(a) * .94 * r) < .18 * k) return films[n].i; } return -1; };
  // Pulling flies in or out, and it goes on by itself when it is let go. On a laptop the middle leans after the mouse.
  let moved = 0; const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => { held = {x: e.clientX, t: e.timeStamp}; moved = 0; v = 0; });
  canvas.addEventListener('pointermove', e => { const [x, y] = at(e); if (e.pointerType === 'mouse' && !still.matches) { gx = (x / w - .5) * w * .09; gy = (y / h - .5) * h * .09; } if (!held) return void (canvas.style.cursor = tap && hit(x, y) >= 0 ? 'pointer' : ''); const d = (e.clientX - held.x) / w * 90, dt = Math.max(8, e.timeStamp - held.t); moved += Math.abs(e.clientX - held.x); if (moved > 6 && !canvas.hasPointerCapture(e.pointerId)) canvas.setPointerCapture(e.pointerId); t += d; v += (Math.max(-160, Math.min(160, d / dt * 1000)) - v) * .35; held = {x: e.clientX, t: e.timeStamp}; if (still.matches) draw(); });
  canvas.addEventListener('pointerup', e => { if (held && moved < 7 && tap) { const i = hit(...at(e)); if (i >= 0) tap(i); } held = null; }); canvas.addEventListener('pointercancel', () => { held = null; });
  size(); draw(); if (!still.matches) requestAnimationFrame(frame);
  // A film that was just rated gets its colour.
  return {light() { films.forEach((f, n) => { want[n] = +(f.always || V.ratings.has(slug(f.i))); }); if (still.matches) draw(); }};
}
// Fills the places: their own films spread out, up to four times when there are few, and the best-known ones between them.
function seeds(on, mine) {
  const a = Array(SEEDS), copies = mine.length ? Math.max(1, Math.min(4, Math.round(64 / mine.length))) : 0, own = Array.from({length: copies}, () => mine.slice(0, 126)).flat(), has = new Set(mine), rest = on.filter(i => i >= 0 && !has.has(i)), step = rest.length % 83 ? 83 : 85; own.forEach((i, k) => { a[Math.floor((k + (k * .618) % 1) * SEEDS / own.length)] = {i, own: true}; });
  let k = 0; for (let n = 0; n < SEEDS; n++) a[n] ||= {i: rest[k++ * step % rest.length], own: false}; return a;
}
