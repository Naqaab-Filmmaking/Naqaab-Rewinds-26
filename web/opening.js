// The opening. Black, then film scenes scatter out of one far point, gather into REWINDS'26 with naqaab's above it,
// the letters turn into a plain title card, and the camera flies through a letter into the next screen, which is already waiting behind it.
// Everything is drawn by the graphics card from outlines, so no edge ever blurs. Films and outlines come from pipeline/opening.py.
window.opening = (() => {
  const DATA = /*LETTERS*/, INK = [.965, .945, .902], GOLD = [.937, .710, .259], html = document.documentElement, box = document.getElementById('opening'), canvas = box.querySelector('canvas');
  const ask = new URLSearchParams(location.search).has('intro'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let been = null, before = null;
  try { been = sessionStorage.rewind; before = localStorage.rewind; } catch { /* Private windows may refuse; the opening then plays each time. */ }
  // Once on each device. Everybody who comes back goes straight in, and so does a link to a certain film.
  const kind = ask ? 'full' : been || before || location.hash.length > 1 || location.protocol === 'file:' ? 'none' : 'full';
  let reveal, over; const revealed = new Promise(r => reveal = r), ended = new Promise(r => over = r);
  const remember = () => { try { sessionStorage.rewind = localStorage.rewind = '1'; } catch { } };
  const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x, step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
  const out3 = x => 1 - (1 - clamp(x)) ** 3, glide = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // The same scatter every time.

  function finish() { box.remove(); html.classList.remove('opening'); over(); }
  function leave(ms) { reveal(); html.classList.remove('opening'); const a = box.animate([{opacity: 1}, {opacity: 0}], {duration: ms, easing: 'ease-out', fill: 'forwards'}); a.onfinish = finish; }
  function still() { box.classList.add('still'); setTimeout(leave, 1500, 420); }

  function stage(gl, pictures, full) {
    // The moments, in seconds.
    const T = full ? {fly: .1, gather: 1.7, club: 3.5, plain: 4.15, zoom: 5.8} : {fly: 0, gather: 0, club: .35, plain: .15, zoom: 1.65}, ZOOM = 1.5;
    const make = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\nprecision highp float;' + s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return new Proxy({p}, {get: (o, k) => o[k] ??= gl.getUniformLocation(p, k)}); };
    const flat = make('layout(location=0) in vec2 p;uniform vec3 M;uniform vec2 V;uniform vec4 R;out vec2 q;void main(){vec2 a=R.z>0.?R.xy+p*R.zw:p;q=p;gl_Position=vec4((a*M.x+M.yz)/V,0,1);}', 'in vec2 q;uniform vec4 C;uniform float W;out vec4 o;void main(){float a=C.a*(1.-smoothstep(W-.22,W,q.x));o=vec4(C.rgb*a,a);}');
    const film = make('layout(location=0) in vec2 p;layout(location=1) in vec4 a;layout(location=2) in vec4 b;layout(location=3) in vec4 c;uniform vec2 V;out vec2 uv;flat out vec4 m;void main(){vec2 k=(p-.5)*a.zw;float sy=sin(b.x),cy=cos(b.x),sx=sin(b.y),cx=cos(b.y);vec3 r=vec3(k.x*cy,k.y*cx+k.x*sy*sx,k.y*sx-k.x*sy*cx);float w=1.-r.z/(V.x+V.y);gl_Position=vec4((a.xy*w+r.xy)/V,0,w);uv=vec2(b.w+(p.x-.5)*c.y,.5-(p.y-.5)*c.z);float d=floor(c.w);m=vec4(b.z,c.w-d,d/100.,c.x);}',
      'precision highp sampler2DArray;in vec2 uv;flat in vec4 m;uniform sampler2DArray S;uniform float O;uniform vec2 L[42];out vec4 o;void main(){vec3 t=texture(S,vec3(uv,m.w)).rgb;int n=int(m.w+.5);float k=m.y;t*=m.z;t=mix(t,t*L[n].x+L[n].y,k);float a=m.x*(O>.5?1.-k:1.);o=vec4(t*a,a);}');
    const quad = gl.createBuffer(), shape = gl.createBuffer(), cast = gl.createBuffer(), vq = gl.createVertexArray(), vs = gl.createVertexArray(), vt = gl.createVertexArray(), FEW = 80, rows = new Float32Array(FEW * 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    for (const v of [vq, vt]) { gl.bindVertexArray(v); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    gl.bindBuffer(gl.ARRAY_BUFFER, cast); gl.bufferData(gl.ARRAY_BUFFER, rows.byteLength, gl.DYNAMIC_DRAW); for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, 4, gl.FLOAT, false, 48, k * 16); gl.vertexAttribDivisor(k + 1, 1); }
    gl.bindVertexArray(vs); gl.bindBuffer(gl.ARRAY_BUFFER, shape); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    // Dark films get lighter once they are inside a letter, or the letter would vanish in the black.
    gl.useProgram(film.p); gl.uniform2fv(film.L, DATA.films.flatMap(([, l]) => [Math.min(1.8, Math.max(.85, .5 / Math.max(.12, l))), l < .34 ? .24 : .15]));

    let W, H, points = 0, letters, club, cells, tiles, eye, far;
    const bounds = a => { const b = [1e9, 1e9, -1e9, -1e9]; for (const c of a) for (let i = 0; i < c.length; i += 2) { b[0] = Math.min(b[0], c[i]); b[2] = Math.max(b[2], c[i]); b[1] = Math.min(b[1], c[i + 1]); b[3] = Math.max(b[3], c[i + 1]); } return b; };
    function layout(ratio) {
      W = innerWidth; H = innerHeight; canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio); gl.viewport(0, 0, canvas.width, canvas.height);
      const tall = W < H * .95, fan = [], put = (shapes, k, x, y) => { for (const c of shapes) for (let i = 2; i + 3 < c.length; i += 2) fan.push(c[0] * k + x, c[1] * k + y, c[i] * k + x, c[i + 1] * k + y, c[i + 2] * k + x, c[i + 3] * k + y); };
      const width = tall ? W * .87 : Math.min(W * .8, H * 2.1), lines = tall ? [DATA.title.slice(0, 7), DATA.title.slice(7)] : [DATA.title], gap = width * .045; letters = []; cells = [];
      const set = lines.map(l => { const b = bounds(l.flat()); return {l, b, k: width / (b[2] - b[0])}; }), tallest = set.reduce((s, x) => s + 1000 * x.k, 0) + gap * (set.length - 1); let y = tallest / 2 - (tall ? H * -.01 : H * .035);
      set.forEach(({l, b, k}, n) => {
        const x = -width / 2 - b[0] * k, h = 1000 * k; y -= h;
        for (const g of l) { put(g, k, x, y); const r = bounds(g), late = letters.length; letters.push({box: [r[0] * k + x - 2, r[1] * k + y - 2, (r[2] - r[0]) * k + 4, (r[3] - r[1]) * k + 4], ink: late > 6 ? GOLD : INK}); }
        const down = tall && !n ? 2 : 4, ch = (h + 12) / down, across = Math.max(1, Math.round(width / (ch * 1.72))), cw = (width + 4) / across;
        for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) cells.push({x: -width / 2 - 2 + (c + .5) * cw, y: y - 6 + (r + .5) * ch, w: cw + 1, h: ch + 1, at: (c + .5) / across});
        if (n < set.length - 1) y -= gap;
      });
      const cb = bounds(DATA.club.flat()), cw = tall ? W * .4 : width * .235, ck = cw / (cb[2] - cb[0]), cy = tallest / 2 - (tall ? H * -.01 : H * .035) + (tall ? W * .075 : width * .035);
      for (const g of DATA.club) put(g, ck, -cw / 2 - cb[0] * ck, cy - cb[1] * ck);
      club = [-cw / 2 - 3, cy - 3, cw + 6, (cb[3] - cb[1]) * ck + 6];
      points = fan.length / 2; gl.bindBuffer(gl.ARRAY_BUFFER, shape); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fan), gl.STATIC_DRAW);
      // The camera leaves through the I, a plain bar, so it fills the whole screen without a gap.
      const i = letters[3].box; eye = [i[0] + i[2] / 2, i[1] + i[3] / 2]; far = Math.log(1.25 * Math.max(W / (i[2] - 8), H / (i[3] - 8)));

      const rnd = dice(26), N = DATA.films.length, light = DATA.films.map((f, n) => [f[1], n]).sort((a, b) => b[0] - a[0]).map(x => x[1]), used = light.slice(0, Math.min(N, cells.length)), order = used.map(n => [rnd(), n]).sort((a, b) => a[0] - b[0]).map(x => x[1]), small = Math.min(W, H * .9); tiles = [];
      // Who leaves first: one side, the opposite one, then the quarters between them, so the burst is even on every screen.
      const turn = []; cells.map((_, k) => [(k * 2.39996 + .5) % (2 * Math.PI), k]).sort((p, q) => p[0] - q[0]).forEach(([, k], i) => { let v = 0; for (let b = .5; i; i >>= 1, b /= 2) v += (i & 1) * b; turn[k] = v; });
      cells.forEach((to, j) => {
        const n = order[j % order.length], spot = (j * 13 + 5) % cells.length, r = Math.sqrt((spot + .9) / (cells.length + .4)), a = spot * 2.39996 + .5, near = 1 - (j * 5 % 14) / 14, wide = tall ? mix(.2, .46, near ** 1.7) * W : mix(.06, .215, near ** 1.9) * W;
        tiles.push({n, to, near, w: wide, x: Math.cos(a) * r * W * (tall ? .52 : .56), y: Math.sin(a) * r * H * (tall ? .48 : .54), go: T.fly + turn[spot] * 1.25 + rnd() * .12, take: 2.3 + rnd() * .4, join: T.gather + to.at * .34 + rnd() * .2, bend: (rnd() - .5) * small * .5, yaw: Math.cos(a) * -.5, tip: Math.sin(a) * .38});
      });
      // A few more rush past the camera, for depth.
      for (let j = 0; j < 20; j++) { const a = j * 2.39996 + 1.1; tiles.push({n: (j * 5 + 3) % N, pass: true, x: Math.cos(a) * W * 1.15, y: Math.sin(a) * H * 1.15, w: small * (tall ? .95 : .62), go: T.fly + .1 + j * .115, take: 1.35 + rnd() * .3, yaw: Math.cos(a) * -.7, tip: Math.sin(a) * .5}); }
    }
    function actors(t, at) {
      const seen = [];
      for (const f of tiles) {
        const u = (t - f.go) / f.take; if (u <= 0) continue; const [focus] = DATA.films[f.n]; let x, y, w, h, s, a = clamp(u * 9), k = 0, yaw = f.yaw, tip = f.tip, dim;
        if (f.pass) { if (u >= 1) continue; s = .024 / (1 - u * .984); x = f.x * s; y = f.y * s; w = f.w * s; h = w * .5625; a *= 1 - step(.93, 1, u); dim = mix(.45, 1, clamp(s * 4)); }
        else {
          const e = out3(u), slow = 1 + .05 * (t - f.go), g = glide((t - f.join) / 2.05);   // Still moving outwards when it starts to turn back, so nothing ever stops.
          s = Math.max(.012, e) * slow; w = f.w * s; h = w * .5625; x = f.x * s; y = f.y * s; dim = mix(.55, 1, f.near);
          if (g > 0) { const c = f.to, tx = c.x * at[0] + at[1], ty = c.y * at[0] + at[2], d = Math.hypot(tx - x, ty - y) || 1, b = Math.sin(g * Math.PI) * f.bend; const px = -(ty - y) / d * b, py = (tx - x) / d * b; x = mix(x, tx, g) + px; y = mix(y, ty, g) + py; w = mix(w, c.w * at[0], g); h = mix(h, c.h * at[0], g); k = step(.7, 1, g); dim = mix(dim, 1, g); yaw *= 1 - g; tip *= 1 - g; }
          s += k;
        }
        const wide = w / h / 1.7778, breathe = .93 - .03 * Math.sin(t * .6 + f.n), cu = breathe * Math.min(1, wide), cv = breathe * Math.min(1, 1 / wide), fx = Math.min(1 - cu / 2, Math.max(cu / 2, focus));
        seen.push([s, x, y, w, h, yaw, tip, a, fx, f.n, cu, cv, Math.round(dim * 100) + Math.min(.999, k)]);
      }
      seen.sort((p, q) => p[0] - q[0]); seen.length = Math.min(seen.length, FEW); seen.forEach((r, i) => { for (let k = 0; k < 12; k++) rows[i * 12 + k] = r[k + 1]; }); return seen.length;
    }
    function draw(t) {
      const z = clamp((t - T.zoom) / ZOOM), e = z * z * (1.75 - .75 * z), big = Math.exp(far * e), push = 1 + .016 * (t - T.zoom), k = big * push, hold = 1 - step(.0, .75, z), at = [k, -eye[0] * k + eye[0] * push * hold, -eye[1] * k + eye[1] * push * hold];
      gl.clearColor(0, 0, 0, 1); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      const inside = on => gl.stencilFunc(on ? gl.NOTEQUAL : gl.EQUAL, 0, 255), title = t > T.gather;
      gl.useProgram(flat.p); gl.uniform2f(flat.V, W / 2, H / 2); gl.uniform3f(flat.M, ...at); gl.uniform1f(flat.W, 2); gl.uniform4f(flat.R, 0, 0, 0, 0);
      if (title) { gl.enable(gl.STENCIL_TEST); gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 255); gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP); gl.bindVertexArray(vs); gl.drawArrays(gl.TRIANGLES, 0, points); gl.colorMask(true, true, true, true); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); }
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (full && t < T.plain + 1.1) {
        const n = actors(t, at); gl.useProgram(film.p); gl.uniform2f(film.V, W / 2, H / 2); gl.bindVertexArray(vt); gl.bindBuffer(gl.ARRAY_BUFFER, cast); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rows, 0, n * 12);
        for (const o of title ? [1, 0] : [0]) { if (title) inside(!o); gl.uniform1f(film.O, o); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
        gl.useProgram(flat.p);
      }
      if (title) {
        inside(true); gl.bindVertexArray(vq); const cover = (r, c, a, w = 2) => { gl.uniform4f(flat.R, ...r); gl.uniform4f(flat.C, ...c, a); gl.uniform1f(flat.W, w); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
        letters.forEach((l, i) => { const a = step(0, .55, t - T.plain - i * .055); if (a) cover(l.box, l.ink, a); });
        const w = step(0, 1.05, t - T.club) * 1.24; if (w) cover(club, INK, 1 - step(.12, .42, z), w);
        // The letters turn to glass: the next screen shows through them.
        const glass = step(0, .24, z); if (glass) { gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); letters.forEach(l => cover(l.box, INK, glass)); }
        gl.disable(gl.STENCIL_TEST);
      }
      return z;
    }
    if (pictures) {
      const [w, h] = [pictures[0].width, pictures[0].height]; gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(w)) + 1, gl.RGBA8, w, h, pictures.length);
      pictures.forEach((p, n) => { gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, n, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); p.close(); });
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, s, gl.CLAMP_TO_EDGE);
    }
    return {T, layout, draw};
  }

  async function films() {
    const sheet = innerWidth * devicePixelRatio > 1500 ? 'films.webp' : 'films-s.webp', whole = await createImageBitmap(await (await fetch('assets/' + sheet)).blob()), n = DATA.films.length, w = whole.width / 6, h = w * .5625;
    const cut = await Promise.all(DATA.films.map((_, k) => createImageBitmap(whole, k % 6 * w, Math.floor(k / 6) * h, w, h))); whole.close(); return cut.slice(0, n);
  }
  async function play(ready) {
    if (kind === 'none') { box.remove(); html.classList.remove('opening'); remember(); reveal(); over(); return; }
    remember(); const gl = !calm && canvas.getContext('webgl2', {alpha: true, antialias: true, stencil: true, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance'});
    if (!gl) return still();
    let full = kind === 'full', pictures = null, S; const wait = ms => new Promise(r => setTimeout(r, ms));
    const slow = setTimeout(() => box.classList.add('waiting'), 900);
    if (full) { pictures = await Promise.race([films().catch(() => null), wait(6000).then(() => null)]); full = !!pictures; }   // On a very slow line the title comes without the films.
    await Promise.race([ready, wait(4000)]); clearTimeout(slow); box.classList.remove('waiting');
    let ratio = Math.min(2, devicePixelRatio, Math.sqrt(4.2e6 / (innerWidth * innerHeight)));
    try {
      S = stage(gl, pictures, full); S.layout(ratio);
      // Every kind of frame is drawn once before the start, so the graphics card has all it needs. The time it takes also tells how sharp the picture may be.
      const px = new Uint8Array(4), cost = t => { const a = performance.now(); S.draw(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - a; };
      for (const t of [1.2, 3, S.T.plain + .4, S.T.zoom + .3]) cost(t);
      const ms = Math.min(cost(1.6), cost(2)); if (ms > 7 && ratio > 1) { ratio = Math.max(1, ratio * Math.sqrt(7 / ms)); S.layout(ratio); } S.draw(0);
    } catch (e) { console.error(e); return still(); }
    let t = 0, last = 0, speed = 1, fast = 1, shown = false, open = false, dead = false, frames = 0, spent = 0; const end = () => { if (dead) return; dead = true; removeEventListener('resize', fit); finish(); gl.getExtension('WEBGL_lose_context')?.loseContext(); }, fit = () => S.layout(ratio);
    addEventListener('resize', fit); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!dead) { dead = true; removeEventListener('resize', fit); leave(300); } });
    box.addEventListener('pointerdown', e => { if (!e.target.closest('button')) fast = 3.2; });   // A tap hurries it along.
    box.querySelector('button').addEventListener('click', () => { if (dead || open) return; dead = true; removeEventListener('resize', fit); leave(380); });
    window.opening.log = [];   // Frame times, and opening.at holds the picture at one second: both only for checking it.
    const frame = now => {
      if (dead) return; const dt = last ? now - last : 16.7; last = now; window.opening.log.push(dt);
      if (++frames > 12 && frames < 46) { spent += dt; if (frames === 45 && spent / 33 > 26 && ratio > 1) { ratio = Math.max(1, ratio * .66); fit(); } }   // A weaker phone gets a smaller picture before it gets a slower one.
      speed += (fast - speed) * .12; t += Math.min(dt, 34) / 1000 * speed; if (window.opening.at !== undefined) t = window.opening.at;
      // The next screen starts behind the still title, so whatever the browser has to prepare for it is done before anything moves again.
      if (t > S.T.zoom - 1.1 && !shown) { shown = true; box.style.background = 'none'; html.classList.remove('opening'); reveal(); }
      if (t > S.T.zoom && !open) { open = true; box.classList.add('through'); fast = 1; }
      if (S.draw(t) >= 1) return end(); requestAnimationFrame(frame);
    };
    box.classList.add('live'); requestAnimationFrame(frame);
  }
  if (kind !== 'none') html.classList.add('opening');
  return {play, kind, fresh: !been, revealed, ended};
})();
