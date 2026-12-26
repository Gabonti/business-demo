const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('ru-RU').replace('-', '−');
const kzt = (n) => `${num(n)} ₸`;
const mln = (n) => `${(n / 1e6).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace('-', '−')}\u00a0млн\u00a0₸`;
const pct = (n) => `${(n * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace('-', '−')}%`;
const date = (s, o = { day: 'numeric', month: 'long' }) => new Date(s).toLocaleDateString('ru-RU', { timeZone: 'UTC', ...o }).replace(' г.', '').replaceAll(' ', '\u00a0');
const shortDate = (s) => date(s, { day: '2-digit', month: '2-digit' });
const signed = (n, f = kzt) => `<span class="${n < 0 ? 'bad' : ''}">${f(n)}</span>`;
const plural = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);
const B = (s) => `<b>${s}</b>`;

let config;
const pdf = '<button class="action" type="button" data-print>Сохранить в PDF</button>';
const csv = (name) => `<a class="action" href="/csv/${name}" download>Скачать для Excel</a>`;
const printed = () => `<p class="print-only">${esc(config.company)}. Демо, данные вымышлены. Состояние на ${date(config.asOf, { day: 'numeric', month: 'long', year: 'numeric' })}</p>`;
const has = (screen) => config.modules.includes(screen.split('/')[0]);

// Таблица: колонки [заголовок, функция ячейки, число ли]
const table = (cols, rows, total) => `<div class="scroll"><table><thead><tr>${cols.map(([h, , n]) => `<th class="${n ? 'num' : ''}">${h}</th>`).join('')}</tr></thead><tbody>
  ${rows.map((r) => `<tr>${cols.map(([, f, n]) => `<td class="${n ? 'num' : ''}">${f(r)}</td>`).join('')}</tr>`).join('')}
  ${total ? `<tr class="total">${total.map((v, i) => `<td class="${cols[i][2] ? 'num' : ''}">${v}</td>`).join('')}</tr>` : ''}</tbody></table></div>`;

// Круглые деления оси
function ticks(min, max) {
  const raw = (max - min) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const list = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) list.push(v);
  return list;
}
const axis = (n) => (n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace('-', '−');

// ghost: значения для сравнения, рисуются бледной линией.
// opts.zero: подписать порог нуля. opts.note: { i, text } пометка на дате, например дата крупной оплаты
let chartNo = 0;
function chart(kind, points, label, ghost = [], opts = {}) {
  const W = 1080, H = 300, L = 44, R = 20, T = 34, B = 30;
  const values = points.map((p) => p.value);
  const t = ticks(Math.min(0, ...values, ...ghost), Math.max(0, ...values, ...ghost));
  const y = (v) => T + (H - T - B) * (1 - (v - t[0]) / (t.at(-1) - t[0]));
  const band = (W - L - R) / points.length;
  const x = (i) => L + band * (i + 0.5);
  const below = Math.min(...values) < 0;
  const grid = t.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? (below ? 'zero bad' : 'zero') : 'grid'}"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${axis(v)}</text>`).join('');
  const low = values.indexOf(Math.min(...values));
  let marks;
  if (kind === 'line') {
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.value)}`).join('');
    const mark = (i, up) => `<circle cx="${x(i)}" cy="${y(values[i])}" r="5" class="dot ${values[i] < 0 ? 'bad' : ''}"/><text class="val ${values[i] < 0 ? 'bad' : ''}" x="${x(i)}" y="${y(values[i]) + (up ? -12 : 22)}" text-anchor="${i > points.length - 6 ? 'end' : i < 5 ? 'start' : 'middle'}">${mln(values[i])}</text>`;
    const old = ghost.length ? `<path d="${ghost.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')}" class="line ghost"/>` : '';
    const id = `neg${++chartNo}`;
    const shade = below ? `<rect class="under" x="${L}" y="${y(0)}" width="${W - L - R}" height="${y(t[0]) - y(0)}"/><clipPath id="${id}"><rect x="0" y="${y(0)}" width="${W}" height="${H}"/></clipPath>` : '';
    const red = below ? `<path d="${path}" class="line bad" clip-path="url(#${id})"/>` : '';
    const zero = opts.zero && below ? `<text class="zero-label" x="${L + 8}" y="${y(0) + 18}">Ниже этой линии денег не хватает</text>` : '';
    let note = '';
    if (opts.note) {
      const i = opts.note.i, end = i > points.length * 0.55;
      note = `<line class="pin" x1="${x(i)}" x2="${x(i)}" y1="${T - 6}" y2="${H - B}"/><text class="cap" x="${x(i) + (end ? -8 : 8)}" y="${T - 12}" text-anchor="${end ? 'end' : 'start'}">${esc(opts.note.text)}</text>`;
    }
    marks = `${shade}${old}<path d="${path}" class="line"/>${red}${zero}${note}${mark(0, true)}${mark(low, false)}${Math.abs(low - (points.length - 1)) > 5 ? mark(points.length - 1, true) : ''}`;
  } else {
    const w = Math.min(34, band * 0.55);
    marks = points.map((p, i) => {
      const h = Math.abs(y(p.value) - y(0)), r = Math.min(4, h), s = p.value < 0 ? 1 : -1, x0 = x(i) - w / 2;
      const bar = `<path class="bar ${p.value < 0 ? 'bad' : ''}" d="M${x0},${y(0)}v${s * (h - r)}q0,${s * r} ${r},${s * r}h${w - 2 * r}q${r},0 ${r},${-s * r}v${-s * (h - r)}z"/>`;
      return bar + `<text class="val ${p.value < 0 ? 'bad' : ''}" x="${x(i)}" y="${y(p.value) + (s > 0 ? 17 : -7)}" text-anchor="middle">${(p.value / 1e6).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace('-', '−')}</text>`;
    }).join('');
  }
  const names = points.map((p, i) => p.tick ? `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${p.tick}</text>` : '').join('');
  const hits = points.map((p, i) => `<rect class="hit" x="${L + band * i}" y="${T}" width="${band}" height="${H - T - B}" ${kind === 'bars' ? 'tabindex="0"' : ''} data-tip="${esc(p.tip)}"/>`).join('');
  return `<div class="scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(label)}"><text class="unit" x="0" y="${T - 12}">млн ₸</text>${grid}${marks}${names}${hits}</svg></div>`;
}

// Крупный показатель. f: { id, name, value, note, bad, hero, tone, foot, def }
const kpi = (screen, f) => {
  if (f.raw) return f.raw;
  const big = f.value.replace(/^(−?[\d\s,]+)(.*)$/s, (_, n, unit) => `${n.trim()}<small>${unit.trim()}</small>`);
  const body = `<span class="name">${f.name}</span><b class="${f.bad ? 'bad' : ''}">${big}</b><span class="note">${f.note}</span>${f.foot || ''}`;
  const cls = `kpi${f.hero ? ' hero' : ''}${f.tone ? ` tone-${f.tone}` : ''}${f.cls ? ` ${f.cls}` : ''}`;
  if (f.href) return `<a class="${cls}" href="#${f.href}">${body}</a>`;
  return f.id ? `<a class="${cls}" href="#${screen}/${f.id}" data-kpi="${f.id}"${f.def ? ' data-default' : ''}>${body}</a>` : `<div class="${cls}">${body}</div>`;
};
// Первый показатель может быть главным: он шире остальных
const kpis = (screen, list, cls = '') => `<div class="kpis ${cls}" style="--n:${list.length};--cols:${list[0].hero ? `minmax(0,1.5fr) repeat(${list.length - 1},minmax(0,1fr))` : `repeat(${list.length},minmax(0,1fr))`}">${list.map((f) => kpi(screen, f)).join('')}</div>`;
const panel = (id, title, text, action, body) => `<section class="panel" data-panel="${id}"><div class="head"><div><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}</div>${action || ''}</div>${body}</section>`;
let drawing; // какой раздел сейчас рисуем: шапка берёт его значок
// Вывод экрана одной фразой: собирается из данных, цифры выделены
const title = (name, text, action = '', take = '') => `<header class="band"><span class="tile" aria-hidden="true"><svg viewBox="0 0 24 24">${SCREENS[drawing].icon}</svg></span><div><h1>${name}</h1><p class="lead">${text}</p></div>${action}${take ? `<p class="take">${take}</p>` : ''}</header>`;
const years = (d) => `${date(d.from)} ${d.from.slice(0, 4)} – ${date(d.to)} ${d.to.slice(0, 4)}`;
const empty = (text) => `<p class="empty">${text}</p>`;

const hours = (n) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ч`;
const bar = (share, bad) => `<span class="track ${bad ? 'bad' : ''}"><span style="width:${Math.max(0, Math.min(1, share)) * 100}%"></span></span>`;

// Полоса из долей. Первая доля самая тёмная, подписи под полосой, чтобы цвет не был единственным признаком
const stack = (items, red) => {
  const list = items.filter((i) => i.value > 0);
  if (!list.length) return '';
  const k = (n) => Math.max(22, 100 - n * 24);
  return `<div class="stack ${red ? 'red' : ''}" role="img" aria-label="${esc(list.map((i) => `${i.label}: ${mln(i.value)}`).join('; '))}">${list.map((i, n) => `<span style="flex:${i.value};--k:${k(n)}%" data-tip="${esc(`${i.label}\n${mln(i.value)}`)}"></span>`).join('')}</div>
    <ul class="key">${list.map((i, n) => `<li><i style="--k:${k(n)}%"></i><span>${esc(i.label)}</span><b>${mln(i.value)}</b></li>`).join('')}</ul>`;
};

// Каскад от выручки к прибыли. kind: total (столбик от нуля) или minus (вычитаем из предыдущего итога)
function cascade(rows) {
  let run = 0;
  const bars = rows.map((r) => {
    const from = r.kind === 'minus' ? run : 0, to = r.kind === 'minus' ? run - r.value : r.value;
    run = to;
    return { ...r, lo: Math.min(from, to), hi: Math.max(from, to) };
  });
  const min = Math.min(0, ...bars.map((b) => b.lo)), max = Math.max(...bars.map((b) => b.hi));
  const at = (v) => ((v - min) / (max - min)) * 100;
  return `<div class="cas">${bars.map((b) => `<div class="cr ${b.kind}${b.kind !== 'minus' && b.value < 0 ? ' bad' : ''}${b.strong ? ' strong' : ''}"><span class="lab">${b.label}${b.note ? `<small>${b.note}</small>` : ''}</span>
    <span class="rail">${min < 0 ? `<u style="left:${at(0)}%"></u>` : ''}<i style="left:${at(b.lo)}%;width:${Math.max(at(b.hi) - at(b.lo), 0.5)}%"></i></span>
    <b class="val">${b.kind === 'minus' ? '−' : ''}${axis(b.value)}</b><span class="share">${b.share ?? ''}</span></div>`).join('')}</div>`;
}

// Строки с полосами по убыванию. rows: { label, value, text, note, bad }. diverge: значения бывают меньше нуля
function rank(rows, diverge) {
  const lo = diverge ? Math.min(0, ...rows.map((r) => r.value)) : 0, hi = Math.max(0.0001, ...rows.map((r) => r.value));
  const at = (v) => ((v - lo) / (hi - lo)) * 100;
  return `<div class="rank">${rows.map((r) => `<div class="r${r.bad ? ' bad' : ''}"><span class="lab">${r.label}</span>
    <span class="rail">${lo < 0 ? `<u style="left:${at(0)}%"></u>` : ''}<i style="left:${at(Math.min(0, r.value))}%;width:${Math.max(Math.abs(at(r.value) - at(0)), r.value ? 0.6 : 0)}%"></i></span>
    <b class="val">${r.text}</b><span class="note">${r.note || ''}</span></div>`).join('')}</div>`;
}

// Воронка внутри показателя: ширина полосы равна числу заявок
const funnelSteps = (f) => `<span class="fun">${[['Заявки', f.total], ['С ответом', f.answered], ['Купили', f.won]].map(([name, n], i) => `<span style="--w:${n / f.total * 100}%;--k:${100 - i * 18}%"><i></i><em>${name}</em><b>${num(n)}</b></span>`).join('')}</span>`;

