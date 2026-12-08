// Bauble templates, the crop editor and A4 printing. Shared by the gallery and admin.
// Every template is drawn in a 100 x 100 box: path = cut line (cap and loop included), box = area a
// filling photo covers, fit = the body's ellipse a fitted photo sits inside, bb = outline bounds, hole = hanging hole.
const star = (() => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 21 : 48, a = -Math.PI / 2 + i * Math.PI / 5;
    d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(2) + ' ' + (54 + r * Math.sin(a)).toFixed(2);
  }
  return d + 'Z';
})();

export const SHAPES = {
  round: { name: 'Round', path: 'M44 17.45V10H45.2A5 5 0 1 1 54.8 10H56V17.45A40 40 0 1 1 44 17.45Z', cap: 'M44 10H56V18.85Q50 17.95 44 18.85Z', box: [10, 17, 80, 80], hole: [50, 8.4], fit: [50, 57, 40, 40], bb: [10, 3.6, 80, 93.4] },
  oval: { name: 'Oval', path: 'M44 19.74V10H45.2A5 5 0 1 1 54.8 10H56V19.74A31 39 0 1 1 44 19.74Z', cap: 'M44 10H56V21.14Q50 19.66 44 21.14Z', box: [19, 19, 62, 78], hole: [50, 8.4], fit: [50, 58, 31, 39], bb: [19, 3.6, 62, 93.4] },
  wide: { name: 'Wide', path: 'M44 19.29V10H45.2A5 5 0 1 1 54.8 10H56V19.29A45 33 0 1 1 44 19.29Z', cap: 'M44 10H56V20.69Q50 20.11 44 20.69Z', box: [5, 19, 90, 66], hole: [50, 8.4], fit: [50, 52, 45, 33], bb: [5, 3.6, 90, 81.4] },
  teardrop: { name: 'Drop', path: 'M44 16.61V10H45.2A5 5 0 1 1 54.8 10H56V16.61A30 30 0 0 1 80 46C80 64 62 78 50 97C38 78 20 64 20 46A30 30 0 0 1 44 16.61Z', cap: 'M44 10H56V18.01Q50 16.79 44 18.01Z', box: [20, 16, 60, 81], hole: [50, 8.4], fit: [50, 46, 30, 30], bb: [20, 3.6, 60, 93.4] },
  finial: { name: 'Finial', path: 'M44 14.61V10H45.2A5 5 0 1 1 54.8 10H56V14.61A30 30 0 0 1 80 44C80 60 66 68 58.5 74C54.5 77 52.5 81 52.5 86.9A4 4 0 1 1 47.5 86.9C47.5 81 45.5 77 41.5 74C34 68 20 60 20 44A30 30 0 0 1 44 14.61Z', cap: 'M44 10H56V16.01Q50 14.79 44 16.01Z', box: [20, 14, 60, 81], hole: [50, 8.4], fit: [50, 44, 30, 30], bb: [20, 3.6, 60, 90.42] },
};
export const SIZES = [50, 70, 90, 120];
export const BGS = { '#ffffff': 'White', '#8e1b22': 'Red', '#1f3a2b': 'Green', '#c9a24a': 'Gold', '#0b0b0c': 'Black' };
export const fresh = () => ({ shape: 'round', mode: 'fill', z: 1, ox: 0, oy: 0, bg: '#ffffff' });

const ZMAX = 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const r2 = n => Math.round(n * 100) / 100;
let uid = 0;

// Where the photo sits in the 100-box. Also keeps the offset inside its limits, so a
// filled photo always covers the shape and a fitted one never slides out of it.
export function place(s, w, h) {
  const t = SHAPES[s.shape] || SHAPES.round;
  s.z = clamp(Number(s.z) || 1, 1, ZMAX);
  // fill covers the whole shape; fit puts the whole photo inside the body with an even margin
  const [bx, by, bw, bh] = s.mode === 'fit' ? [t.fit[0] - t.fit[2], t.fit[1] - t.fit[3], 2 * t.fit[2], 2 * t.fit[3]] : t.box;
  const k = (s.mode === 'fit' ? .9 / Math.hypot(w / bw, h / bh) : Math.max(bw / w, bh / h)) * s.z, W = w * k, H = h * k;
  const mx = Math.abs(W - bw) / 2, my = Math.abs(H - bh) / 2;
  s.ox = clamp(Number(s.ox) || 0, -mx, mx); s.oy = clamp(Number(s.oy) || 0, -my, my);
  return [bx + (bw - W) / 2 + s.ox, by + (bh - H) / 2 + s.oy, W, H];
}

