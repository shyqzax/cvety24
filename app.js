// Счёт букета: сумма, скидка, число цветов, подсказки про скидку и чётное число, строки чека.
// Здесь нет работы со страницей, поэтому всё проверяется тестами.
const NB = '\u00a0';
const rub = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₽';
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many;
};

/**
 * @param {Record<string, number>} counts сколько каких цветов, например { 'rose-mo': 5, eucalyptus: 2 }
 * @param {object} shop настройки из config.js
 */
function countBouquet(counts, shop) {
  const n = (id) => Math.max(0, Math.floor(Number(counts[id]) || 0));
  let gross = 0, discount = 0, flowers = 0, green = 0;
  const lines = [];
  for (const f of shop.flowers) {
    const k = n(f.id);
    if (!k) continue;
    const sum = k * f.price;
    // скидка — на все цветки одного вида, когда их набрано не меньше disc.from
    const off = f.disc && k >= f.disc.from ? Math.round((sum * f.disc.pct) / 100) : 0;
    gross += sum; discount += off;
    if (f.green) green += k; else flowers += k;
    lines.push({ id: f.id, name: f.name, count: k, price: f.price, sum, off, pct: off ? f.disc.pct : 0 });
  }
  // Гипсофила в число цветов не входит
  return { total: gross - discount, gross, discount, flowers, green, lines, even: flowers > 0 && flowers % 2 === 0, empty: !lines.length, next: nextDiscount(counts, shop) };
}

/**
 * Ближайшая скидка: какой вид уже начат и сколько штук не хватает.
 * { id, need, pct, text: 'ещё 3 розы Эсперанс — и скидка 10 %' } или null.
 */
function nextDiscount(counts, shop) {
  let best = null;
  for (const f of shop.flowers) {
    const k = Math.max(0, Math.floor(Number(counts[f.id]) || 0));
    if (!f.disc || !k || k >= f.disc.from) continue;
    const need = f.disc.from - k;
    if (!best || need < best.need) best = { id: f.id, need, pct: f.disc.pct, f };
  }
  if (!best) return null;
  const { f, need, pct } = best;
  const what = [plural(need, ...f.unit), f.sort].filter(Boolean).join(' ');
  return { id: f.id, need, pct, text: `ещё ${need}${NB}${what}${NB}— и${NB}скидка ${pct}${NB}%` };
}

/** «5 цветков и 2 ветки зелени» */
function countText(r) {
  const parts = [];
  if (r.flowers) parts.push(`${r.flowers}${NB}${plural(r.flowers, 'цветок', 'цветка', 'цветков')}`);
  if (r.green) parts.push(`${r.green}${NB}${plural(r.green, 'ветка', 'ветки', 'веток')} гипсофилы`);
  return parts.length ? parts.join(' и ') : 'Пока пусто';
}

/** Цена набора — сумма по прайсу */
const setPrice = (set, shop) => countBouquet(set.items, shop).total;



// Рисунок букета из вырезанных фото. Круг 400×400, центр 200,200.
// Букет любого размера стоит на стеблях, перевязанных лентой.
// Головки лежат ровным круглым куполом без дыр, одинаковые цветы разнесены по всему букету.
// До 7 цветков зелень сверху и по бокам, у большого букета — по всему краю.
const SMALL = 7;

// Постоянное псевдослучайное число для каждого цветка: букет не прыгает при перерисовке
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10000) / 10000;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

// Места для головок: ровная спираль подсолнуха, шаг 1. Плотно и без дыр.
// Внешнее кольцо ставим на одну окружность, чтобы край букета был ровным.
function spots(n) {
  const out = [], R = 0.37 * Math.sqrt(n);
  const b = n < 5 ? 0 : Math.round(1.6 * Math.sqrt(n)), inner = n - b;
  for (let i = 0; i < n; i++) {
    let r;
    if (n === 1) r = 0;
    else if (i >= inner) r = R;
    else r = R * Math.sqrt(i + 0.5) / Math.sqrt(n - (b + 1) / 2);
    const th = i * GOLDEN + 0.9;
    out.push({ x: Math.cos(th) * r, y: Math.sin(th) * r, r });
  }
  return out;
}