// Карта склада: чем больше денег в товаре, тем шире плитка
function shelf(s) {
  const dead = new Set(s.dead.map((p) => p.id)), low = new Set(s.order.map((p) => p.id));
  const list = [...s.items].filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
  const kind = (p) => (dead.has(p.id) ? 'dead' : low.has(p.id) ? 'low' : 'ok');
  const names = { ok: 'Продаётся', low: 'Скоро закончится', dead: 'Лежит без продаж' };
  const used = Object.keys(names).filter((k) => list.some((p) => kind(p) === k));
  return `<section class="shelf"><div class="head"><h2>Куда вложены деньги склада</h2><ul class="legend">${used.map((k) => `<li><i class="${k}"></i>${names[k]}</li>`).join('')}</ul></div>
    <div class="tiles">${list.map((p) => `<span class="${kind(p)}" style="--v:${Math.round(p.value / 1000)}" data-tip="${esc(`${p.name}\n${kzt(p.value)}, ${num(p.qty)} шт.\n${names[kind(p)]}`)}"><b>${esc(p.name)}</b>${mln(p.value)}</span>`).join('')}</div></section>`;
}
const stars = (n) => `<span class="stars" style="--p:${n / 5 * 100}%" aria-hidden="true">★★★★★</span>`;
const segments = (done, all) => `<span class="segs" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</span>`;

// Двенадцать маленьких столбиков внутри показателя
const spark = (months) => {
  const v = months.map((m) => m.profit), lo = Math.min(0, ...v), hi = Math.max(0, ...v), H = 30;
  const y = (n) => (H * (hi - n)) / (hi - lo || 1);
  return `<svg class="spark" viewBox="0 0 120 ${H}" preserveAspectRatio="xMinYMid" aria-hidden="true">${v.map((n, i) => `<rect class="${n < 0 ? 'bad' : ''}" x="${i * 10 + 1}" width="8" y="${Math.min(y(0), y(n))}" height="${Math.max(1.5, Math.abs(y(n) - y(0)))}" rx="1.5"/>`).join('')}</svg><span class="note">по месяцам, красным убыток</span>`;
};

const profitChart = (p) => chart('bars', p.months.map((m) => ({ value: m.profit, tick: date(`${m.month}-01`, { month: 'short' }).replace('.', ''), tip: `${date(`${m.month}-01`, { month: 'long', year: 'numeric' })}\nПрибыль ${kzt(m.profit)}\nВыручка ${kzt(m.revenue)}` })), 'Чистая прибыль по месяцам');
const lossMonths = (p) => p.months.filter((m) => m.profit < 0);
const monthsTitle = (p) => {
  const bad = lossMonths(p);
  return bad.length ? `В убытке ${plural(bad.length, 'месяц', 'месяца', 'месяцев')} из ${p.months.length}` : `Все ${p.months.length} месяцев в плюсе`;
};
const cashChart = (m) => {
  const f = m.forecast, days = [{ date: m.asOf, balance: f.start }, ...f.days];
  const pay = f.gap?.cause;
  const i = pay ? days.findIndex((d) => d.date === pay.date) : -1;
  return chart('line', days.map((d, n) => ({ value: d.balance, tick: n % 7 === 0 ? shortDate(d.date) : '', tip: `${date(d.date)}\n${kzt(d.balance)}` })), 'Прогноз остатка денег по дням', [], { zero: true, note: i > 0 ? { i, text: `${date(pay.date)}: оплата ${mln(pay.amount)}` } : null });
};
const gapText = (f) => {
  const p = f.gap.cause;
  return p ? `${date(p.date)} запланирована оплата «${esc(p.note)}», ${mln(p.amount)}. Разрыва можно избежать, если перенести её или разбить на части.` : 'Разрыва можно избежать, если перенести крупную оплату или разбить её на части.';
};
const cashTitle = (f) => (f.gap ? `${date(f.gap.date)} остаток уйдёт в минус, не хватит ${mln(-f.gap.lowest)}` : `Денег хватает на все 8 недель, минимум ${mln(f.low.balance)}`);

// Проверка «что если» для крупной оплаты
let moneyNow;
function planner(m) {
  moneyNow = m;
  const s = m.suggest || { shift: 0, parts: 1, interval: 14 };
  const group = (name, label, list, value) => `<fieldset><legend>${label}</legend><div class="seg">${list.map(([v, text]) => `<label><input type="radio" name="${name}" value="${v}" ${v === value ? 'checked' : ''}><span>${text}</span></label>`).join('')}</div></fieldset>`;
  return `<form id="planner" class="planner">${group('parts', 'На сколько частей', [[1, 'Целиком'], [2, '2'], [3, '3'], [4, '4']], s.parts)}
    ${group('interval', 'Между частями', [[7, '1 неделя'], [14, '2 недели'], [21, '3 недели']], s.interval)}
    ${group('shift', 'Перенести на', [[0, 'Нет'], [7, '1 нед.'], [14, '2 нед.'], [28, '4 нед.']], s.shift)}
    <label class="check"><input type="checkbox" name="collect"> Соберём просроченные долги за 2 недели</label></form>
    <div id="whatif" aria-live="polite"></div>`;
}
const plannerValues = () => { const f = new FormData($('#planner')); return { parts: +f.get('parts'), interval: +f.get('interval'), shift: +f.get('shift'), collect: f.has('collect') }; };
async function showWhatIf() {
  if (!$('#planner')) return;
  const w = await send('POST', '/api/whatif', plannerValues());
  const now = moneyNow.forecast;
  const same = JSON.stringify(w.planned.map((p) => [p.date, p.amount])) === JSON.stringify(now.planned.map((p) => [p.date, p.amount]));
  const points = [{ date: moneyNow.asOf, balance: now.start }, ...w.days];
  $('#whatif').innerHTML = `<div class="verdict ${w.gap ? 'no' : 'yes'}"><div><b>${w.gap ? `${date(w.gap.date)} не хватит ${mln(-w.lowest)}` : 'Разрыва нет'}</b><span>${w.gap ? 'Попробуйте больше частей или другой срок.' : `Самый низкий остаток: ${mln(w.lowest)}.`}${w.later ? ` После периода прогноза останется заплатить ${mln(w.later)}.` : ''}</span></div>
      <button class="primary" type="button" data-approve-plan ${same ? 'disabled' : ''}>${same ? 'Уже действует' : 'Утвердить'}</button></div>
    <ul class="legend"><li><i class="now"></i>По новым условиям</li><li><i></i>Как сейчас</li></ul>
    ${chart('line', points.map((d, i) => ({ value: d.balance, tick: i % 7 === 0 ? shortDate(d.date) : '', tip: `${date(d.date)}\nПо новым условиям ${kzt(d.balance)}\nКак сейчас ${kzt(i ? now.days[i - 1].balance : now.start)}` })), 'Прогноз остатка: сейчас и по новым условиям', [now.start, ...now.days.map((d) => d.balance)], { zero: true })}
    ${table([['Дата', (p) => date(p.date)], ['Оплата', (p) => esc(p.note)], ['Сумма', (p) => kzt(p.amount), true]], w.planned)}
    ${plannerValues().collect ? '<p class="note">Сбор долгов — предположение: при утверждении сохраняется только график оплаты.</p>' : ''}`;
}
async function approvePlan() {
  try {
    await send('POST', '/api/payments', plannerValues());
    await refresh();
  } catch (e) {
    alert(`Не удалось сохранить график: ${e.message}`);
  }
}
document.addEventListener('change', (e) => { if (e.target.closest('#planner')) showWhatIf(); });

// Список потерь с раскрывающимися расчётами. share: доля от суммы списка
const lossList = (items) => items.map((f) => `<details class="loss"><summary><span><b>${esc(f.title)}</b><span class="why">${esc(f.why)}</span></span>
    <span class="track"><span style="width:${f.amount / items[0].amount * 100}%"></span></span><span class="num">${mln(f.amount)}</span></summary>
    <dl class="detail"><dt>Как посчитали</dt><dd>${esc(f.formula)}</dd><dt>Что сделать</dt><dd>${esc(f.action)}</dd>
    ${has(f.screen) ? `<dt class="screen-only"></dt><dd class="screen-only"><a class="action" href="#${f.screen}">Посмотреть данные</a></dd>` : ''}</dl></details>`).join('');

// Что горит по сроку: строки от самого близкого срока
const DUE = {
  missed: (u) => [`${plural(u.count, 'новая заявка', 'новые заявки', 'новых заявок')} без ответа`, 'Их ещё можно вернуть'],
  order: (u) => [`${plural(u.count, 'товар закончится', 'товара закончатся', 'товаров закончатся')} раньше поставки`, `${esc(u.name)}${u.count > 1 ? ` и ещё ${u.count - 1}` : ''}. Поставка идёт ${plural(u.lead, 'день', 'дня', 'дней')}`],
  gap: (u) => ['Не хватит денег', `${date(u.date)}${u.cause ? `, оплата «${esc(u.cause.note)}»` : ''}`],
};
const urgentCard = (list) => `<div class="kpi k-urgent"><span class="name">Горит по сроку</span>${list.length
  ? `<div class="due-list">${list.map((u) => {
    const [what, sub] = DUE[u.id](u);
    const inner = `<span class="when ${u.id === 'gap' ? 'bad' : ''}${u.days === 0 ? ' now' : ''}">${u.days === 0 ? 'Сейчас' : `${u.days}<small>${u.days % 10 === 1 && u.days % 100 !== 11 ? 'день' : u.days % 10 >= 2 && u.days % 10 <= 4 && (u.days % 100 < 12 || u.days % 100 > 14) ? 'дня' : 'дней'}</small>`}</span><span class="what"><b>${what}</b><span>${sub}</span></span><span class="sum ${u.id === 'gap' ? 'bad' : ''}">${u.id === 'order' ? `${mln(u.amount)}` : u.id === 'gap' ? `−${mln(u.amount)}` : ''}</span>`;
    return has(u.screen) ? `<a class="due" href="#${u.screen}">${inner}</a>` : `<div class="due">${inner}</div>`;
  }).join('')}</div>`
  : empty('Срочного нет: денег хватает на 8 недель, товара хватает до поставки, свежих заявок без ответа нет.')}</div>`;

// Направления в меню. Цвет каждого задан в style.css по data-g
const GROUPS = [
  { id: 'audit', name: 'Аудит и план', screens: ['audit', 'plan', 'offer'] },
  { id: 'finance', name: 'Финансы', screens: ['profit', 'money'] },
  { id: 'sales', name: 'Продажи', screens: ['sales', 'marketing'] },
  { id: 'crm', name: 'CRM', screens: ['crm', 'tasks', 'clients', 'service'] },
  { id: 'stock', name: 'Склад', screens: ['stock'] },
  { id: 'people', name: 'Персонал', screens: ['team'] },
  { id: 'ai', name: 'ИИ и автоматизация', screens: ['office', 'automation'] },
];
const groupOf = (screen) => GROUPS.find((g) => g.screens.includes(screen)).id;