const GOLD = '#c9a24a';

export function svg(s, src, w, h, { cut = false, blank = '#ddd', label, mm } = {}) {
  const t = SHAPES[s.shape] || SHAPES.round, id = 'bq' + ++uid, rim = id + 'r';
  let img = '';
  if (src && w && h) {
    const [x, y, W, H] = place(s, w, h);
    const at = `x="${r2(x)}" y="${r2(y)}" width="${r2(W)}" height="${r2(H)}"`;
    img = `<g clip-path="url(#${id})"><clipPath id="${id}f"><rect ${at} rx="${s.mode === 'fit' ? 2 : 0}"/></clipPath><image href="${esc(src)}" ${at} preserveAspectRatio="none" clip-path="url(#${id}f)"/></g>`;
  }
  const fill = src ? s.bg : blank;
  const [vx, vy, vw, vh] = mm ? t.bb : [0, 0, 100, 100], k = mm ? mm / Math.max(vw, vh) : 0;
  return `<svg viewBox="${vx - .3} ${vy - .3} ${vw + .6} ${vh + .6}"${mm ? ` style="width:${r2((vw + .6) * k)}mm;height:${r2((vh + .6) * k)}mm"` : ''} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label || t.name)}">` +
    `<defs><clipPath id="${id}"><path d="${t.path}"/></clipPath><clipPath id="${rim}"><path d="${t.path}"/></clipPath></defs>` +
    `<path d="${t.path}" fill="${fill}"/>` + img +
    `<path d="${t.path}" fill="none" stroke="${GOLD}" stroke-width="1.6" clip-path="url(#${rim})"/>` +
    (t.cap ? `<path d="${t.cap}" fill="${GOLD}"/><circle cx="50" cy="8.6" r="5" fill="${GOLD}"/>` : '') +
    `<circle cx="${t.hole[0]}" cy="${t.hole[1]}" r="1.8" fill="#fff" stroke="#8a8a8a" stroke-width=".35"/>` +
    (cut ? `<path d="${t.path}" fill="none" stroke="#666" stroke-width=".4" stroke-dasharray="1.6 1.1"/>` : '') + '</svg>';
}

/* ---------- printing ---------- */
const PW = 194, PH = 281, GAP = 5; // A4 inside 8mm margins
const dims = (shape, mm) => { const [, , w, h] = (SHAPES[shape] || SHAPES.round).bb, k = mm / Math.max(w, h); return [(w + .6) * k, (h + .6) * k]; };
// items: [{ s, src, w, h }] -> pages of items with their place on the sheet in mm
export function paginate(items, mm) {
  const pages = [[]]; let x = 0, y = 0, rh = 0;
  for (const it of items) {
    const [bw, bh] = dims(it.s.shape, mm);
    if (x && x + bw > PW) { x = 0; y += rh + GAP; rh = 0; }
    if (y && y + bh > PH) { pages.push([]); x = y = rh = 0; }
    pages.at(-1).push({ ...it, px: x, py: y });
    x += bw + GAP; rh = Math.max(rh, bh);
  }
  return pages;
}
export const summary = (items, mm) => {
  const n = items.length, p = n ? paginate(items, mm).length : 0;
  return n ? `${n} ${n === 1 ? 'bauble' : 'baubles'} · ${p} A4 ${p === 1 ? 'sheet' : 'sheets'}` : 'Nothing selected';
};
const load = src => new Promise(res => { const im = new Image(); im.onload = im.onerror = () => res(im); im.src = src; });