// Расставить цветы по местам так, чтобы одинаковые не стояли кучкой.
// Цена расстановки: одинаковые соседи близко — плохо; крупные цветы чуть ближе к середине — хорошо.
function arrange(items, pts) {
  const n = items.length;
  const order = items.map((x, i) => ({ x, key: x.f.id, frac: (x.j + 0.5) / x.c + (x.k - 0.5) * 0.3 / x.c }))
    .sort((a, b) => a.frac - b.frac || a.key.localeCompare(b.key));
  const at = order.map((o) => o.x); // at[i] стоит на pts[i]
  if (n < 3) return at;
  const R = Math.max(...pts.map((p) => p.r)) || 1;
  const d2 = pts.map((a) => pts.map((b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2));
  const near = (i, j) => { const d = d2[i][j]; return d < 0.9 ? 1 / (d + 0.1) : 0; };
  const pull = (x, i) => -0.9 * (x.f.s - 1.15) * (pts[i].r / R);
  const local = (i, xi) => {
    let c = pull(xi, i);
    for (let j = 0; j < n; j++) if (j !== i && at[j].f.id === xi.f.id) c += near(i, j);
    return c;
  };
  const passes = n > 60 ? 1 : 4;
  for (let p = 0; p < passes; p++) {
    let moved = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = at[i], b = at[j];
      if (a.f.id === b.f.id) continue;
      const before = local(i, a) + local(j, b);
      at[i] = b; at[j] = a;
      const after = local(i, b) + local(j, a);
      if (after < before - 1e-9) moved = true; else { at[i] = a; at[j] = b; }
    }
    if (!moved) break;
  }
  // Ещё проход: каждый вид цветов — по всему букету, а не на одной стороне.
  // Меняем местами, если середина каждого вида ближе к середине букета, а соседство почти не портится.
  if (n <= 80) {
    const bal = () => {
      const g = {};
      at.forEach((x, i) => { const k = (g[x.f.id] ||= { x: 0, y: 0, c: 0 }); k.x += pts[i].x; k.y += pts[i].y; k.c++; });
      return Object.values(g).reduce((a, k) => a + (k.x * k.x + k.y * k.y) / k.c, 0) / (R * R);
    };
    for (let p = 0; p < 3; p++) {
      let moved = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = at[i], b = at[j];
        if (a.f.id === b.f.id) continue;
        const b0 = bal(), l0 = local(i, a) + local(j, b);
        at[i] = b; at[j] = a;
        const b1 = bal(), l1 = local(i, b) + local(j, a);
        if (b1 < b0 - 1e-6 && l1 - l0 < 0.35 * (b0 - b1) * n) moved = true; else { at[i] = a; at[j] = b; }
      }
      if (!moved) break;
    }
  }
  return at;
}

/**
 * Где лежит каждый цветок. Возвращает { small, parts, tie }:
 * parts — список { id, img, w, h, x, y, size, rot, green } в порядке рисования (дальние первыми),
 * tie — точка, где стебли перевязаны лентой.
 */