// ---- CRM: устройство экранов по образцу Krayin CRM, код свой ----
let filter = { q: '', manager: '', channel: '' };
let tasksNow, clientsNow;
const KINDS = {
  call: ['Звонок', '<path d="M13.8 16.6a1 1 0 0 0 1.2-.3l.4-.5a2 2 0 0 1 1.6-.8h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.5.4a1 1 0 0 0-.3 1.2 14 14 0 0 0 6.400 6.400"/>'],
  meeting: ['Встреча', '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>'],
  task: ['Задача', '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>'],
  note: ['Заметка', '<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V9z"/><path d="M15 3v6h6"/>'],
  change: ['Этап', '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'],
};
const icon = (kind) => `<span class="act ${kind}" aria-hidden="true"><svg viewBox="0 0 24 24">${KINDS[kind][1]}</svg></span>`;
const avatar = (name) => { const clean = String(name).replace(/[«»"]/g, '').trim() || '?'; return `<span class="ava" style="--t:${[...clean].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360}" aria-hidden="true">${esc(clean.split(/\s+/).filter((w) => !/^\d/.test(w)).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span>`; };
const dueDay = (a) => a.due.slice(0, 10);
const dueText = (due, asOf) => { const d = due.slice(0, 10), n = Math.round((Date.parse(d) - Date.parse(asOf)) / 864e5); return `${n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n === -1 ? 'вчера' : date(d)}, ${due.slice(11)}`; };

const matches = (l) => (!filter.manager || String(l.manager_id) === filter.manager) && (!filter.channel || l.channel === filter.channel)
  && (!filter.q || [l.company, l.contact, l.phone, l.phone.replace(/\D/g, '')].some((v) => v.toLowerCase().includes(filter.q.toLowerCase().trim())));
const nextStep = (l) => {
  if (['won', 'lost'].includes(l.stage)) return '';
  if (l.stage === 'new' && l.response_hours === null) return `<span class="step-next bad">Ждёт ответа ${l.days ? plural(l.days, 'день', 'дня', 'дней') : 'с сегодня'}</span>`;
  if (!l.next) return '<span class="step-next none">Нет следующего шага</span>';
  return `<span class="step-next ${dueDay(l.next) < config.asOf ? 'bad' : ''}">${KINDS[l.next.kind][0]}: ${dueText(l.next.due, config.asOf)}</span>`;
};
function deals(list) {
  const found = crm.board.filter(matches);
  if (list) {
    return found.length ? table([['Сделка', (l) => `<a class="who-cell" href="#crm/${l.id}">${avatar(l.company)}<span><b>${esc(l.company)}</b><small>${esc(l.contact)}, ${esc(l.phone)}</small></span></a>`], ['Этап', (l) => `<span class="stage-chip" data-st="${l.stage}">${crm.stages[l.stage]}</span>`], ['Менеджер', (l) => esc(l.manager)], ['Источник', (l) => esc(l.channel)], ['Следующий шаг', nextStep], ['Сумма', (l) => kzt(l.amount), true]], found) : empty('Ничего не найдено. Измените поиск или фильтры.');
  }
  const all = sum(found, (l) => l.amount) || 1;
  return `<div class="scroll board-wrap"><div class="board">${Object.entries(crm.stages).map(([id, name]) => {
    const cards = found.filter((l) => l.stage === id), total = sum(cards, (l) => l.amount);
    return `<section class="col" data-stage="${id}" aria-label="${name}"><header><h3>${name} <span>${cards.length}</span></h3>${id === 'new' ? '<button type="button" class="plus" data-new aria-label="Новая сделка">+</button>' : ''}<p><b>${mln(total)}</b><i class="share" aria-hidden="true"><i style="width:${total / all * 100}%"></i></i></p></header>
      <div class="cards">${cards.map((l) => `<a class="card" draggable="true" href="#crm/${l.id}" data-lead="${l.id}"><span class="top">${avatar(l.contact || l.company)}<span><b>${esc(l.company)}</b><small>${esc(l.contact)}, ${esc(l.city)}</small></span></span>
        <span class="subject">${esc(l.interest || 'Интерес не указан')}</span><span class="chips"><i class="money">${kzt(l.amount)}</i><i>${esc(l.manager)}</i><i>${esc(l.channel)}</i></span>${nextStep(l)}</a>`).join('') || '<p class="none">Пусто</p>'}</div></section>`;
  }).join('')}</div></div>`;
}

// Карточка сделки: слева данные, справа этапы и история
function dealPage(l) {
  const c = l.client, flow = Object.entries(crm.stages), at = flow.findIndex(([id]) => id === l.stage);
  const rows = (list) => `<dl class="facts-list">${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  const events = [
    ...l.activities.map((a) => ({ ...a, tab: a.kind, open: a.kind !== 'change' && !a.done })),
    ...l.notes.map((n) => ({ kind: 'note', date: n.date, text: n.text })),
    { kind: 'change', date: l.created, text: `Заявка пришла: ${l.channel}${l.response_hours === null ? '. Ответа ещё не было' : `. Ответили через ${hours(l.response_hours)}`}` },
  ].sort((a, b) => (b.open || 0) - (a.open || 0) || (a.open ? a.due.localeCompare(b.due) : b.date.localeCompare(a.date)));
  const tabs = [['', 'Все'], ['open', 'Запланировано'], ['note', 'Заметки'], ['call', 'Звонки'], ['meeting', 'Встречи'], ['task', 'Задачи'], ['change', 'Изменения']];
  const count = (id) => events.filter((e) => !id || (id === 'open' ? e.open : e.kind === id)).length;
  return `<p class="crumbs"><a href="#crm">Сделки</a> / ${esc(l.company)}</p><div class="deal">
    <aside><div class="deal-top">${avatar(l.company)}<div><h1>${esc(l.company)}</h1><p>${esc(l.interest || 'Интерес не указан')}</p></div></div>
      <div class="quick">${['call', 'meeting', 'task', 'note'].map((k) => `<button type="button" class="${k}" data-compose="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${KINDS[k][1]}</svg>${KINDS[k][0]}</button>`).join('')}</div>
      <section><h2>О сделке<button type="button" class="action" data-edit="${l.id}">Изменить</button></h2>${rows([['Сумма', B(kzt(l.amount))], ['Менеджер', esc(l.manager)], ['Источник', esc(l.channel)], ['Создана', date(l.created)], ['Первый ответ', l.response_hours === null ? '<span class="bad">не было</span>' : `через ${hours(l.response_hours)}`]])}</section>
      <section><h2>Контакт</h2>${rows([['Имя', esc(l.contact || 'не указано')], ['Телефон', l.phone ? `<a href="tel:${esc(l.phone.replace(/[^+\d]/g, ''))}">${esc(l.phone)}</a>` : 'не указан'], ['Город', esc(l.city || 'не указан')]])}</section>
      <section><h2>Покупки</h2>${c ? rows([['Заказов', num(c.orders)], ['На сумму', kzt(c.revenue)], ['Последний', date(c.lastSale)], ['Долг', c.debt ? `${kzt(c.debt)}${c.overdue ? `<br><span class="bad">просрочено ${kzt(c.overdue)}</span>` : ''}` : 'нет']]) : '<p class="note">Компания ещё ничего не покупала.</p>'}</section></aside>
    <div><div class="flow" role="group" aria-label="Этап сделки">${flow.map(([id, name], i) => `<button type="button" data-set-stage="${id}" data-id="${l.id}" class="${i < at && at < 4 ? 'past' : ''}" ${i === at ? 'aria-current="step"' : ''}>${name}</button>`).join('')}</div>
      <form id="compose" data-id="${l.id}" hidden></form>
      <div class="history"><nav class="tabs" aria-label="История">${tabs.map(([id, name]) => `<button type="button" data-tab="${id}" ${id ? '' : 'aria-current="true"'}>${name}<i>${count(id)}</i></button>`).join('')}</nav>
        <ul>${events.map((e) => `<li data-kind="${e.kind}" ${e.open ? 'data-open' : ''}>${icon(e.kind)}<div><b>${esc(e.text)}</b><span class="note">${KINDS[e.kind][0]}${e.due ? `, ${dueText(e.due, l.asOf)}` : `, ${date(e.date)}`}${e.open && dueDay(e) < l.asOf ? ' <span class="bad">просрочено</span>' : ''}</span></div>${e.due ? `<button type="button" class="ghost" data-done="${e.id}" data-to="${e.done ? '' : 1}">${e.done ? 'Вернуть' : 'Выполнено'}</button>` : ''}</li>`).join('')}</ul><p class="empty" hidden>Здесь пока ничего нет.</p></div></div></div>`;
}
function compose(kind) {
  const f = $('#compose');
  f.hidden = false;
  f.dataset.kind = kind;
  const tomorrow = new Date(Date.parse(config.asOf) + 864e5).toISOString().slice(0, 10);
  f.innerHTML = `<b>${KINDS[kind][0]}</b><input name="text" maxlength="500" required placeholder="${{ call: 'О чём поговорить', meeting: 'Цель встречи', task: 'Что сделать', note: 'Текст заметки' }[kind]}" aria-label="Текст">
    ${kind === 'note' ? '' : `<input name="due" type="datetime-local" required value="${tomorrow}T10:00" aria-label="Когда">`}<button class="primary">Добавить</button><button type="button" class="ghost" data-cancel>Отмена</button><p class="bad" role="alert"></p>`;
  f.elements.text.focus();
}

function taskGroups(who) {
  const t = tasksNow, mine = t.list.filter((a) => !who || String(a.manager_id) === who), open = mine.filter((a) => !a.done);
  const tomorrow = new Date(Date.parse(t.asOf) + 864e5).toISOString().slice(0, 10);
  const groups = [['late', 'Просрочено', open.filter((a) => dueDay(a) < t.asOf)], ['now', 'Сегодня', open.filter((a) => dueDay(a) === t.asOf)], ['soon', 'Завтра', open.filter((a) => dueDay(a) === tomorrow)], ['later', 'Позже', open.filter((a) => dueDay(a) > tomorrow)]];
  return `<div class="lanes">${groups.map(([id, name, list]) => `<section class="lane ${id}"><h2>${name}<span>${list.length}</span></h2>${list.map((a) => `<div class="todo"><button type="button" class="tick" data-done="${a.id}" data-to="1" aria-label="Выполнено: ${esc(a.text)}"></button><div><b>${esc(a.text)}</b><a href="#crm/${a.lead_id}">${esc(a.company)}</a><span class="note">${KINDS[a.kind][0]}, ${dueText(a.due, t.asOf)}<br>${esc(a.manager)}</span></div></div>`).join('') || '<p class="none">Пусто</p>'}</section>`).join('')}</div>`;
}

const CLIENTS_SHOWN = 40;
function clientRows(q) {
  const s = q.toLowerCase().trim();
  const list = clientsNow.filter((c) => !s || [c.company, c.contact, c.phone, c.phone.replace(/\D/g, ''), c.city].some((v) => v.toLowerCase().includes(s)));
  if (!list.length) return empty('Никого не нашли. Попробуйте часть названия или телефона.');
  return table([['Компания', (c) => `<a class="who-cell" ${c.lead ? `href="#crm/${c.lead}"` : ''}>${avatar(c.company)}<span><b>${esc(c.company)}</b><small>${esc(c.city)}</small></span></a>`], ['Контакт', (c) => (c.contact ? `${esc(c.contact)}<br><span class="note">${esc(c.phone)}</span>` : '—')], ['Открытые сделки', (c) => c.open || '—', true], ['Последняя покупка', (c) => (c.lastSale ? date(c.lastSale) : '<span class="note">не покупали</span>')], ['Купили на', (c) => (c.revenue ? kzt(c.revenue) : '—'), true], ['Должны', (c) => (c.debt ? `${kzt(c.debt)}${c.overdue ? `<br><span class="bad">просрочено ${kzt(c.overdue)}</span>` : ''}` : '—'), true]], list.slice(0, CLIENTS_SHOWN))
    + (list.length > CLIENTS_SHOWN ? `<p class="note">Показаны ${CLIENTS_SHOWN} из ${list.length}. Остальных найдите поиском.</p>` : '');
}

// Почему отказались: без причины отказ не сохраняем
const askReason = () => new Promise((resolve) => {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<form method="dialog"><h2>Почему сделка не состоялась?</h2><div class="reasons">${['Дорого', 'Купили у другого', 'Не дозвонились', 'Нет нужного товара', 'Передумали'].map((r) => `<label><input type="radio" name="reason" value="${r}" required>${r}</label>`).join('')}</div><div class="buttons"><button type="button" class="ghost" data-close>Отмена</button><button class="primary">Отметить отказ</button></div></form>`;
  document.body.append(dialog);
  let reason = null;
  dialog.querySelector('form').addEventListener('submit', (e) => { reason = new FormData(e.target).get('reason'); });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { dialog.remove(); resolve(reason); });
  dialog.showModal();
});

document.addEventListener('input', (e) => {
  const f = e.target.closest('[data-filter]');
  if (f) { filter[f.dataset.filter] = f.value; $('#deals').innerHTML = deals(location.hash === '#crm/list'); }
  if (e.target.id === 'client-q') $('#clients').innerHTML = clientRows(e.target.value);
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'compose') return;
  e.preventDefault();
  const f = e.target, v = Object.fromEntries(new FormData(f)), id = f.dataset.id;
  try {
    if (f.dataset.kind === 'note') await send('PATCH', `/api/leads/${id}`, { note: v.text });
    else await send('POST', `/api/leads/${id}/activities`, { ...v, kind: f.dataset.kind });
    await refresh();
  } catch (err) {
    f.querySelector('[role="alert"]').textContent = err.message;
  }
});
document.addEventListener('click', async (e) => {
  const on = (sel) => e.target.closest(sel);
  let b;
  if ((b = on('[data-compose]'))) compose(b.dataset.compose);
  if (on('[data-cancel]')) $('#compose').hidden = true;
  if ((b = on('[data-edit]'))) openLead(b.dataset.edit);
  if ((b = on('[data-set-stage]')) && !b.hasAttribute('aria-current')) moveLead(b.dataset.id, b.dataset.setStage);
  if ((b = on('[data-tab]'))) {
    const t = b.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((x) => (x === b ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
    const items = [...document.querySelectorAll('.history li')];
    items.forEach((li) => { li.hidden = !!t && (t === 'open' ? !('open' in li.dataset) : li.dataset.kind !== t); });
    $('.history .empty').hidden = items.some((li) => !li.hidden);
  }
  if ((b = on('[data-who]'))) {
    document.querySelectorAll('[data-who]').forEach((x) => (x === b ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current')));
    $('#tasks').innerHTML = taskGroups(b.dataset.who);
  }
  if ((b = on('[data-done]'))) {
    const who = $('#who [aria-current]')?.dataset.who;
    try {
      await send('PATCH', `/api/activities/${b.dataset.done}`, { done: b.dataset.to === '1' });
      await refresh();
      if (who) $(`[data-who="${who}"]`).click();
    } catch (err) {
      alert(`Не удалось сохранить: ${err.message}`);
    }
  }
});

// data: какие расчёты нужны экрану
const SCREENS = {
  audit: { title: 'Аудит', data: ['audit', 'profit', 'money'], icon: '<path d="m8 11 2 2 4-4"/><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', render(a, p, m) {
    const top = a.year[0];
    const more = a.yearTotal > a.profit;
    return title('Аудит', `${years(a)}.<span class="screen-only"> Нажмите на показатель, чтобы увидеть, из чего он состоит.</span>`, pdf,
      `Потери за год ${more ? 'больше' : 'меньше'} чистой прибыли: ${B(mln(a.yearTotal))} против ${B(mln(a.profit))}.`)
      + kpis('audit', [
        { id: 'profit', name: 'Заработали', value: mln(a.profit), note: `чистая прибыль, ${pct(a.profit / a.revenue)} от выручки ${mln(a.revenue)}`, foot: spark(p.months), cls: 'k-profit' },
        { id: 'losses', name: 'Теряем за год', value: mln(a.yearTotal), bad: true, hero: true, tone: 'bad', def: true, cls: 'k-loss',
          note: top ? `Оценка по ${plural(a.year.length, 'причине', 'причинам', 'причинам')}. Больше всего: ${B(esc(top.short))}, ${mln(top.amount)}, ${pct(top.amount / a.yearTotal)}` : 'Потерь не найдено',
          foot: stack(a.year.map((f) => ({ label: f.short, value: f.amount })), true) },
        { name: 'Горит по сроку', value: '', note: '', cls: 'k-urgent', raw: urgentCard(a.urgent) },
        { id: 'frozen', name: 'Заморожено', value: mln(a.frozenTotal), note: 'деньги есть, но пользоваться ими нельзя', foot: stack(a.frozen.map((f) => ({ label: f.short, value: f.amount }))), cls: 'k-frozen' },
      ], 'audit')
      + panel('losses', 'Где теряется прибыль', 'Оценка прибыли, которую компания недополучила за год.', '', a.year.length ? lossList(a.year) : empty('Потерь за год не найдено.'))
      + panel('frozen', 'Где заморожены деньги', 'Эти деньги есть, но пользоваться ими нельзя. С потерями за год их не складываем.', '', a.frozen.length ? lossList(a.frozen) : empty('Замороженных денег нет.'))
      + (m.forecast.gap ? panel('gap', cashTitle(m.forecast), gapText(m.forecast), has('money') ? '<a class="action" href="#money/cash">Посмотреть по неделям</a>' : '', cashChart(m)) : '')
      + panel('profit', `${monthsTitle(p)}: чистая прибыль по месяцам`, '', has('profit') ? '<a class="action" href="#profit/categories">На чём зарабатываем</a>' : '', profitChart(p));
  } },

  plan: { title: 'План на 90 дней', data: ['plan', 'audit'], icon: '<path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="m9 15 2 2 4-4"/>', render(p, a) {
    const names = ['Дни 1–30', 'Дни 31–60', 'Дни 61–90'];
    const count = p.steps.reduce((n, s) => n + s.tasks.length, 0);
    const tasks = p.steps.flatMap((s) => s.tasks);
    const best = tasks.filter((t) => t.group === 'year').sort((x, y) => y.effect - x.effect)[0];
    const phases = p.steps.map((s, i) => ({ label: names[i], value: sum(s.tasks.filter((t) => t.group === 'year'), (t) => t.effect) }));
    return title('План на 90 дней', `${date(p.asOf)} – ${date(p.until)}. Эффект рассчитан из сумм аудита. Это цель, а не гарантия.`, pdf,
      `За 90 дней вернём ${B(`${mln(p.yearEffect)} прибыли в год`)}${a.yearTotal ? `, это ${pct(p.yearEffect / a.yearTotal)} потерь` : ''}, и ${B(mln(p.frozenEffect))} денег в оборот.${best ? ` Крупнее всего эффект от меры «${esc(best.loss)}»: +${mln(best.effect)} в год.` : ''}`)
      + kpis('plan', [
        { name: 'Дополнительная прибыль', value: `${mln(p.yearEffect)}/год`, note: `когда все меры заработают, ${pct(p.yearEffect / (a.yearTotal || 1))} от потерь за год (${mln(a.yearTotal)})`, hero: true, foot: stack(phases) },
        { name: 'Вернётся в оборот', value: mln(p.frozenEffect), note: 'один раз, из долгов и товара', foot: stack(p.steps.map((s, i) => ({ label: names[i], value: sum(s.tasks.filter((t) => t.group === 'frozen'), (t) => t.effect) }))) },
        { name: 'Задачи', value: `${count}`, note: 'у каждой есть ответственный и срок' },
      ])
      + p.steps.map((s, i) => {
        const year = sum(s.tasks.filter((t) => t.group === 'year'), (t) => t.effect), frozen = sum(s.tasks.filter((t) => t.group === 'frozen'), (t) => t.effect);
        const effect = [year && `+${mln(year)} в год`, frozen && `${mln(frozen)} в оборот`].filter(Boolean).join(' · ');
        return `<div class="step">${panel(s.title, `${names[i]}: ${s.title}`, '', effect ? `<span class="phase">${effect}</span>` : '', table([
          ['Срок', (t) => `<span class="num">${shortDate(t.date)}</span>`],
          ['Задача', (t) => `<b>${esc(t.text)}</b><br><span class="note">Отвечает: ${esc(t.owner)}</span>`],
          ['Результат', (t) => (t.effect ? `<b>${t.group === 'year' ? '+' : ''}${mln(t.effect)}${t.group === 'year' ? ' в год' : ''}</b><br><span class="note">${pct(t.share)} от суммы «${esc(t.loss)}»</span>` : `<span class="note">${esc(t.result)}</span>`), true],
        ], s.tasks))}</div>`;
      }).join('');
  } },

  profit: { title: 'Прибыль', data: ['profit'], icon: '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>', render(p) {
    const t = p.total;
    const lossy = p.categories.filter((c) => c.contribution < 0);
    const worst = lossy[lossy.length - 1];
    const share = (n) => pct(n / t.revenue);
    const rev = (n) => `<span class="note">${share(n)}</span>`;
    const customers = [['Клиент', (c) => esc(c.name)], ['Выручка', (c) => kzt(c.revenue), true], ['Прибыль до общих расходов', (c) => signed(c.contribution), true], ['От выручки', (c) => signed(c.contribution / c.revenue, pct), true]];
    return title('Прибыль', years(p), '',
      t.profit >= 0 ? `Из каждых 1 000 ₸ выручки остаётся ${B(`${num(t.profit / t.revenue * 1000)} ₸`)} чистой прибыли.${lossy.length ? ` ${lossy.map((c) => `«${esc(c.name)}»`).join(', ')} ${lossy.length > 1 ? 'продаются' : 'продаётся'} в убыток: ${B(`−${mln(sum(lossy, (c) => -c.contribution))}`)}.` : ''}` : `За год компания в убытке: ${B(mln(t.profit))}.`)
      + kpis('profit', [
        { id: 'net', name: 'Чистая прибыль', value: mln(t.profit), note: `${num(t.profit / t.revenue * 1000)} ₸ с каждой 1 000 ₸ выручки`, hero: true, bad: t.profit < 0, foot: spark(p.months) },
        { id: 'categories', name: 'Прибыль с товаров', value: mln(t.contribution), note: 'до общих расходов' },
        { id: 'expenses', name: 'Общие расходы', value: mln(t.expenses), note: `${pct(t.expenses / t.revenue)} от выручки` },
        { id: 'customers', name: 'Выручка', value: mln(t.revenue), note: `${plural(p.customers.length, 'клиент', 'клиента', 'клиентов')}` },
      ])
      + panel('net', `Из ${mln(t.revenue)} выручки остаётся ${mln(t.profit)}`, 'Путь от выручки к чистой прибыли, млн ₸. В правой колонке доля от выручки.', '', cascade([
        { label: 'Выручка', kind: 'total', value: t.revenue, share: share(t.revenue) },
        { label: 'Себестоимость товара', kind: 'minus', value: t.cost, share: share(t.cost) },
        { label: 'Доставка', kind: 'minus', value: t.delivery, share: share(t.delivery) },
        { label: 'Прибыль с товаров', note: 'до общих расходов', kind: 'total', value: t.contribution, share: share(t.contribution) },
        { label: 'Общие расходы', note: plural(p.expenses.length, 'статья', 'статьи', 'статей'), kind: 'minus', value: t.expenses, share: share(t.expenses) },
        { label: 'Чистая прибыль', kind: 'total', value: t.profit, strong: true, share: share(t.profit) },
      ]) + `<h3 class="sub">${monthsTitle(p)}: чистая прибыль по месяцам</h3>${profitChart(p)}`)
      + panel('categories', worst ? `${lossy.map((c) => `«${esc(c.name)}»`).join(', ')} ${lossy.length > 1 ? 'продаются' : 'продаётся'} в убыток` : 'Все категории приносят прибыль', 'Доставка разнесена по товарам, поэтому видно, какая категория на самом деле прибыльна. Прибыль до общих расходов, млн ₸.', csv('categories'),
        (worst ? `<div class="alert"><div><b>«${esc(worst.name)}»: ${mln(worst.contribution)}</b><p>${worst.revenue - worst.cost > 0 ? `Наценка есть, без доставки прибыль была бы ${mln(worst.revenue - worst.cost)}. Но доставка забирает ${pct(worst.delivery / worst.revenue)} выручки категории, по компании ${pct(t.delivery / t.revenue)}.` : `Товар продаётся дешевле закупки: выручка ${mln(worst.revenue)}, себестоимость ${mln(worst.cost)}.`}</p></div>
          ${cascade([{ label: 'Выручка', kind: 'total', value: worst.revenue }, { label: 'Себестоимость', kind: 'minus', value: worst.cost }, { label: 'Доставка', kind: 'minus', value: worst.delivery }, { label: 'Итог', kind: 'total', value: worst.contribution, strong: true }])}</div>` : '')
        + rank(p.categories.map((c) => ({ label: esc(c.name), value: c.contribution, text: signed(c.contribution, mln), note: `${pct(c.contribution / c.revenue)} от выручки`, bad: c.contribution < 0 })), true))
      + panel('expenses', `Больше всего уходит на статью «${esc(p.expenses[0].kind)}»: ${pct(p.expenses[0].amount / t.expenses)} расходов`, 'Общие расходы, которые не относятся к отдельному товару.', '',
        rank(p.expenses.map((e) => ({ label: esc(e.kind), value: e.amount, text: mln(e.amount), note: `${share(e.amount)} от выручки` }))) + `<p class="sum-line"><span>Всего</span><b>${mln(t.expenses)}</b><span class="note">${share(t.expenses)} от выручки</span></p>`)
      + panel('customers', 'Прибыль по клиентам', '', csv('customers'), table(customers, p.customers, ['Всего', kzt(t.revenue), kzt(t.contribution), pct(t.contribution / t.revenue)]));
  } },

  money: { title: 'Деньги', data: ['money'], icon: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>', render(m) {
    const f = m.forecast, r = m.receivables, g = f.gap;
    const later = sum(f.planned.filter((p) => p.date > f.days.at(-1).date), (p) => p.amount);
    const late = r.customers.filter((c) => c.overdue);
    const debts = [['Клиент', (c) => esc(c.customer)], ['Город', (c) => esc(c.city)], ['Всего должен', (c) => kzt(c.total), true], ['Просрочено', (c) => (c.overdue ? `<span class="bad">${kzt(c.overdue)}</span>` : '—'), true], ['Дней просрочки', (c) => c.maxDays || '—', true]];
    return title('Деньги', `Состояние на ${date(m.asOf)} и прогноз на 8 недель`, '',
      g ? `${B(date(g.date))} не хватит ${B(mln(-g.lowest))}${g.cause ? `: в этот день оплата «${esc(g.cause.note)}» на ${mln(g.cause.amount)}` : ''}. Сейчас на счетах ${mln(m.cash)}.`
        : `Денег хватает на все 8 недель. Самый низкий остаток ${B(mln(f.low.balance))}, ${date(f.low.date)}.${later ? ` Ещё ${mln(later)} крупной оплаты придётся на время после этого периода.` : ''}`)
      + kpis('money', [
        g ? { id: 'cash', name: 'Не хватит денег', value: mln(-g.lowest), note: `${date(g.date)}, через ${plural(g.inDays, 'день', 'дня', 'дней')}.${g.cause ? ` Причина: оплата «${esc(g.cause.note)}», ${mln(g.cause.amount)}` : ''}`, bad: true, hero: true, tone: 'bad' }
          : { id: 'cash', name: 'Самый низкий остаток', value: mln(f.low.balance), note: `${date(f.low.date)}. Разрыва в прогнозе нет`, hero: true },
        { name: 'На счетах', value: mln(m.cash), note: 'сейчас' },
        { id: 'plan', name: 'Крупные оплаты', value: mln(f.planned.reduce((s, p) => s + p.amount, 0)), note: f.planned.length > 1 ? `разбиты на ${plural(f.planned.length, 'часть', 'части', 'частей')}` : date(f.planned[0].date) },
        { id: 'debts', name: 'Нам должны', value: mln(r.total), note: `${plural(r.customers.length, 'клиент', 'клиента', 'клиентов')}` },
        { id: 'overdue', name: 'Просрочено', value: mln(r.overdue), note: `${plural(late.length, 'клиент', 'клиента', 'клиентов')}`, bad: r.overdue > 0 },
      ], 'money')
      + panel('cash', cashTitle(f), g ? gapText(f) : 'Выставленные счета и известные платежи, плюс продажи и расходы в обычном темпе.', csv('forecast'), cashChart(m)
        + `<h3 class="sub">Деньги по неделям</h3>` + table([['Неделя', (w) => `${shortDate(w.from)} – ${shortDate(w.to)}`], ['Поступит', (w) => kzt(w.income), true], ['Уйдёт', (w) => kzt(w.outcome), true], ['Остаток в конце недели', (w) => signed(w.balance), true]], f.weeks))
      + panel('plan', 'Платёжный календарь: что если', 'Меняйте условия и смотрите, исчезнет ли разрыв. Данные изменятся только после кнопки «Утвердить».', '', planner(m))
      + panel('debts', 'Кто нам должен', 'Долги с просрочкой больше 60 дней в прогнозе не учитываем.', csv('debts'), table(debts, r.customers, ['Всего', '', kzt(r.total), kzt(r.overdue), '']))
      + panel('overdue', late.length ? 'Кто просрочил оплату' : 'Просроченных оплат нет', 'Начните с тех, у кого просрочка больше.', '', late.length ? table(debts, late, ['Всего', '', kzt(late.reduce((s, c) => s + c.total, 0)), kzt(r.overdue), '']) : empty('Все клиенты платят в срок.'));
  } },

  sales: { title: 'Продажи', nav: 'Воронка продаж', data: ['sales'], icon: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/>', render(s) {
    const f = s.funnel;
    crm = s;
    return title('Продажи', 'Путь заявки до оплаты за отчётный год.', '<button class="primary" type="button" data-new>Новая заявка</button>',
      `За год ${B(plural(f.missed, 'заявка осталась', 'заявки остались', 'заявок осталось'))} без ответа, это ${B(pct(f.missed / f.total))} всех обращений. ${s.missedNow ? `Свежих, которых ещё можно вернуть: ${B(s.missedNow)}.` : 'Свежих заявок без ответа сейчас нет.'}`)
      + kpis('sales', [
        { id: 'funnel', name: 'Конверсия', value: pct(f.conversion), note: `${plural(f.won, 'продажа', 'продажи', 'продаж')} из ${plural(f.answered, 'заявки', 'заявок', 'заявок')} с ответом`, foot: funnelSteps(f), cls: 'k-funnel' },
        { id: 'missed', name: 'Без ответа за год', value: num(f.missed), note: s.missedNow ? `и ещё ${s.missedNow} в этом месяце` : 'в этом месяце нет', bad: f.missed > 0, def: true, tone: f.missed > 0 ? 'bad' : '', cls: 'k-missed' },
        ...(has('crm') ? [{ href: 'crm', name: 'Сделки в работе', value: mln(s.openAmount), note: `${plural(s.openCount, 'сделка', 'сделки', 'сделок')}, открыть в CRM` }] : []),
        { id: 'managers', name: 'Время ответа', value: hours(s.response), note: 'половина клиентов ждёт дольше' },
      ], 'funnel')
      + panel('missed', 'Кому не ответили', 'Сначала новые: их ещё можно вернуть.', csv('missed'), s.missed.length ? table([['Компания', (l) => `<a class="action" href="#crm/${l.id}"><b>${esc(l.company)}</b></a><br><span class="note">${esc(l.contact)}, ${esc(l.phone)}</span>`], ['Источник', (l) => esc(l.channel)], ['Менеджер', (l) => esc(l.manager)], ['Сумма', (l) => kzt(l.amount), true], ['Ждёт', (l) => `<span class="${l.days <= 30 ? '' : 'note'}">${plural(l.days, 'день', 'дня', 'дней')}</span>`, true], ['', (l) => `<button class="action" type="button" data-take="${l.id}">Взять в работу</button>`, true]], s.missed.slice(0, 15)) + (s.missed.length > 15 ? `<p class="note">Показаны 15 самых свежих из ${s.missed.length}. Все заявки есть в файле для Excel.</p>` : '') : empty('Заявок без ответа нет.'))
      + panel('funnel', `Покупает ${pct(f.won / f.total)} всех заявок`, 'Путь заявки за отчётный год.', '', rank([
        { label: 'Получили', value: f.total, text: num(f.total), note: '100%' },
        { label: 'Ответили', value: f.answered, text: num(f.answered), note: `${pct(f.answered / f.total)} от всех` },
        { label: 'Купили', value: f.won, text: num(f.won), note: `${pct(f.won / f.total)} от всех` },
        { label: 'Без ответа', value: f.missed, text: num(f.missed), note: `${pct(f.missed / f.total)} от всех`, bad: f.missed > 0 },
      ]))
      + panel('managers', 'Работа менеджеров', 'Время ответа: половина заявок получила ответ быстрее, половина медленнее.', '', table([['Менеджер', (m) => esc(m.name)], ['Заявки', (m) => num(m.leads), true], ['Без ответа', (m) => num(m.missed), true], ['Конверсия', (m) => pct(m.conversion), true], ['Время ответа', (m) => hours(m.response), true], ['Выручка', (m) => kzt(m.revenue), true]], s.managers));
  } },

  crm: { title: 'Сделки', data: (id) => (/^\d+$/.test(id) ? ['sales', `leads/${id}`] : ['sales']), icon: '<path d="M6 5v11"/><path d="M12 5v6"/><path d="M18 5v14"/>', render(s, l) {
    crm = s;
    if (l) return dealPage(l);
    const list = location.hash === '#crm/list';
    const waiting = s.board.filter((x) => x.stage === 'new' && x.response_hours === null).length;
    const pickFrom = (name, all, items) => `<select data-filter="${name}" aria-label="${all}"><option value="">${all}</option>${items.map(([v, text]) => `<option value="${esc(v)}" ${String(v) === filter[name] ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select>`;
    return title('Сделки', `${B(mln(s.openAmount))} в работе, ${plural(s.openCount, 'открытая сделка', 'открытые сделки', 'открытых сделок')}.${waiting ? ` <a class="bad" href="#sales/missed">Без ответа: ${waiting}</a>` : ''}`, '<button class="primary" type="button" data-new>Новая сделка</button>')
      + `<div class="bar-top"><input type="search" data-filter="q" placeholder="Компания, контакт или телефон" aria-label="Поиск сделки" value="${esc(filter.q)}">
        ${pickFrom('manager', 'Все менеджеры', s.managers.map((m) => [m.id, m.name]))}${pickFrom('channel', 'Все источники', s.channels.map((c) => [c, c]))}
        <nav class="views" aria-label="Вид"><a href="#crm" ${list ? '' : 'aria-current="true"'}>Доска</a><a href="#crm/list" ${list ? 'aria-current="true"' : ''}>Список</a></nav></div>
      <div id="deals">${deals(list)}</div>`;
  } },

  tasks: { title: 'Задачи', data: ['tasks'], icon: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>', render(t) {
    tasksNow = t;
    const open = t.list.filter((a) => !a.done), late = open.filter((a) => dueDay(a) < t.asOf), now = open.filter((a) => dueDay(a) === t.asOf);
    return title('Задачи', 'Звонки, встречи и задачи по всем сделкам.', '',
      `${late.length ? `<span class="bad">${B(plural(late.length, 'действие просрочено', 'действия просрочены', 'действий просрочено'))}</span>` : 'Просроченных действий нет'}, на сегодня запланировано ${B(now.length)}.`)
      + `<div class="bar-top"><nav class="views" id="who" aria-label="Чьи задачи"><button type="button" data-who="" aria-current="true">Все</button>${t.managers.map((m) => `<button type="button" data-who="${m.id}">${esc(m.name)}</button>`).join('')}</nav></div><div id="tasks">${taskGroups('')}</div>`;
  } },

  clients: { title: 'Клиенты', data: ['clients'], icon: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01"/><path d="M16 6h.01"/><path d="M12 6h.01"/><path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M16 10h.01"/><path d="M8 10h.01"/>', render(list) {
    clientsNow = list;
    const buyers = list.filter((c) => c.orders), owe = buyers.filter((c) => c.overdue);
    return title('Клиенты', 'Компании, контакты, покупки и долги в одном месте.', '',
      `${B(plural(buyers.length, 'компания покупает', 'компании покупают', 'компаний покупают'))}, ещё ${num(list.length - buyers.length)} обращались, но не купили.${owe.length ? ` Просрочили оплату: ${B(owe.length)}.` : ''}`)
      + `<div class="bar-top"><input type="search" id="client-q" placeholder="Компания, контакт, телефон или город" aria-label="Поиск клиента"></div><div id="clients">${clientRows('')}</div>`;
  } },

  stock: { title: 'Склад', nav: 'Остатки и закупка', data: ['stock'], icon: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>', render(s) {
    const left = (p) => (p.daysLeft === null ? 'не продаётся' : plural(p.daysLeft, 'день', 'дня', 'дней'));
    const order = s.order.length ? `, а ${B(plural(s.order.length, 'ходовой товар закончится', 'ходовых товара закончатся', 'ходовых товаров закончатся'))} раньше поставки` : s.orderedAmount ? `. Нужный товар на ${B(mln(s.orderedAmount))} уже заказан` : '';
    return title('Склад', `Состояние на ${date(config.asOf)}`, '',
      (s.dead.length ? `${B(pct(s.deadValue / s.value))} склада, ${B(mln(s.deadValue))}, лежит без продаж${order}.` : `Зависшего товара нет${order}.`))
      + shelf(s)
      + kpis('stock', [
        { id: 'order', name: 'Пора заказать', value: mln(s.orderAmount), note: s.order.length ? `${plural(s.order.length, 'товар закончится', 'товара закончатся', 'товаров закончатся')} до поставки` : `в пути товар на ${mln(s.orderedAmount)}`, bad: s.order.length > 0 },
        { id: 'dead', name: 'Зависло', value: mln(s.deadValue), note: `${pct(s.deadValue / s.value)} склада, нет продаж ${s.deadDays} дней`, bad: s.dead.length > 0 },
        { id: 'items', name: 'Товар на складе', value: mln(s.value), note: plural(s.items.length, 'позиция', 'позиции', 'позиций') },
      ])
      + panel('order', s.order.length ? `${plural(s.order.length, 'товар закончится', 'товара закончатся', 'товаров закончатся')} раньше, чем придёт поставка` : 'Заказывать пока нечего', s.order.length ? `Поставка идёт ${s.leadDays} дней, а этих товаров хватит на меньший срок. Объём заказа рассчитан на ${s.coverDays} дней продаж.` : '', s.order.length ? csv('order') : '', s.order.length ? table([['Товар', (p) => esc(p.name)], ['Остаток', (p) => `${num(p.qty)} шт.`, true], ['Хватит на', (p) => `<span class="bad">${left(p)}</span>${bar(p.daysLeft / s.leadDays, true)}`, true], ['Заказать', (p) => `${num(p.order)} шт.`, true], ['Сумма', (p) => kzt(p.orderAmount), true]], s.order, ['Всего', '', '', '', kzt(s.orderAmount)]) : empty(s.orderedAmount ? `Нужный товар на ${mln(s.orderedAmount)} уже заказан и в пути. Остальные позиции продаются медленнее, чем идёт поставка.` : 'Все ходовые товары в запасе дольше, чем идёт поставка.'))
      + panel('dead', s.dead.length ? `${mln(s.deadValue)} лежит мёртвым грузом` : 'Зависшего товара нет', 'Распродать со скидкой или в наборах и больше не закупать.', '', s.dead.length ? table([['Товар', (p) => esc(p.name)], ['Остаток', (p) => `${num(p.qty)} шт.`, true], ['Закупочная цена', (p) => kzt(p.cost), true], ['Нет продаж', (p) => plural(p.idleDays, 'день', 'дня', 'дней'), true], ['Заморожено', (p) => kzt(p.value), true]], s.dead, ['Всего', '', '', '', kzt(s.deadValue)]) : empty(`Все товары продавались за последние ${s.deadDays} дней.`))
      + panel('items', 'Все остатки', '', csv('stock'), table([['Товар', (p) => esc(p.name)], ['Категория', (p) => esc(p.category)], ['Остаток', (p) => `${num(p.qty)} шт.`, true], ['В пути', (p) => (p.ordered ? `${num(p.ordered)} шт.` : ''), true], ['Хватит на', left, true], ['Сумма', (p) => kzt(p.value), true]], s.items, ['Всего', '', '', '', '', kzt(s.value)]));
  } },

  marketing: { title: 'Маркетинг', data: ['marketing'], icon: '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>', render(m) {
    const one = m.losing.length === 1 ? m.losing[0] : null;
    return title('Маркетинг', years(m), '',
      one ? `Реклама «${esc(one.name)}» теряет ${B(mln(m.losingAmount))}: потратили ${mln(one.spend)}, купили ${one.won} из ${plural(one.leads, 'заявки', 'заявок', 'заявок')}. Остальные платные каналы окупаются.`
        : m.losing.length ? `Теряют деньги ${B(m.losing.map((c) => `«${esc(c.name)}»`).join(', '))}: ${B(mln(m.losingAmount))} за год. Остальные платные каналы окупаются.`
          : `Все платные каналы окупаются: каждый 1 ₸ рекламы приносит ${B(`${(m.contribution / m.spend).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ₸`)} прибыли с первых продаж.`)
      + kpis('marketing', [
        { id: 'result', name: 'Реклама принесла', value: mln(m.result), note: 'прибыль за вычетом расходов' },
        { id: 'losing', name: 'Потеряно на рекламе', value: mln(m.losingAmount), note: m.losing.map((c) => esc(c.name)).join(', ') || 'убыточных каналов нет', bad: m.losing.length > 0 },
        { id: 'spend', name: 'Расход на рекламу', value: mln(m.spend), note: plural(m.paid.length, 'платный канал', 'платных канала', 'платных каналов') },
        { id: 'client', name: 'Цена клиента', value: `${num(m.perClient / 1000)} тыс. ₸`, note: 'в среднем по платным каналам' },
      ])
      + panel('result', 'Какая реклама приносит деньги', 'Прибыль с продаж за вычетом расходов, млн ₸. Считаем только первую продажу: повторные покупки сделают результат лучше.', csv('channels'),
        rank(m.channels.map((c) => ({ label: esc(c.name), value: c.result, text: signed(c.result, mln), note: c.spend ? `расход ${mln(c.spend)}` : 'без расхода', bad: c.result < 0 })), true))
      + panel('losing', m.losing.length ? 'Какая реклама сливает деньги' : 'Убыточных каналов нет', m.losing.length ? 'Остановить и перенести бюджет туда, где реклама окупается.' : '', '', m.losing.length ? table([['Канал', (c) => esc(c.name)], ['Заявки', (c) => num(c.leads), true], ['Купили', (c) => num(c.won), true], ['Расход', (c) => kzt(c.spend), true], ['Прибыль с продаж', (c) => kzt(c.contribution), true], ['Результат', (c) => signed(c.result), true]], m.losing) : empty('Каждый платный канал приносит больше, чем стоит.'))
      + panel('spend', 'Куда уходит рекламный бюджет', '', '', rank([...m.paid].sort((a, b) => b.spend - a.spend).map((c) => ({ label: esc(c.name), value: c.spend, text: mln(c.spend), note: `${pct(c.spend / m.spend)}, заявка ${kzt(c.perLead)}`, bad: c.result < 0 }))))
      + panel('client', 'Сколько стоит один клиент', '', '', table([['Канал', (c) => esc(c.name)], ['Заявки', (c) => num(c.leads), true], ['Купили', (c) => num(c.won), true], ['Конверсия', (c) => pct(c.won / c.leads), true], ['Цена клиента', (c) => (c.perClient === null ? 'нет продаж' : kzt(c.perClient)), true]], [...m.paid].sort((a, b) => (a.perClient ?? Infinity) - (b.perClient ?? Infinity))));
  } },

  service: { title: 'Сервис', data: ['service'], icon: '<path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/>', render(s) {
    const r = s.reasons[0];
    const low = s.scores.filter((x) => x.score <= 2).reduce((n, x) => n + x.n, 0);
    const shown = s.errors.slice(0, 10);
    return title('Сервис', years(s), '',
      r ? `«${esc(r.reason)}»: ${B(pct(r.cost / s.cost))} затрат на претензии, ${plural(r.n, 'случай', 'случая', 'случаев')} и ${B(mln(r.cost))} за год.` : 'Возвратов и претензий за год не было.')
      + kpis('service', [
        { id: 'reasons', name: 'Возвраты и претензии', value: mln(s.cost), note: plural(s.tickets, 'обращение', 'обращения', 'обращений') },
        { id: 'errors', name: 'Ошибки отгрузки', value: mln(s.errorsCost), note: plural(s.errors.length, 'заказ', 'заказа', 'заказов'), bad: s.errors.length > 0 },
        { id: 'rating', name: 'Оценка клиентов', value: `${s.rating.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} из 5`, note: plural(s.ratings, 'оценка', 'оценки', 'оценок'), foot: stars(s.rating) },
        { id: 'calls', name: 'Качество звонков', value: pct(s.callsShare), note: `${plural(s.callsChecked, 'звонок', 'звонка', 'звонков')} за 60 дней` },
      ])
      + panel('reasons', 'На что жалуются клиенты', 'Затраты: повторная доставка и компенсации, млн ₸.', '', s.reasons.length ? rank(s.reasons.map((x, i) => ({ label: esc(x.reason), value: x.cost, text: mln(x.cost), note: `${pct(x.cost / s.cost)}, ${plural(x.n, 'обращение', 'обращения', 'обращений')}`, bad: i === 0 }))) : empty('Обращений за год нет.'))
      + panel('errors', 'Заказы, отгруженные с ошибкой', 'Чек-лист сборки и сверка вторым сотрудником убирают большую часть таких случаев.', s.errors.length ? csv('errors') : '', s.errors.length ? table([['Дата', (e) => date(e.date)], ['Клиент', (e) => esc(e.customer)], ['Город', (e) => esc(e.city)], ['Затраты', (e) => kzt(e.cost), true]], shown, ['Всего за год', '', '', kzt(s.errorsCost)]) + (s.errors.length > shown.length ? `<p class="note">Показаны последние ${shown.length} из ${s.errors.length}. Все ошибки есть в файле для Excel.</p>` : '') : empty('Ошибок отгрузки за год не было.'))
      + panel('rating', low ? `Недовольны ${pct(low / s.ratings)} клиентов: ${plural(low, 'оценка', 'оценки', 'оценок')} 1–2` : 'Низких оценок нет', 'Спрашиваем через неделю после отгрузки.', '', rank(s.scores.map((x) => ({ label: `${x.score} из 5`, value: x.n, text: num(x.n), note: pct(x.n / s.ratings), bad: x.score <= 2 }))))
      + panel('calls', 'Чек-лист звонка', 'Доля звонков, в которых пункт выполнен. Красным выделено меньше 60%.', '', table([['Что проверяем', (c) => esc(c.name)], ...s.managers.map((m, i) => [esc(m.name), (c) => `<span class="${c.by[i] < 0.6 ? 'bad' : ''}">${pct(Math.round(c.by[i] * 100) / 100)}</span>`, true]), ['Среднее', (c) => `<b class="${c.share < 0.6 ? 'bad' : ''}">${pct(Math.round(c.share * 100) / 100)}</b>`, true]], s.calls));
  } },

  team: { title: 'Команда', data: ['team'], icon: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>', render(t) {
    const unit = (v, u) => (u === '%' ? pct(v) : `${v.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ${u}`);
    const done = t.kpi.filter((k) => k.done).length;
    const worst = [...t.kpi].sort((a, b) => b.lag - a.lag)[0];
    const goal = (k) => { const top = Math.max(k.fact, k.plan) * 1.15; return `<span class="rail"><i class="${k.done ? '' : 'miss'}" style="width:${k.fact / top * 100}%"></i><s style="left:${k.plan / top * 100}%" title="План"></s></span>`; };
    return title('Команда', 'За каждый показатель отвечает один человек.', '',
      `Выполнено ${B(`${done} из ${t.kpi.length}`)} KPI.${worst && worst.lag ? ` Дальше всего от плана: «${esc(worst.name)}», ${unit(worst.fact, worst.unit)} при плане ${worst.better === 'more' ? 'от' : 'до'} ${unit(worst.plan, worst.unit)}.` : ''}`)
      + kpis('team', [
        { id: 'kpi', name: 'Выполнено KPI', value: `${done} из ${t.kpi.length}`, note: 'план и факт по каждой роли', bad: done < t.kpi.length / 2, foot: segments(done, t.kpi.length) },
        { id: 'roles', name: 'Роли', value: num(t.roles.length), note: 'кто за что отвечает' },
        { id: 'rules', name: 'Регламенты', value: num(t.rules.length), note: 'примеры пошаговых инструкций' },
      ])
      + panel('kpi', 'План и факт', 'Плановые значения примерные: их согласуют на старте работы. Чёрточка на полосе: план.', '', table([['Показатель', (k) => (has(k.screen) ? `<a class="action wrap" href="#${k.screen}">${esc(k.name)}</a>` : esc(k.name))], ['Отвечает', (k) => `<span class="note">${esc(k.owner)}</span>`], ['', goal], ['Факт', (k) => `<b class="${k.done ? '' : 'bad'}">${unit(k.fact, k.unit)}</b>`, true], ['План', (k) => `<span class="note">${k.better === 'more' ? 'от' : 'до'} ${unit(k.plan, k.unit)}</span>`, true], ['Итог', (k) => (k.done ? 'Выполнен' : '<span class="bad">Не выполнен</span>')]], t.kpi))
      + panel('roles', 'Кто за что отвечает', '', '', table([['Роль', (r) => `<b>${esc(r.role)}</b>`], ['Что делает', (r) => esc(r.does)], ['Показатель', (r) => esc(r.result)]], t.roles))
      + panel('rules', 'Регламенты', 'Нажмите на название, чтобы увидеть шаги.', '', t.rules.map((r) => `<details class="loss rule"><summary><span><b>${esc(r.title)}</b><span class="why">Отвечает: ${esc(r.owner.toLowerCase())}</span></span></summary><ol>${r.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol></details>`).join(''));
  } },


  office: { title: 'Виртуальный офис', data: ['automation'], icon: '<path d="M12 10h.01"/><path d="M12 14h.01"/><path d="M12 6h.01"/><path d="M16 10h.01"/><path d="M16 14h.01"/><path d="M16 6h.01"/><path d="M8 10h.01"/><path d="M8 14h.01"/><path d="M8 6h.01"/><path d="M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/><rect x="4" y="2" width="16" height="20" rx="2"/>', render(a) {
    return `<div class="vo" data-light="${localStorage.officeLight || 'day'}">
      <header class="vo-head"><div><h1>Виртуальный офис</h1><p>Чем сейчас заняты ИИ-сотрудники</p></div><span class="live"><i></i><span id="vo-live"></span></span><time id="vo-clock"></time></header>
      <div class="vo-top"><dl class="vo-stats" id="vo-stats"></dl>
        <div class="seg" role="group" aria-label="Освещение офиса">${[['auto', 'Авто'], ['day', 'День'], ['night', 'Ночь']].map(([v, name]) => `<button type="button" data-light-set="${v}">${name}</button>`).join('')}</div></div>
      <div class="vo-grid"><div>
          <div class="room" id="room"><svg viewBox="0 0 ${Office.W} ${Office.H}" role="img" aria-label="Комната с ИИ-сотрудниками" id="scene"></svg>
            <div class="tools">${[['in', 'Приблизить', '<path d="M5 12h14M12 5v14"/>'], ['out', 'Отдалить', '<path d="M5 12h14"/>'], ['fit', 'Показать целиком', '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>'], ['full', 'На весь экран', '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>']].map(([v, name, d]) => `<button type="button" data-zoom="${v}" title="${name}" aria-label="${name}"><svg viewBox="0 0 24 24">${d}</svg></button>`).join('')}</div></div>
          <div class="depts" id="depts"></div></div>
        <div class="crew"><div id="crew"></div><h2>Журнал</h2><div id="messages" aria-live="polite">${messages(a)}</div></div></div></div>`;
  } },

  automation: { title: 'Автоматизация', data: ['automation'], icon: '<path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>', render(a) {
    return title('Автоматизация', a.online ? 'Сценарии работают сами по расписанию. Любой можно запустить сейчас.' : 'Здесь показано, что умеют сценарии. Сами они работают в полной версии.', '',
      a.online ? `${B(plural(a.scenarios.length, 'сценарий работает', 'сценария работают', 'сценариев работают'))} сами, без участия людей: ${a.scenarios.map((s) => esc(s.agent.toLowerCase())).join(', ')}.` : `На сайте сценарии не запускаются: для них нужен сервер.`)
      + kpis('automation', [
        { name: 'Сценарии', value: num(a.scenarios.length), note: 'работают без участия людей' },
        { name: 'Сообщения', value: num(a.total), note: 'пришли от сценариев' },
      ])
      + `<div class="auto"><div><h2>Что работает само</h2>${a.scenarios.map((s) => `<div class="scenario"><div><b>${esc(s.title)}</b><span class="note">${esc(s.does)}</span><span class="note">${esc(s.when)}</span></div><button class="ghost" type="button" data-run="${s.id}">Запустить</button></div>`).join('')}
        <p class="note">Оценка заявок работает по правилам. У клиента сюда подключается ИИ-модель, а сообщения уходят в Telegram или WhatsApp.</p></div>
        <div><h2>Сообщения</h2><div id="messages" aria-live="polite">${messages(a)}</div></div></div>`;
  } },

  offer: { title: 'Предложение', data: ['offer', 'audit'], icon: '<path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/><path d="M14 2v5a1 1 0 0 0 1 1h5"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>', render(o, a) {
    return title('Предложение', 'Можно начать с аудита, а остальное добавить по его итогам.', pdf,
      `В примере аудита: потери ${B(mln(a.yearTotal))} за год и ${B(mln(a.frozenTotal))} замороженных денег. У вас цифры будут свои, начнём с аудита.`)
      + `<div class="kpis packs" style="--n:${o.packages.length};--cols:repeat(${o.packages.length},minmax(0,1fr))">${o.packages.map((p, i) => `<div class="kpi pack${i === 0 ? ' first' : ''}"><span class="pack-head"><span class="name">${esc(p.name)}</span>${i === 0 ? '<span class="badge">С этого начинаем</span>' : ''}</span><b>${esc(p.price || 'По запросу')}</b><span class="note">${esc(p.goal)}</span><ul>${p.includes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`
      + panel('next', 'Как начнём', '', '', `<ol class="next">${o.next.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`)
      + (o.cases.length ? panel('cases', 'Кейсы', '', '', o.cases.map((c) => `<div class="scenario"><div><b>${esc(c.title)}</b><span class="note">${esc(c.result)}</span></div></div>`).join('')) : '');
  } },
};

// CRM: карточка заявки и перенос между этапами
let crm;
async function send(method, url, body) {
  const r = await fetch(url, { method, headers: { 'x-demo': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error);
  return data;
}
async function refresh() {
  const y = scrollY, x = $('.board-wrap')?.scrollLeft;
  current = null;
  await show();
  scrollTo(0, y);
  if (x && $('.board-wrap')) $('.board-wrap').scrollLeft = x;
}
async function moveLead(id, stage) {
  const reason = stage === 'lost' ? await askReason() : undefined;
  if (reason === null) return;
  try {
    await send('PATCH', `/api/leads/${id}`, { stage, reason });
    await refresh();
  } catch (e) {
    alert(`Не удалось перенести заявку: ${e.message}`);
  }
}
async function openLead(id) {
  let l = { company: '', contact: '', phone: '', city: '', interest: '', channel: crm.channels[0], amount: 0, manager_id: crm.managers[0].id, notes: [] };
  try {
    if (id) l = await get(`leads/${id}`);
  } catch (e) {
    alert(`Не удалось открыть заявку: ${e.message}`);
    return;
  }
  const field = (name, label, extra = '') => `<label>${label}<input name="${name}" value="${esc(l[name])}" maxlength="200" ${extra}></label>`;
  const select = (name, label, list) => `<label>${label}<select name="${name}">${list.map(([v, text]) => `<option value="${esc(v)}" ${String(v) === String(l[name]) ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`;
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<form method="dialog"><h2>${id ? esc(l.company) : 'Новая сделка'}</h2>
    <div class="fields">${field('company', 'Компания', 'required')}${field('contact', 'Контакт')}${field('phone', 'Телефон', 'type="tel"')}${field('city', 'Город')}
      ${field('amount', 'Сумма, ₸', 'type="number" min="0" step="1" required')}${select('interest', 'Что интересует', ['', ...crm.interests].map((v) => [v, v || 'Не указано']))}
      ${select('channel', 'Источник', crm.channels.map((v) => [v, v]))}${select('manager_id', 'Менеджер', crm.managers.map((m) => [m.id, m.name]))}
      </div>
    <p class="bad" data-error role="alert"></p>
    <div class="buttons"><button type="button" class="ghost" data-close>Закрыть</button><button class="primary">Сохранить</button></div></form>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await send(id ? 'PATCH' : 'POST', id ? `/api/leads/${id}` : '/api/leads', Object.fromEntries(new FormData(e.target)));
      dialog.close();
      await refresh();
    } catch (err) {
      dialog.querySelector('[data-error]').textContent = err.message;
    }
  });
  dialog.showModal();
}
let dragged;
document.addEventListener('dragstart', (e) => { dragged = e.target.closest?.('[data-lead]'); });
document.addEventListener('dragend', () => { dragged = null; document.querySelectorAll('.col.over').forEach((c) => c.classList.remove('over')); });
document.addEventListener('dragover', (e) => {
  const col = dragged && e.target.closest('[data-stage]');
  document.querySelectorAll('.col.over').forEach((c) => c !== col && c.classList.remove('over'));
  if (col) { e.preventDefault(); col.classList.add('over'); }
});
document.addEventListener('drop', (e) => {
  const col = dragged && e.target.closest('[data-stage]');
  if (!col) return;
  e.preventDefault();
  if (!col.contains(dragged)) moveLead(dragged.dataset.lead, col.dataset.stage);
});


// Автоматизация: сообщения обновляются сами, пока открыт экран
const messages = (a) => a.messages.length ? a.messages.map((m) => `<div class="message"><span class="note">${esc(m.agent)}, ${esc(m.time)}</span>${esc(m.text)}</div>`).join('') : '<p class="note">Здесь появятся сообщения от сотрудников.</p>';
let lastMessage;
let drawn; // что сейчас нарисовано, чтобы не перерисовывать без изменений
let dept = '';
let view = [0, 0, Office.W, Office.H];
const PILL = { running: 'Работает', waiting: 'Ждёт решения', idle: 'Отдыхает', error: 'Ошибка' };
function showOffice(a) {
  const hour = new Date().getHours();
  const light = localStorage.officeLight || 'day';
  const root = $('.vo');
  root.classList.toggle('night', light === 'night' || (light === 'auto' && (hour < 7 || hour >= 20)));
  document.querySelectorAll('[data-light-set]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.lightSet === light));
  $('#vo-clock').textContent = new Date().toLocaleTimeString('ru-RU');
  $('#vo-live').textContent = a.online ? 'В эфире' : 'Сценарии не запущены';
  $('.live').classList.toggle('off', !a.online);
  const key = JSON.stringify([a.online, a.total, dept, a.decisions, a.scenarios.map((s) => [s.status, s.task])]);
  if (key === drawn) return;
  drawn = key;
  const count = (st, list = a.scenarios) => list.filter((s) => s.status === st).length;
  $('#vo-stats').innerHTML = [['В офисе', a.scenarios.length], ['Работают', count('running')], ['Ждут решения', count('waiting')], ['Отдыхают', count('idle')], ['Сообщений', a.total]].map(([name, v]) => `<div><dt>${name}</dt><dd>${v}</dd></div>`).join('');
  Office.update($('#scene'), a.scenarios, dept);
  $('#depts').innerHTML = [...new Set(a.scenarios.map((s) => s.department))].map((d) => {
    const list = a.scenarios.filter((s) => s.department === d);
    const busy = list.length - count('idle', list);
    return `<button type="button" data-dept="${esc(d)}" aria-pressed="${d === dept}"><b>${esc(d)}</b><span>${plural(list.length, 'сотрудник', 'сотрудника', 'сотрудников')}</span><small>${busy ? `заняты: ${busy}` : 'все отдыхают'}</small></button>`;
  }).join('');
  crewNow = a;
  $('#crew').innerHTML = a.scenarios.map((s, i) => {
    const d = a.decisions.find((x) => x.kind === s.id);
    return `<div class="mate ${s.status} ${dept && s.department !== dept ? 'dim' : ''}"><button type="button" class="who" data-chat="${s.id}" title="Спросить: ${esc(s.agent)}"><span class="face">${Office.avatar(i)}</span><span><b>${esc(s.agent)}</b><small>${esc(s.status === 'running' && s.task ? s.task : s.title)}</small></span></button>
    ${s.status === 'idle' ? `<button type="button" data-run="${s.id}" title="${esc(s.does)}" ${a.online ? '' : 'disabled'}>Дать задачу</button>` : `<span class="pill">${PILL[s.status]}</span>`}
    ${d ? decisionCard(d) : ''}</div>`;
  }).join('');
}
// Решения владельца и чат с сотрудником
let crewNow;
const decisionCard = (d) => `<div class="decision"><b>${esc(d.title)}</b><p>${esc(d.text)}</p><div><button type="button" class="yes" data-decide="${d.id}" data-ok="1">Одобрить</button><button type="button" class="no" data-decide="${d.id}">Отклонить</button></div></div>`;
async function decide(button) {
  const buttons = button.parentElement.querySelectorAll('button');
  buttons.forEach((b) => { b.disabled = true; });
  try {
    const r = await send('POST', `/api/decisions/${button.dataset.decide}`, { approve: !!button.dataset.ok });
    const log = button.closest('dialog')?.querySelector('.chat');
    if (log) { button.closest('.decision').remove(); say(log, r.result); }
  } catch (e) {
    alert(e.message);
  }
  await pollAutomation();
}
function say(log, text, mine, screen) {
  const el = document.createElement('div');
  el.className = mine ? 'bubble mine' : 'bubble';
  el.textContent = text;
  if (screen && config.modules.includes(screen.split('/')[0])) el.insertAdjacentHTML('beforeend', `<a class="action" href="#${screen}">Посмотреть данные</a>`);
  log.append(el);
  log.scrollTop = log.scrollHeight;
  return el;
}
function openChat(id) {
  const n = crewNow.scenarios.findIndex((s) => s.id === id), s = crewNow.scenarios[n];
  const d = crewNow.decisions.find((x) => x.kind === id);
  const dialog = document.createElement('dialog');
  dialog.className = 'talk';
  dialog.innerHTML = `<header><span class="face">${Office.avatar(n)}</span><div><h2>${esc(s.agent)}</h2><p>${esc(s.does)}</p></div><button type="button" class="ghost" data-close>Закрыть</button></header>
    <div class="chat" aria-live="polite"></div>${d ? decisionCard(d) : ''}
    <div class="asks">${s.questions.map((q, i) => `<button type="button" data-ask="${i}">${esc(q)}</button>`).join('')}</div>
    <p class="note">В демо вопросы готовые, а ответы считаются из данных. У клиента здесь ИИ-модель: спрашивать можно своими словами.</p>`;
  $('.vo').append(dialog);
  const log = dialog.querySelector('.chat');
  say(log, d ? 'Мне нужно ваше решение. Можете сначала спросить подробности.' : 'Здравствуйте! Что вам рассказать?');
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', async (e) => {
    if (e.target === dialog || e.target.closest('[data-close]') || e.target.closest('.bubble a')) return dialog.close();
    const ask = e.target.closest('[data-ask]');
    if (!ask) return;
    say(log, ask.textContent, true);
    const wait = say(log, '…');
    try {
      const [a] = await Promise.all([send('POST', '/api/ask', { id, question: +ask.dataset.ask }), new Promise((r) => setTimeout(r, 600))]);
      wait.remove();
      say(log, a.text, false, a.screen);
    } catch (err) {
      wait.textContent = `Не удалось ответить: ${err.message}`;
    }
  });
  dialog.showModal();
}
function zoom(kind) {
  if (kind === 'full') return document.fullscreenElement ? document.exitFullscreen() : $('#room').requestFullscreen();
  const k = { in: 0.8, out: 1.25 }[kind];
  const w = k ? Math.min(Office.W, Math.max(Office.W / 3, view[2] * k)) : Office.W, h = w * Office.H / Office.W;
  const clamp = (v, max) => Math.max(0, Math.min(max, v));
  view = [clamp(view[0] + (view[2] - w) / 2, Office.W - w), clamp(view[1] + (view[3] - h) / 2, Office.H - h), w, h];
  $('#scene').setAttribute('viewBox', view.join(' '));
}
let pan;
document.addEventListener('pointerdown', (e) => { if (e.target.closest('#scene') && view[2] < Office.W) { pan = [e.clientX, e.clientY, ...view]; e.preventDefault(); } });
document.addEventListener('pointermove', (e) => {
  const scene = pan && $('#scene');
  if (!scene) return;
  const k = pan[4] / scene.clientWidth;
  view[0] = Math.max(0, Math.min(Office.W - view[2], pan[2] - (e.clientX - pan[0]) * k));
  view[1] = Math.max(0, Math.min(Office.H - view[3], pan[3] - (e.clientY - pan[1]) * k));
  scene.setAttribute('viewBox', view.join(' '));
});
document.addEventListener('pointerup', () => { pan = null; });

async function pollAutomation() {
  if (!['automation', 'office'].includes(current) || document.hidden) return;
  const a = await get('automation').catch(() => null);
  if (!a || !$('#messages')) return;
  const newest = a.messages[0]?.id ?? 0;
  if (newest !== lastMessage) {
    $('#messages').innerHTML = messages(a);
    $('#messages').scrollTop = 0;
    lastMessage = newest;
  }
  if (current === 'office') return showOffice(a);
  for (const s of a.scenarios) {
    const button = $(`[data-run="${s.id}"]`);
    button.disabled = !a.online || s.status === 'running';
    button.textContent = s.status === 'running' ? 'Работает…' : 'Запустить';
  }
  document.querySelectorAll('.kpi b')[1].textContent = num(a.total);
}
setInterval(pollAutomation, 1000);
async function runScenario(button) {
  button.disabled = true;
  try {
    await send('POST', `/api/run/${button.dataset.run}`, {});
  } catch (e) {
    alert(e.message);
  }
  await pollAutomation();
}

async function get(name) {
  const r = await fetch(`/api/${name}`);
  if (!r.ok) throw new Error((await r.json()).error);
  return r.json();
}

// Адрес вида #раздел/показатель: можно открыть сразу нужную детализацию
let shown = 0;
let current;
async function show() {
  const mine = ++shown;
  const [hash, wanted] = location.hash.slice(1).split('/');
  const id = config.modules.includes(hash) ? hash : config.modules[0];
  const page = id === 'crm' ? `crm/${wanted || ''}` : id;
  if (current !== page) {
    document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${id}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    document.title = `${SCREENS[id].title}. ${config.company}`;
    let html;
    try {
      const { data: need } = SCREENS[id];
      const data = await Promise.all((typeof need === 'function' ? need(wanted) : need).map(get));
      drawing = id;
      html = printed() + SCREENS[id].render(...data);
    } catch (e) {
      html = `<h1>Не удалось загрузить данные</h1><p class="lead">${esc(e.message)}. Проверьте, что окно запуска демо открыто, и обновите страницу.</p>`;
    }
    if (mine !== shown) return; // пока грузили, открыли другой раздел
    $('#main').innerHTML = html;
    current = page;
    lastMessage = drawn = undefined;
    dept = '';
    view = [0, 0, Office.W, Office.H];
    $('#main').className = id === 'office' ? 'warm' : `s-${id}`;
    $('#main').dataset.g = groupOf(id);
    pollAutomation();
    scrollTo(0, 0);
  }
  $('#tip').hidden = true;
  if (id === 'money' && $('#planner') && !$('#whatif').innerHTML) showWhatIf();
  const cards = [...document.querySelectorAll('[data-kpi]')];
  if (!cards.length) return;
  // Открывается панель из адреса; если такой нет, то панель главного показателя
  const ids = [...document.querySelectorAll('[data-panel]')].map((p) => p.dataset.panel);
  const open = ids.includes(wanted) ? wanted : (cards.find((c) => c.hasAttribute('data-default')) || cards[0]).dataset.kpi;
  cards.forEach((c) => (c.dataset.kpi === open ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current')));
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== open; });
}

async function start() {
  config = await get('config');
  $('#company').textContent = config.company;
  $('#about').textContent = config.about;
  $('#asof').textContent = date(config.asOf, { day: 'numeric', month: 'long', year: 'numeric' });
  $('#nav').innerHTML = GROUPS.map((g) => ({ ...g, list: g.screens.filter((m) => config.modules.includes(m)) })).filter((g) => g.list.length).map((g) => `<div class="group" data-g="${g.id}" role="group" aria-labelledby="g-${g.id}"><h2 id="g-${g.id}">${g.name}</h2>${g.list.map((m) => `<a href="#${m}"><svg viewBox="0 0 24 24" aria-hidden="true">${SCREENS[m].icon}</svg>${SCREENS[m].nav || SCREENS[m].title}</a>`).join('')}</div>`).join('');
  current = null;
  await show();
}

// Подсказки: мышь и клавиатура
const tip = (el, x, y) => {
  const t = $('#tip');
  t.hidden = !el;
  if (!el) return;
  t.textContent = el.dataset.tip;
  t.style.left = `${Math.min(x + 14, innerWidth - t.offsetWidth - 8)}px`;
  t.style.top = `${Math.max(8, y - t.offsetHeight - 10)}px`;
};
document.addEventListener('pointermove', (e) => tip(e.target.closest('[data-tip]'), e.clientX, e.clientY));
document.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); const r = el?.getBoundingClientRect(); tip(el, r?.left, r?.top + 20); });

// В PDF попадают раскрытые расчёты
let opened = [];
addEventListener('beforeprint', () => { opened = [...document.querySelectorAll('details:not([open])')]; opened.forEach((d) => { d.open = true; }); });
addEventListener('afterprint', () => opened.forEach((d) => { d.open = false; }));

document.addEventListener('click', async (e) => {
  if (e.target.closest('[data-print]')) print();
  if (e.target.closest('[data-new]')) openLead();
  const run = e.target.closest('[data-run]');
  if (run) runScenario(run);
  const choice = e.target.closest('[data-decide]');
  if (choice) decide(choice);
  const chat = e.target.closest('[data-chat]');
  if (chat) openChat(chat.dataset.chat);
  if (e.target.closest('[data-approve-plan]')) approvePlan();
  const z = e.target.closest('[data-zoom]');
  if (z) zoom(z.dataset.zoom);
  const light = e.target.closest('[data-light-set]');
  if (light) { localStorage.officeLight = light.dataset.lightSet; pollAutomation(); }
  const d = e.target.closest('[data-dept]');
  if (d) { dept = dept === d.dataset.dept ? '' : d.dataset.dept; pollAutomation(); }
  const take = e.target.closest('[data-take]');
  if (take) moveLead(take.dataset.take, 'work');
  if (e.target.closest('#theme')) localStorage.theme = document.documentElement.classList.toggle('dark') ? 'dark' : 'light';
  if (e.target.closest('#reset') && confirm('Вернуть исходные данные демо на сегодняшнюю дату?')) {
    const r = await fetch('/api/reset', { method: 'POST', headers: { 'x-demo': '1' } });
    if (r.ok) start(); else alert('Не удалось сбросить демо. Перезапустите его.');
  }
});
addEventListener('hashchange', show);
start().catch(() => { $('#main').innerHTML = '<h1>Демо не отвечает</h1><p class="lead">Проверьте, что окно запуска открыто, и обновите страницу.</p>'; });