export async function printBaubles(items, mm) {
  css();
  let box = document.querySelector('.bsheets');
  if (!box) { box = document.createElement('div'); box.className = 'bsheets'; document.body.append(box); }
  box.innerHTML = paginate(items, mm).map(page => '<div class="bsheet">' +
    page.map(it => svg({ ...it.s }, it.src, it.w, it.h, { cut: true, mm }).replace('style="', `style="left:${r2(it.px)}mm;top:${r2(it.py)}mm;`)).join('') + '</div>').join('');
  await Promise.all([...new Set(items.map(i => i.src))].map(load)); // every photo loaded before the print dialog
  window.print();
}

/* ---------- editor ---------- */
let styled = false;
function css() {
  if (styled) return; styled = true;
  const st = document.createElement('style');
  st.textContent = `
.bed{width:100%;max-width:560px;margin:auto auto 0;padding:0;border:0;border-radius:var(--r,6px) var(--r,6px) 0 0;background:var(--sheet,var(--card,#18181a));color:var(--fg,#f4f1ea);max-height:96dvh;overflow:auto;overscroll-behavior:contain}
@media(min-width:700px){.bed{margin:auto;border-radius:var(--r,6px)}}
.bed::backdrop{background:#000}
.bed button,.bed input{font:inherit;color:inherit}
:where(.bed) button{background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.bed button:focus-visible,.bed-view:focus-visible,.bed input:focus-visible{outline:2px solid var(--fg,#f4f1ea);outline-offset:2px}
.bed-in{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;padding:20px 20px calc(20px + env(safe-area-inset-bottom))}
.bed-h{display:flex;justify-content:space-between;align-items:center}
.bed-h h2{font:800 30px/1 var(--serif,serif);font-optical-sizing:auto}
.bed-x{width:44px;height:44px;display:grid;place-items:center;margin-right:-10px}
.bed-x svg{width:24px;height:24px;stroke:currentColor;stroke-width:1.8;fill:none}
.bed-stick{position:sticky;top:0;z-index:1;margin:-6px -20px 0;padding:6px 20px 10px;background:var(--sheet,var(--card,#18181a));box-shadow:0 1px 0 var(--line,rgba(244,241,234,.1))}
.bed-view{width:min(100%,27dvh,280px);aspect-ratio:1;margin:0 auto;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}
.bed-view:active{cursor:grabbing}
.bed-view svg{display:block;width:100%;height:100%}
.bed-hint{margin-top:6px;text-align:center;font-size:14px;color:var(--mute,#bdb8ae)}
.bed-row{display:flex;gap:14px;align-items:center}
.bed [aria-checked=true].bed-chip{background:var(--sel,var(--fg,#f4f1ea));color:var(--sheet,var(--card,#18181a))}
.bed-lab{margin-bottom:8px;font-size:14px;color:var(--mute,#bdb8ae)}
.bed-shapes{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.bed-shape{display:grid;place-items:center;padding:6px;border-radius:var(--r,6px);background:var(--chip,#232326)}
.bed-shape svg{width:100%;max-width:58px;height:auto;aspect-ratio:1}
.bed-shape[aria-checked=true]{outline:2px solid var(--sel,var(--fg,#f4f1ea));outline-offset:-2px}
.bed-chips{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px}
.bed-sizes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
.bed-chip{min-width:58px;height:44px;padding:0 12px;border-radius:var(--r,6px);background:var(--chip,#232326);font-size:15px;font-weight:700}
.bed-sw{width:44px;height:44px;padding:0;overflow:hidden;border-radius:50%;border:2px solid #3a3a3d}
.bed-sw img{width:100%;height:100%;object-fit:cover;display:block}
.bed-sw[aria-checked=true]{border-color:var(--sel,var(--fg,#f4f1ea));box-shadow:inset 0 0 0 3px var(--sheet,var(--card,#18181a))}
.bed-qty{display:inline-flex;align-items:center;gap:4px}
.bed-qty output{min-width:34px;text-align:center;font-weight:700}
.bed-qty button{width:44px;height:44px;border-radius:var(--r,6px);background:var(--chip,#232326);font-size:20px;font-weight:700}
.bed-foot{position:sticky;bottom:0;z-index:1;display:grid;gap:12px;margin:0 -20px calc(-20px - env(safe-area-inset-bottom));padding:12px 20px calc(16px + env(safe-area-inset-bottom));background:var(--sheet,var(--card,#18181a));border-top:1px solid var(--line,rgba(244,241,234,.1))}
.bed-go{width:100%;height:56px;border-radius:var(--r,6px);background:var(--red,#d7263d);color:#fff!important;font-size:17px;font-weight:700}
.bed-go:disabled{opacity:.5}
.bed-sum{font-size:15px;color:var(--mute,#bdb8ae)}
.bed-note{font-size:14px;color:var(--mute,#bdb8ae)}
.bsheets{display:none}
@media print{
  @page{size:A4;margin:0}
  html,body{background:#fff!important;min-height:0!important}
  body>*:not(.bsheets){display:none!important}
  .bsheets{display:block!important}
  .bsheet{position:relative;width:210mm;height:297mm;break-after:page;overflow:hidden}
  .bsheet svg{position:absolute;margin:8mm}
  .bsheet:last-child{break-after:auto}
  .bsheet svg{print-color-adjust:exact;-webkit-print-color-adjust:exact}
}`;
  document.head.append(st);
}