function bouquetLayout(counts, shop) {
  const items = [], green = [];
  for (const f of shop.flowers) {
    const c = Math.max(0, Math.floor(Number(counts[f.id]) || 0));
    for (let j = 0; j < c; j++) (f.green ? green : items).push({ f, j, c, k: hash(f.id + ':' + j) });
  }
  if (!items.length && !green.length) return { small: true, parts: [], tie: null };
  const n = items.length, small = n <= SMALL;
  const pts = spots(n), at = arrange(items, pts);
  const R0 = n ? Math.max(...pts.map((p) => p.r)) : 0;
  // купол: к краю головки чуть меньше и смотрят наружу
  const heads = at.map((x, i) => {
    const p = pts[i], edge = R0 ? p.r / R0 : 0;
    return { ...x, x: p.x, y: p.y, size: x.f.s * (n === 1 ? 1 : 1.14) * (1 - 0.07 * edge * edge), edge };
  });
  const ext = heads.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y) + p.size * 0.5), 0);
  // гипсофила — две веточки на штуку, чтобы облачко было гуще
  const sprigs = green.flatMap((x) => (x.f.id.startsWith('gyps') ? [x, { ...x, j: x.j + 0.5, k: (x.k + 0.37) % 1 }] : [x]))
    .map((x) => ({ ...x, frac: (x.j + 0.5) / x.c + x.k * 0.01 }))
    .sort((a, b) => a.frac - b.frac || a.f.id.localeCompare(b.f.id)); // разные виды зелени вперемешку
  const gsize = (f) => (n ? Math.min(f.s, Math.max(ext * (f.id.startsWith('gyps') ? 0.95 : 0.85), 0.9)) : f.s * 0.6);
  const gpts = sprigs.map((x, m) => {
    // снизу зелень не ставим: там стебли и лента
    const span = small ? Math.PI * 1.25 : Math.PI * 1.55, from = -Math.PI / 2 - span / 2;
    const th = from + ((m + 0.5) / sprigs.length) * span + (x.k - 0.5) * 0.35;
    const size = gsize(x.f);
    const rho = n ? Math.max(ext - size * (x.f.id.startsWith('gyps') ? 0.3 : 0.06), size * 0.3) : size * 0.25;
    return { ...x, th, x: Math.cos(th) * rho, y: Math.sin(th) * rho, size };
  });
  const gext = gpts.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y) + p.size * 0.45), 0);

  // головки — в верхней части круга, под ними стебли и лента
  const scale = Math.min(142 / Math.max(ext, 0.01), gext ? 190 / gext : Infinity, 150);
  const cx = 200, cy = 162;
  const tie = { x: 200, y: Math.min(cy + ext * scale * 0.86 + 40, 338) };
  const parts = [];
  for (const p of gpts) {
    const v = p.f.alt && Math.floor(p.j) % 2 ? p.f.alt : p.f;
    parts.push({ id: p.f.id, img: v.id || p.f.id, w: v.w, h: v.h, x: cx + p.x * scale, y: cy + p.y * scale, size: p.size * scale,
      rot: (p.th * 180) / Math.PI + 90 + (p.k - 0.5) * 30, green: true, z: -1 });
  }
  for (const p of heads) {
    const ang = Math.atan2(p.y, p.x);
    const rot = p.f.dir && (p.x || p.y) ? (ang * 180) / Math.PI + 90 + (p.k - 0.5) * 20 : (p.k - 0.5) * 60;
    parts.push({ id: p.f.id, img: p.f.id, w: p.f.w, h: p.f.h, x: cx + p.x * scale, y: cy + p.y * scale, size: p.size * scale, rot, green: false, z: p.edge });
  }
  // зелень сзади, потом головки от края к середине: середина купола сверху
  parts.sort((a, b) => (a.z === -1 || b.z === -1 ? a.z - b.z : b.z - a.z));
  for (const p of parts) delete p.z;
  return { small, parts, tie };
}

const f1 = (n) => n.toFixed(1);

/** SVG букета. Картинки берутся из img/h-<id>.webp. */
function bouquetSvg(counts, shop, label) {
  const { parts, tie } = bouquetLayout(counts, shop);
  // цвет ленты: [бант, тень банта, концы, узел]; стебли: [стебель, тень]
  const rb = (shop.look && shop.look.ribbon) || ['#f2a7ba', '#c96c86', '#e98fa6', '#e07f99'];
  const st = (shop.look && shop.look.stem) || ['#5f8a52', '#3f6b3a'];
  if (!parts.length) {
    return `<svg viewBox="0 0 400 400" class="bq" role="img" aria-label="Букет пока пустой"><g fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"><path d="M200 380V250M180 376l14-120M220 376l-14-120" stroke-dasharray="2 9"/><circle cx="200" cy="170" r="70" stroke-dasharray="8 10"/></g></svg>`;
  }
  let stems = '', bow = '';
  if (tie) {
    // стебли от каждой головки сходятся к ленте и идут вниз пучком
    const all = [...parts].sort((a, b) => a.x - b.x); // слева направо, чтобы пучок под лентой не перекрещивался
    const n = all.length;
    stems = all.map((p, i) => {
      const sx = p.x, sy = p.y + p.size * (p.green ? 0.3 : 0.25);
      const bx = tie.x + (i - (n - 1) / 2) * Math.min(2.2, 26 / n), ex = tie.x + (i - (n - 1) / 2) * Math.min(5.5, 64 / n);
      return `<path d="M${f1(sx)} ${f1(sy)}C${f1(sx)} ${f1((sy + tie.y) / 2 + 10)} ${f1(bx)} ${f1(tie.y - 30)} ${f1(bx)} ${f1(tie.y)}L${f1(ex)} ${f1(tie.y + 74)}"/>`;
    }).join('');
    stems = `<g fill="none" stroke="${st[0]}" stroke-width="3.6" stroke-linecap="round">${stems}</g><g fill="none" stroke="${st[1]}" stroke-width="1" stroke-linecap="round" opacity=".5">${stems.replace(/<g[^>]*>|<\/g>/g, '')}</g>`;
    const { x, y } = tie;
    bow = `<g transform="translate(${f1(x)} ${f1(y)})"><path d="M-3 2c-10 10-14 30-12 44 6-6 10-14 12-20M3 2c10 10 14 30 12 44-6-6-10-14-12-20" fill="${rb[2]}"/>` +
      `<path d="M0 0c-14-16-38-18-40-6s22 14 40 6zM0 0c14-16 38-18 40-6s-22 14-40 6z" fill="${rb[0]}" stroke="${rb[1]}" stroke-width="1.5"/>` +
      `<rect x="-14" y="-7" width="28" height="14" rx="6" fill="${rb[0]}" stroke="${rb[1]}" stroke-width="1.5"/><rect x="-6" y="-8" width="12" height="16" rx="5" fill="${rb[3]}"/></g>`;
  }
  const imgs = parts.map((p) => {
    const m = Math.max(p.w, p.h), w = (p.size * p.w) / m, h = (p.size * p.h) / m;
    return `<image href="img/h-${p.img}.webp" x="${f1(-w / 2)}" y="${f1(-h / 2)}" width="${f1(w)}" height="${f1(h)}" transform="translate(${f1(p.x)} ${f1(p.y)}) rotate(${p.rot.toFixed(0)})"/>`;
  }).join('');
  return `<svg viewBox="0 0 400 400" class="bq" role="img" aria-label="${label || 'Ваш букет'}"><defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".35"/></filter></defs>${stems}<g filter="url(#sh)">${imgs}</g>${bow}</svg>`;
}



// Часы работы, день и время, текст заказа. Здесь нет работы со страницей, всё проверяется тестами.
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WEEK = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toTime = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const shortTime = (t) => t.replace(/^0/, ''); // 09:00 → 9:00

/** Дата и минуты по времени магазина. Часовой пояс телефона не важен. */
function shopNow(nowMs, shop) {
  const d = new Date(nowMs + shop.utcOffset * 3600e3);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), day: d.getUTCDate(), wd: d.getUTCDay(), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

/** «Открыто круглосуточно», «Открыто до 21:00» или «Закрыто, откроемся в 9:00» */
function openState(min, shop) {
  if (shop.allDay) return { open: true, text: shop.openText || 'Открыто круглосуточно' };
  const open = min >= toMin(shop.open) && min < toMin(shop.close);
  return { open, text: open ? 'Открыто до ' + shortTime(shop.close) : 'Закрыто, откроемся в ' + shortTime(shop.open) };
}

/** «Сейчас в Москве 16:32, магазин открыт» — часы и минуты по времени магазина */
function nowText(nowMs, shop) {
  const n = shopNow(nowMs, shop), s = openState(n.min, shop);
  return { time: toTime(n.min), open: s.open };
}

/**
 * Время на выбор в день dayIndex (0 — сегодня): с шагом, в часы работы и не раньше, чем соберут букет.
 * Букет может быть готов уже после полуночи: тогда сегодня пусто, а завтра время начинается не с 0:00, а с готовности.
 * Круглосуточно: с 0:00 до 23:30 при шаге 30 минут.
 */
function slotsForDay(dayIndex, min, shop) {
  const step = shop.pickupStepMin;
  const first = shop.allDay ? 0 : toMin(shop.open);
  const last = (shop.allDay ? 24 * 60 : toMin(shop.close)) - step;
  const ready = Math.ceil((min + shop.pickupLeadMin) / step) * step - dayIndex * 24 * 60; // минуты от начала этого дня
  const from = Math.max(first, ready);
  const out = [];
  for (let t = from; t <= last; t += step) out.push(toTime(t));
  return out;
}

/**
 * Дни на выбор: сегодня (если ещё успеют собрать), завтра и дальше на daysAhead дней.
 * Каждый день: { key, label, slots }.
 */
function pickupDays(nowMs, shop) {
  const now = shopNow(nowMs, shop), out = [];
  for (let i = 0; out.length < shop.daysAhead && i <= shop.daysAhead; i++) {
    const d = new Date(Date.UTC(now.y, now.mo, now.day + i));
    const date = `${d.getUTCDate()}\u00a0${MONTHS[d.getUTCMonth()]}`;
    const label = i === 0 ? `сегодня, ${date}` : i === 1 ? `завтра, ${date}` : `${WEEK[d.getUTCDay()]}, ${date}`;
    const slots = slotsForDay(i, now.min, shop);
    if (slots.length) out.push({ key: d.toISOString().slice(0, 10), label, slots });
  }
  return out;
}