const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
let dlg;

// Opens the editor. With print: true it prints from inside; otherwise onDone gets the settings.
export async function editBauble({ src, w, h, state, print = false, onDone, title = 'Make a bauble' }) {
  css();
  if (!w || !h) { const im = await load(src); w = im.naturalWidth || 1; h = im.naturalHeight || 1; }
  const s = { ...fresh(), ...state };
  let size = 70, qty = 1;
  dlg?.remove();
  dlg = document.createElement('dialog');
  dlg.className = 'bed';
  dlg.setAttribute('aria-labelledby', 'bedT');
  const coarse = matchMedia('(pointer: coarse)').matches;
  dlg.innerHTML = `<div class="bed-in">
    <div class="bed-h"><h2 id="bedT">${esc(title)}</h2><button class="bed-x" type="button" data-x aria-label="Close">${X}</button></div>
    <div class="bed-stick">
      <div class="bed-view" tabindex="0" role="img" aria-label="Photo in the bauble. Drag to move it, ${coarse ? 'pinch' : 'scroll'} or press plus and minus to zoom, arrow keys to nudge."></div>
      <p class="bed-hint">Drag to move, ${coarse ? 'pinch' : 'scroll'} to zoom</p>
    </div>
    <div><p class="bed-lab">Background</p><div class="bed-chips" role="radiogroup" aria-label="Background"><button class="bed-sw" type="button" role="radio" data-bg="fill" aria-label="Photo fills the bauble"><img src="${esc(src)}" alt=""></button>${Object.entries(BGS).map(([c, n]) => `<button class="bed-sw" type="button" role="radio" data-bg="${c}" style="background:${c}" aria-label="Whole photo on ${n.toLowerCase()}"></button>`).join('')}</div></div>
    <div><p class="bed-lab">Shape</p><div class="bed-shapes" role="radiogroup" aria-label="Shape"></div></div>
    ${print ? `<div><p class="bed-lab">Size</p><div class="bed-chips bed-sizes" role="radiogroup" aria-label="Size">${SIZES.map(mm => `<button class="bed-chip" type="button" role="radio" data-size="${mm}">${mm / 10}cm</button>`).join('')}</div></div>
    <p class="bed-note">Print at 100%, then cut along the dashed lines.</p>
    <div class="bed-foot"><div class="bed-row" style="justify-content:space-between"><div class="bed-qty"><button type="button" data-q="-1" aria-label="Fewer copies">−</button><output aria-live="polite" aria-label="Copies">1</output><button type="button" data-q="1" aria-label="More copies">+</button></div><span class="bed-sum"></span></div>
    <button class="bed-go" type="button" data-go>Print</button></div>`
    : '<div class="bed-foot"><button class="bed-go" type="button" data-go>Done</button></div>'}
  </div>`;
  document.body.append(dlg);
  const q = sel => dlg.querySelector(sel), qa = sel => [...dlg.querySelectorAll(sel)];
  const view = q('.bed-view');
  let img = null;

  const radios = (list, on) => list.forEach(b => b.setAttribute('aria-checked', on(b)));
  function build() { // shape, mode or background changed: redraw everything
    view.innerHTML = svg(s, src, w, h, { label: 'Your bauble' });
    img = view.querySelector('image');
    radios(qa('[data-bg]'), b => b.dataset.bg === (s.mode === 'fill' ? 'fill' : s.bg));
    radios(qa('[data-size]'), b => Number(b.dataset.size) === size);
    if (print) { q('output').value = qty; q('.bed-sum').textContent = summary(Array.from({ length: qty }, () => ({ s })), size).split(' · ')[1]; }
    shapes();
    paint();
  }
  function paint() { // pan and zoom only move the photo
    const [x, y, W, H] = place(s, w, h);
    for (const el of [img, view.querySelector('clipPath rect')]) { el.setAttribute('x', r2(x)); el.setAttribute('y', r2(y)); el.setAttribute('width', r2(W)); el.setAttribute('height', r2(H)); }
  }
  function shapes() {
    const box = q('.bed-shapes');
    box.innerHTML = Object.entries(SHAPES).map(([k, t]) =>
      `<button class="bed-shape" type="button" role="radio" data-shape="${k}" aria-checked="${k === s.shape}" aria-label="${t.name}" title="${t.name}">${svg({ ...s, shape: k }, src, w, h, { label: t.name })}</button>`).join('');
  }

  q('[data-x]').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => dlg.remove());
  qa('[data-bg]').forEach(b => b.onclick = () => {
    const mode = b.dataset.bg === 'fill' ? 'fill' : 'fit';
    if (mode !== s.mode) { s.mode = mode; s.z = 1; s.ox = s.oy = 0; }
    if (mode === 'fit') s.bg = b.dataset.bg;
    build();
  });
  qa('[data-size]').forEach(b => b.onclick = () => { size = Number(b.dataset.size); build(); });
  qa('[data-q]').forEach(b => b.onclick = () => { qty = clamp(qty + Number(b.dataset.q), 1, 40); build(); });
  q('.bed-shapes').onclick = e => { const b = e.target.closest('[data-shape]'); if (b) { s.shape = b.dataset.shape; build(); } };

  // drag to move, two fingers to pinch, wheel or keys to zoom
  const pts = new Map(); let last = null;
  const gesture = () => {
    const a = [...pts.values()], n = a.length;
    return { n, x: a.reduce((t, p) => t + p[0], 0) / n, y: a.reduce((t, p) => t + p[1], 0) / n, d: n > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0 };
  };
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = gesture(); };
  view.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const g = gesture(), unit = 100 / view.clientWidth;
    if (last && g.n === last.n) {
      s.ox += (g.x - last.x) * unit; s.oy += (g.y - last.y) * unit;
      if (g.n > 1 && last.d) s.z *= g.d / last.d;
      paint();
    }
    last = g;
  };
  view.onpointerup = view.onpointercancel = e => { pts.delete(e.pointerId); last = pts.size ? gesture() : null; if (!pts.size) shapes(); };
  view.addEventListener('wheel', e => { e.preventDefault(); s.z *= Math.exp(-e.deltaY / 400); paint(); clearTimeout(view.t); view.t = setTimeout(shapes, 200); }, { passive: false });
  view.onkeydown = e => {
    const k = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (k) { s.ox += k[0]; s.oy += k[1]; } else if (e.key === '+' || e.key === '=') s.z *= 1.1; else if (e.key === '-') s.z /= 1.1; else return;
    e.preventDefault(); paint(); shapes();
  };

  q('[data-go]').onclick = async () => {
    const done = { ...s };
    place(done, w, h);
    if (!print) { onDone?.(done); return dlg.close(); }
    const go = q('[data-go]');
    go.disabled = true; go.textContent = 'Getting it ready…';
    await printBaubles(Array.from({ length: qty }, () => ({ s: done, src, w, h })), size);
    go.disabled = false; go.textContent = 'Print';
  };

  build();
  dlg.showModal();
  view.focus({ preventScroll: true });
  return dlg;
}