/**
 * Текст заказа для WhatsApp.
 * @param {object} r результат countBouquet
 * @param {{ delivery: boolean, dayLabel: string, time: string, wish?: string, card?: string }} o выбор гостя
 */
function orderText(r, o, shop, rub) {
  const clean = (s) => String(s || '').replace(/\s+\n/g, '\n').trim();
  const when = `${o.dayLabel}, к\u00a0${shortTime(o.time)}`;
  const off = r.lines.filter((l) => l.off).map((l) => `${l.name}, ${l.pct}\u00a0% — −${rub(l.off)}`);
  return [
    'Здравствуйте! Хочу заказать букет.',
    ...r.lines.map((l) => `${l.name} — ${l.count}\u00a0шт.`),
    off.length && `Скидка: ${off.join("; ")}.`,
    `Сумма по ценам с сайта: ${rub(r.total)}, без упаковки.`,
    o.delivery ? `Нужна доставка: ${when}. Адрес и условия доставки обсудим.` : `Заберу сам: ${when}, ${shop.place.short}.`,
    clean(o.wish) && `Пожелание к букету: ${clean(o.wish)}`,
    clean(o.card) && `Текст открытки: ${clean(o.card)}`,
  ].filter(Boolean).join('\n');
}
const whatsappUrl = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;



// Работа страницы. Ничего не сохраняет и никуда не отправляет сам.
(() => {
  const shop = JSON.parse(document.getElementById('shop').textContent);
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const counts = {};
  const day = $('#day'), time = $('#time'), send = $('#send'), bar = $('#bar');
  let days = [];

  // Для картинок-примеров: адрес#c=rose-mo:3,tulip:2
  const m = location.hash.match(/c=([\w:,-]+)/);
  // Без адреса#c= страница открывается с готовым набором из config.js (start)
  const startSet = shop.sets.find((s) => s.id === shop.start);
  if (!m && startSet) Object.assign(counts, startSet.items);
  if (m) for (const pair of m[1].split(',')) { const [id, k] = pair.split(':'); if (shop.flowers.some((f) => f.id === id)) counts[id] = Math.min(99, Number(k) || 0); }

  function update(said) {
    const r = countBouquet(counts, shop), total = rub(r.total);
    for (const e of $$('[data-bouquet]')) e.innerHTML = bouquetSvg(counts, shop, `Ваш букет: ${countText(r)}`);
    for (const e of $$('[data-sum]')) e.textContent = total;
    for (const e of $$('[data-count]')) e.textContent = countText(r);
    for (const e of $$('[data-even]')) e.hidden = !r.even;
    for (const e of $$('[data-reset]')) e.hidden = r.empty;
    // скидка: подсказка «ещё 3 розы — и скидка 10 %» и строка «Скидка −600 ₽»
    const hint = r.next ? r.next.text.replace(/^е/, 'Е') : '';
    for (const e of $$('[data-next]')) { e.textContent = hint; e.hidden = !hint; }
    for (const e of $$('[data-disc]')) e.textContent = '−' + rub(r.discount);
    for (const e of $$('[data-got]')) e.hidden = !r.discount;
    for (const e of $$('[data-offrow]')) e.hidden = !r.discount;
    for (const o of $$('[data-n]')) {
      const n = counts[o.dataset.n] || 0;
      o.textContent = n;
      o.previousElementSibling.setAttribute('aria-disabled', String(!n));
      o.closest('[data-row]').classList.toggle('on', n > 0);
    }
    for (const b of $$('[data-set]')) {
      const s = shop.sets.find((x) => x.id === b.dataset.set);
      b.setAttribute('aria-pressed', String(shop.flowers.every((f) => (counts[f.id] || 0) === (s.items[f.id] || 0))));
    }
    const lines = r.lines.map((l) => {
      const row = el('div', 'ln');
      row.append(el('span', '', `${l.name} × ${l.count}${l.off ? `, скидка ${l.pct}\u00a0%` : ''}`), el('b', '', rub(l.sum)));
      return row;
    });
    $('#lines').replaceChildren(...(lines.length ? lines : [el('p', 'empty', 'Пока пусто. Добавьте цветы кнопкой «+».')]));
    send.disabled = r.empty;
    if (r.empty) $('#result').hidden = true;
    else if (!$('#result').hidden) $('#msg').textContent = message(r);
    showBar();
    if (said) $('#say').textContent = `${said}. Сумма ${total}.`;
  }
  function message(r) {
    const d = days.find((x) => x.key === day.value) || days[0];
    return orderText(r, {
      delivery: $('input[name=how]:checked').value === 'delivery',
      dayLabel: d ? d.label : '', time: time.value, wish: $('#wish').value, card: $('#card').value,
    }, shop, rub);
  }

  // ---- Часы и время
  function fillTimes() {
    const d = days.find((x) => x.key === day.value) || days[0], was = time.value;
    time.replaceChildren(...(d ? d.slots : []).map((t) => { const o = el('option', '', 'к ' + t.replace(/^0/, '')); o.value = t; return o; }));
    if (d && d.slots.includes(was)) time.value = was;
  }
  function clock() {
    const now = shopNow(Date.now(), shop), s = openState(now.min, shop);
    for (const e of $$('[data-open]')) { e.textContent = s.text; e.classList.toggle('shut', !s.open); }
    const t = nowText(Date.now(), shop);
    for (const e of $$('[data-now]')) e.textContent = t.time;
    const next = pickupDays(Date.now(), shop), was = day.value;
    if (JSON.stringify(next) === JSON.stringify(days)) return;
    days = next;
    day.replaceChildren(...days.map((d) => { const o = el('option', '', d.label); o.value = d.key; return o; }));
    if (days.some((d) => d.key === was)) day.value = was;
    fillTimes();
  }

  // ---- Нижняя панель на телефоне: видна, когда в букете что-то есть, а сумма и оформление не на экране
  let sumSeen = true, orderSeen = false;
  function showBar() {
    const on = !send.disabled && !sumSeen && !orderSeen;
    bar.hidden = !on;
  }
  new IntersectionObserver(([x]) => { sumSeen = x.isIntersecting; showBar(); }).observe($('#total'));
  new IntersectionObserver(([x]) => { orderSeen = x.isIntersecting; showBar(); }, { rootMargin: '0px 0px -40% 0px' }).observe($('#order'));

  // ---- События
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (b) {
      const id = b.dataset.id, was = counts[id] || 0;
      counts[id] = Math.min(99, Math.max(0, was + Number(b.dataset.add)));
      if (counts[id] !== was) update(`${b.parentElement.getAttribute('aria-label')}: ${counts[id]}`);
      return;
    }
    const s = e.target.closest('[data-set]');
    if (s) {
      const set = shop.sets.find((x) => x.id === s.dataset.set);
      for (const k of Object.keys(counts)) delete counts[k];
      Object.assign(counts, set.items);
      update(`Набор «${set.name}»`);
      return;
    }
    if (e.target.closest('[data-reset]')) {
      for (const k of Object.keys(counts)) counts[k] = 0;
      update('Букет пустой, добавьте цветы');
      $('#pick-h').scrollIntoView({ block: 'start' });
      return;
    }
    const t = e.target.closest('[data-tab]');
    if (t) {
      for (const x of $$('[data-tab]')) x.setAttribute('aria-selected', String(x === t));
      for (const p of $$('[data-panel]')) p.hidden = p.dataset.panel !== t.dataset.tab;
      return;
    }
    const a = e.target.closest('[data-go]');
    if (a) { e.preventDefault(); $('#order').scrollIntoView(); $('#order-h').focus({ preventScroll: true }); }
  });
  day.addEventListener('change', () => { fillTimes(); update(); });
  for (const x of [time, $('#wish'), $('#card')]) x.addEventListener('input', () => update());
  $('#card').addEventListener('input', () => { $('#card-n').textContent = $('#card').value.length; });
  const pickupHint = $('#how-hint').textContent;
  for (const r of $$('input[name=how]')) r.addEventListener('change', () => {
    const del = r.value === 'delivery' && r.checked;
    $('#when-l').textContent = del ? 'Когда нужен букет' : 'Когда заберёте';
    $('#how-hint').textContent = del ? 'Условия доставки уточнит магазин: адрес и стоимость обсудите в переписке.' : pickupHint;
    update();
  });

  send.addEventListener('click', () => {
    clock();
    const text = message(countBouquet(counts, shop));
    if (!shop.demo) { open(whatsappUrl(shop.whatsapp, text), '_blank', 'noopener'); return; }
    $('#msg').textContent = text;
    $('#result').hidden = false;
    $('#result').scrollIntoView({ block: 'nearest' });
  });

  clock();
  setInterval(clock, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clock(); });
  update();
})();
