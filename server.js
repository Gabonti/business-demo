const MODULES = {
'./answers.js': (module, require, process, __dirname, fetch) => {
// Чат с ИИ-сотрудниками. В демо вопросы готовые, а ответы каждый раз считаются из базы.
// У клиента здесь ИИ-модель, которой передают те же расчёты.
const metrics = require('./metrics');

const mln = (n) => `${(n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace('-', '−')} млн ₸`;
const pct = (n) => `${Math.round(n * 100)}%`;
const day = (s) => s.split('-').reverse().slice(0, 2).join('.');
const list = (rows) => rows.map((r) => `• ${r}`).join('\n');

const ANSWERS = {
  cash: [
    ['Почему не хватит денег?', (db) => {
      const f = metrics.forecast(db);
      if (!f.gap) return `Сейчас прогноз без разрыва: денег хватает на все 8 недель, самый низкий остаток ${mln(Math.min(...f.days.map((d) => d.balance)))}.`;
      const p = f.planned.filter((x) => x.date <= f.gap.date).at(-1);
      const before = f.days.find((d) => d.date >= f.gap.date);
      return `${day(f.gap.date)} нужно заплатить ${mln(p.amount)}: ${p.note.toLowerCase()}. Перед оплатой на счетах будет около ${mln(before.balance + p.amount)}, поэтому остаток уйдёт в минус. Самая низкая точка: ${mln(f.gap.lowest)}.`;
    }, 'money/cash'],
    ['Как этого избежать?', (db) => {
      const plan = metrics.forecast(db).gap && metrics.suggestPlan(db);
      if (!plan) return 'Сейчас делать ничего не нужно, разрыва в прогнозе нет.';
      return `Договориться с поставщиком об оплате частями:\n${list(metrics.splitPayments(db, plan).map((p) => `${day(p.date)}: ${mln(p.amount)}`))}\nТогда остаток не уйдёт в минус. Другие варианты можно попробовать в платёжном календаре.`;
    }, 'money/plan'],
    ['Кто должен нам больше всех?', (db) => {
      const r = metrics.receivables(db);
      return `Всего нам должны ${mln(r.total)}, просрочено ${mln(r.overdue)}. Больше всего просрочили:\n${list(r.customers.slice(0, 3).map((c) => `${c.customer}: ${mln(c.overdue)}, ${c.maxDays} дн.`))}`;
    }, 'money/overdue'],
  ],
  summary: [
    ['Сколько мы заработали за год?', (db) => { const p = metrics.profit(db).total; return `Чистая прибыль ${mln(p.profit)} при выручке ${mln(p.revenue)}. Это ${(p.profit / p.revenue * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}% от выручки.`; }, 'profit/net'],
    ['Где мы теряем прибыль?', (db) => { const a = metrics.audit(db); return `За год недополучили ${mln(a.yearTotal)}:\n${list(a.year.map((f) => `${f.short}: ${mln(f.amount)}`))}`; }, 'audit/losses'],
    ['На чём зарабатываем больше всего?', (db) => { const c = metrics.profit(db).categories; return `Лучше всех «${c[0].name}»: ${mln(c[0].contribution)} до общих расходов. Хуже всех «${c.at(-1).name}»: ${mln(c.at(-1).contribution)}.`; }, 'profit/categories'],
  ],
  order: [
    ['Что закончится первым?', (db) => { const s = metrics.stock(db); return s.order.length ? `До поставки (${s.leadDays} дн.) не хватит:\n${list(s.order.map((p) => `${p.name}: осталось на ${p.daysLeft} дн.`))}` : 'Всё, что заканчивалось, уже заказано.'; }, 'stock/order'],
    ['Сколько денег лежит мёртвым грузом?', (db) => { const s = metrics.stock(db); return `${mln(s.deadValue)}, это ${pct(s.deadValue / s.value)} склада:\n${list(s.dead.map((p) => `${p.name}: ${mln(p.value)}, нет продаж ${p.idleDays} дн.`))}`; }, 'stock/dead'],
  ],
  missed: [
    ['Сколько заявок мы потеряли?', (db) => { const l = metrics.leads(db); const a = metrics.audit(db).year.find((f) => f.id === 'leads'); return `За год без ответа осталось заявок: ${l.missed} из ${l.total}. По нашей конверсии это около ${mln(a.amount)} прибыли.`; }, 'sales/missed'],
    ['Кто из менеджеров отвечает быстрее?', (db) => { const m = [...metrics.sales(db).managers].sort((a, b) => a.response - b.response); return `По времени ответа:\n${list(m.map((x) => `${x.name}: ${x.response.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ч, конверсия ${pct(x.conversion)}`))}`; }, 'sales/managers'],
  ],
  lead: [
    ['Откуда приходят лучшие заявки?', (db) => { const c = [...metrics.marketing(db).channels].sort((a, b) => b.won / b.leads - a.won / a.leads); return `По доле покупок:\n${list(c.map((x) => `${x.name}: ${pct(x.won / x.leads)}, купили ${x.won} из ${x.leads}`))}`; }, 'marketing/client'],
    ['Как ты оцениваешь заявку?', () => 'По сумме: от 1 млн ₸ — горячая, от 500 тыс. ₸ — тёплая, меньше — холодная. Для упаковки напоминаю проверить стоимость доставки. Правила можно изменить в n8n.', 'crm'],
  ],
};

const questions = (id) => (ANSWERS[id] || []).map(([q]) => q);
function answer(db, id, index) {
  const a = Object.hasOwn(ANSWERS, id) && ANSWERS[id][index];
  return a ? { question: a[0], text: a[1](db), screen: a[2] } : null;
}
module.exports = { questions, answer };

},
'./automation.js': (module, require, process, __dirname, fetch) => {
// Связь с n8n: запуск сценариев, статусы «сотрудников» для офиса и сообщения.
// Сообщения показываем на экране вместо Telegram.
const scenarios = require('./automation.json');
const decisions = require('./decisions');
const { questions } = require('./answers');

const N8N = process.env.N8N_URL || 'http://127.0.0.1:5678';
const RUNNING_MS = 60_000;  // дольше минуты сценарий не работает: значит, он сорвался

const SAMPLES = [
  ['«Новый заказчик»', 'Айдана', 'Астана', 'Посуда', 1_250_000],
  ['«Гостиница Пример»', 'Сергей', 'Алматы', 'Текстиль', 980_000],
  ['«Магазин у дома»', 'Гульнара', 'Тараз', 'Бытовая химия', 320_000],
  ['«Кофейня Образец»', 'Арман', 'Шымкент', 'Упаковка', 640_000],
];

module.exports = function createAutomation(db) {
  let states = {};
  let sample = 0;

  const status = (id) => {
    const own = states[id]?.status;
    // Рука поднята, пока владелец не решит
    if (own !== 'running' && decisions.pending(db).some((d) => d.kind === id)) return { status: 'waiting' };
    const s = states[id];
    if (!s) return { status: 'idle' };
    const age = Date.now() - s.at;
    if (s.status === 'running' && age > RUNNING_MS) return { status: 'error', error: 'Сценарий не завершился' };
    return s;
  };
  const alive = (url) => fetch(url, { signal: AbortSignal.timeout(1000) }).then((r) => r.ok, () => false);
  const find = (id) => scenarios.find((s) => s.id === id);

  return {
    clear() { states = {}; },

    setStatus({ id, status: next, task }) {
      if (!find(id) || !['running', 'waiting', 'idle', 'error'].includes(next)) throw new Error('Неизвестный сотрудник или статус');
      const real = next === 'waiting' && !decisions.propose(db, id) ? 'idle' : next; // решать нечего — отдыхает
      states[id] = { status: real, task: String(task || '').slice(0, 120), at: Date.now() };
      return { ok: true };
    },

    addMessage({ id, text }) {
      const s = find(id);
      if (!s || typeof text !== 'string' || !text.trim()) throw new Error('Нужны сценарий и текст');
      const time = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      db.prepare('INSERT INTO messages (time, agent, text) VALUES (?, ?, ?)').run(time, s.agent, text.slice(0, 2000));
      return { ok: true };
    },

    // Владелец решил: меняем данные, сотрудник отчитывается
    decide(id, approve) {
      const d = decisions.decide(db, id, approve);
      if (!d) return null;
      delete states[d.kind];
      this.addMessage({ id: d.kind, text: d.result });
      return d;
    },

    async run(id, lead) {
      if (!find(id)) throw new Error('Такого сценария нет');
      states[id] = { status: 'running', task: 'Начинаю работу', at: Date.now() };
      const fail = (message) => { delete states[id]; throw new Error(message); };
      let body = {};
      if (id === 'lead') {
        const [company, contact, city, interest, amount] = SAMPLES[sample++ % SAMPLES.length];
        body = lead || { company, contact, city, interest, amount, phone: '+7 700 000-99-00', channel: 'Google', manager_id: 1 + (sample % 3) };
      }
      const r = await fetch(`${N8N}/webhook/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }).catch(() => null);
      if (!r) fail('Автоматизация не запущена. Сценарии n8n работают только в полной версии');
      if (!r.ok) fail(`n8n не принял запрос (код ${r.status}). Проверьте, что сценарий опубликован`);
    },

    async screen() {
      const n8n = await alive(`${N8N}/healthz`);
      return {
        online: n8n,
        scenarios: scenarios.map((s) => ({ ...s, status: status(s.id).status, task: status(s.id).task || '', questions: questions(s.id) })),
        decisions: decisions.pending(db),
        messages: db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 30').all(),
        total: db.prepare('SELECT COUNT(*) n FROM messages').get().n,
      };
    },
  };
};

},
'./automation.json': (module, require, process, __dirname, fetch) => {
module.exports = [
  { "id": "lead", "agent": "Приём заявок", "department": "Продажи", "title": "Новая заявка с сайта", "when": "Сразу, как пришла заявка", "does": "Оценивает заявку, создаёт карточку в CRM и сообщает менеджеру" },
  { "id": "missed", "agent": "Контролёр", "department": "Продажи", "title": "Заявки без ответа", "when": "Каждый час", "does": "Находит заявки, на которые не ответили, и напоминает" },
  { "id": "cash", "agent": "Финансист", "department": "Финансы", "title": "Кассовый разрыв", "when": "Каждый день в 9:00", "does": "Проверяет прогноз денег и предупреждает заранее" },
  { "id": "order", "agent": "Закупщик", "department": "Склад", "title": "Список к закупке", "when": "Каждый день в 9:00", "does": "Считает, какие товары закончатся до поставки" },
  { "id": "summary", "agent": "Аналитик", "department": "Финансы", "title": "Сводка владельцу", "when": "Каждый день в 18:00", "does": "Присылает главные цифры одним сообщением" }
]

},
'./config.json': (module, require, process, __dirname, fetch) => {
module.exports = {
  "company": "ТОО «Пример Опт»",
  "about": "Оптовая торговля товарами для дома",
  "modules": ["audit", "plan", "offer", "profit", "money", "sales", "marketing", "crm", "tasks", "clients", "service", "stock", "team", "office", "automation"],
  "offer": {
    "packages": [
      { "name": "Аудит", "price": "", "goal": "Понять, где бизнес теряет деньги", "includes": ["Разбор продаж, денег, склада и рекламы", "Отчёт аудита с расчётами", "План на 90 дней"] },
      { "name": "Внедрение", "price": "", "goal": "Поставить систему управления", "includes": ["Дашборд с прибылью и деньгами", "Настроенная CRM", "Роли, KPI и регламенты", "Обучение команды"] },
      { "name": "Автоматизация", "price": "", "goal": "Убрать ручную работу", "includes": ["Боты для заявок и напоминаний", "Интеграции с вашими программами", "Ежедневная сводка владельцу"] }
    ],
    "next": ["Договариваемся, какие данные нужны", "Проводим аудит и показываем отчёт", "Вы решаете, что внедрять"],
    "cases": []
  }
}

},
'./dates.js': (module, require, process, __dirname, fetch) => {
// Даты хранятся строками ГГГГ-ММ-ДД.
const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s) + n * DAY));
const diffDays = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
const monthStart = (s, shift = 0) => iso(new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1 + shift, 1)));
module.exports = { addDays, diffDays, monthStart };

},
'./db.js': (module, require, process, __dirname, fetch) => {
// База демо: SQLite, встроенный в Node.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { seed } = require('./seed');

const VERSION = '5'; // при изменении таблиц демо пересоздаётся
const SCHEMA = `
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE products (id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL REFERENCES categories, name TEXT NOT NULL, cost INTEGER NOT NULL, price INTEGER NOT NULL, opening_qty INTEGER NOT NULL);
CREATE TABLE managers (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, terms_days INTEGER NOT NULL);
CREATE TABLE sales (id INTEGER PRIMARY KEY, date TEXT NOT NULL, customer_id INTEGER NOT NULL REFERENCES customers, manager_id INTEGER NOT NULL REFERENCES managers, due_date TEXT NOT NULL, paid_date TEXT);
CREATE TABLE sale_lines (sale_id INTEGER NOT NULL REFERENCES sales, product_id INTEGER NOT NULL REFERENCES products, qty INTEGER NOT NULL, amount INTEGER NOT NULL, cost INTEGER NOT NULL, delivery INTEGER NOT NULL);
CREATE TABLE purchases (id INTEGER PRIMARY KEY, date TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products, qty INTEGER NOT NULL, amount INTEGER NOT NULL, pay_date TEXT NOT NULL);
CREATE TABLE expenses (id INTEGER PRIMARY KEY, date TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, channel TEXT);
CREATE TABLE owner_draws (date TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE TABLE planned_payments (date TEXT NOT NULL, amount INTEGER NOT NULL, note TEXT NOT NULL);
CREATE TABLE leads (id INTEGER PRIMARY KEY, created TEXT NOT NULL, channel TEXT NOT NULL, company TEXT NOT NULL, contact TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL, interest TEXT NOT NULL, amount INTEGER NOT NULL, manager_id INTEGER NOT NULL REFERENCES managers, response_hours REAL, stage TEXT NOT NULL, sale_id INTEGER REFERENCES sales);
CREATE TABLE tickets (id INTEGER PRIMARY KEY, date TEXT NOT NULL, sale_id INTEGER NOT NULL REFERENCES sales, reason TEXT NOT NULL, cost INTEGER NOT NULL);
CREATE TABLE lead_notes (id INTEGER PRIMARY KEY, lead_id INTEGER NOT NULL REFERENCES leads, date TEXT NOT NULL, text TEXT NOT NULL);
-- kind: call, meeting, task (есть срок due) или change (история этапов)
CREATE TABLE activities (id INTEGER PRIMARY KEY, lead_id INTEGER NOT NULL REFERENCES leads, kind TEXT NOT NULL, date TEXT NOT NULL, due TEXT, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE ratings (date TEXT NOT NULL, sale_id INTEGER NOT NULL REFERENCES sales, score INTEGER NOT NULL);
CREATE TABLE call_checks (date TEXT NOT NULL, manager_id INTEGER NOT NULL REFERENCES managers, item INTEGER NOT NULL, passed INTEGER NOT NULL);
CREATE TABLE messages (id INTEGER PRIMARY KEY, time TEXT NOT NULL, agent TEXT NOT NULL, text TEXT NOT NULL);
CREATE TABLE decisions (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, date TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES products, qty INTEGER NOT NULL, amount INTEGER NOT NULL);
CREATE INDEX lines_sale ON sale_lines(sale_id);
CREATE INDEX activities_lead ON activities(lead_id);
CREATE INDEX sales_date ON sales(date);
`;

const today = () => new Date().toLocaleDateString('sv'); // ГГГГ-ММ-ДД по местному времени

function reset(db, asOf = today()) {
  db.exec('PRAGMA foreign_keys = OFF; BEGIN');
  try {
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
      db.exec(`DROP TABLE "${name}"`);
    }
    db.exec(SCHEMA);
    seed(db, asOf);
    db.prepare("INSERT INTO meta VALUES ('version', ?)").run(VERSION);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  db.exec('PRAGMA foreign_keys = ON');
}

function open(file, asOf) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  const ready = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'meta'").get();
  if (!ready || db.prepare("SELECT value FROM meta WHERE key = 'version'").get()?.value !== VERSION) reset(db, asOf);
  return db;
}

module.exports = { open, reset };

},
'./decisions.js': (module, require, process, __dirname, fetch) => {
// Решения владельца: сотрудник предлагает, человек одобряет, и только тогда данные меняются.
// Суммы считаются здесь, из базы, а не приходят из сценария.
const metrics = require('./metrics');
const { addDays, diffDays } = require('./dates');

const mln = (n) => `${(n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 }).replace('-', '−')} млн ₸`;
const day = (s) => s.split('-').reverse().slice(0, 2).join('.');
const addNote = (db, id, text) => db.prepare('INSERT INTO lead_notes (lead_id, date, text) VALUES (?, ?, ?)').run(id, metrics.asOfDate(db), text);

function savePlan(db, plan) {
  const parts = metrics.splitPayments(db, plan);
  db.prepare('DELETE FROM planned_payments').run();
  const add = db.prepare('INSERT INTO planned_payments (date, amount, note) VALUES (?, ?, ?)');
  for (const p of parts) add.run(p.date, p.amount, p.note);
  return parts;
}

const missedNow = (db) => { const s = metrics.sales(db); return s.missed.filter((l) => l.created > s.funnel.to); };

const KINDS = {
  cash: {
    propose(db) {
      const { gap } = metrics.forecast(db);
      const plan = gap && metrics.suggestPlan(db);
      if (!plan) return null;
      const parts = metrics.splitPayments(db, plan);
      const { later } = metrics.whatIf(db, plan);
      return {
        title: `Разбить оплату ${mln(parts.reduce((s, p) => s + p.amount, 0))} на части?`,
        text: `Иначе ${day(gap.date)} не хватит ${mln(-gap.lowest)}. Предлагаю: ${parts.map((p) => `${day(p.date)} — ${mln(p.amount)}`).join(', ')}. ${later ? `Последние ${mln(later)} придутся на время после 8 недель прогноза. ` : ''}Нужно согласие поставщика.`,
        data: plan,
      };
    },
    apply(db, plan) {
      savePlan(db, plan);
      const { gap } = metrics.forecast(db);
      return gap ? `Оплата разбита, но ${day(gap.date)} всё ещё не хватает ${mln(-gap.lowest)}.` : 'Оплата разбита на части. Кассового разрыва в прогнозе больше нет.';
    },
  },
  order: {
    propose(db) {
      const { order, orderAmount } = metrics.stock(db);
      if (!order.length) return null;
      return { title: `Заказать товар на ${mln(orderAmount)}?`, text: `${order.map((p) => `${p.name}: ${p.order.toLocaleString('ru-RU')} шт.`).join('; ')}. Эта сумма входит в обычные закупки из прогноза денег.`, data: order.map((p) => [p.id, p.order, p.orderAmount]) };
    },
    apply(db, list) {
      const add = db.prepare('INSERT INTO orders (date, product_id, qty, amount) VALUES (?, ?, ?, ?)');
      for (const [id, qty, amount] of list) add.run(metrics.asOfDate(db), id, qty, amount);
      return `Заказ оформлен: ${mln(list.reduce((s, x) => s + x[2], 0))}. Товар в пути, на складе он отмечен.`;
    },
  },
  missed: {
    propose(db) {
      const list = missedNow(db);
      if (!list.length) return null;
      return { title: `Передать менеджерам забытые заявки: ${list.length}?`, text: `${list.slice(0, 4).map((l) => `${l.company} — ${l.manager}`).join('; ')}. Карточки перейдут на этап «В работе».`, data: list.map((l) => l.id) };
    },
    apply(db, ids) {
      const asOf = metrics.asOfDate(db);
      let moved = 0;
      for (const id of ids) {
        const l = metrics.lead(db, id);
        if (!l || l.stage !== 'new') continue; // пока решали, заявку уже взяли
        db.prepare("UPDATE leads SET stage = 'work', response_hours = ? WHERE id = ?").run(Math.max(0.5, diffDays(asOf, l.created) * 24), id);
        addNote(db, id, 'Передано менеджеру по решению владельца');
        moved += 1;
      }
      return `Передано менеджерам заявок: ${moved}. Они на доске, в колонке «В работе».`;
    },
  },
};

const pending = (db) => db.prepare("SELECT id, kind, title, text FROM decisions WHERE status = 'pending' ORDER BY id").all();

// Создаёт предложение. Возвращает false, если решать нечего
function propose(db, kind) {
  db.prepare("DELETE FROM decisions WHERE kind = ? AND status = 'pending'").run(kind);
  const p = KINDS[kind]?.propose(db);
  if (!p) return false;
  db.prepare("INSERT INTO decisions (kind, title, text, data, status) VALUES (?, ?, ?, ?, 'pending')").run(kind, p.title, p.text, JSON.stringify(p.data));
  return true;
}

function decide(db, id, approve) {
  const d = db.prepare("SELECT * FROM decisions WHERE id = ? AND status = 'pending'").get(id);
  if (!d) return null;
  db.exec('BEGIN');
  try {
    const result = approve ? KINDS[d.kind].apply(db, JSON.parse(d.data)) : 'Хорошо, ничего не меняю.';
    db.prepare('UPDATE decisions SET status = ? WHERE id = ?').run(approve ? 'approved' : 'rejected', id);
    db.exec('COMMIT');
    return { kind: d.kind, title: d.title, result };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { pending, propose, decide, savePlan };

},
'./metrics.js': (module, require, process, __dirname, fetch) => {
// Все формулы демо в одном месте. Экраны только показывают эти результаты.
const { addDays, diffDays, monthStart } = require('./dates');

const team = require('./team.json');

const FORECAST_DAYS = 56;
const DEAD_DAYS = 90;      // нет продаж столько дней: товар завис
const DOUBTFUL_DAYS = 60;  // просрочка больше: не ждём этих денег в прогнозе
const RUN_DAYS = 84;       // окно для среднего темпа продаж
const LEAD_DAYS = 14;      // срок поставки
const COVER_DAYS = 45;     // на сколько дней заказываем товар
const BOARD_DAYS = 30;     // какие заявки видны на доске
const STAGES = { new: 'Новая', work: 'В работе', offer: 'Предложение', payment: 'Оплата', won: 'Успешно', lost: 'Отказ' };

const meta = (db, key) => db.prepare('SELECT value FROM meta WHERE key = ?').get(key).value;
const asOfDate = (db) => meta(db, 'as_of');
const one = (db, sql, ...a) => Object.values(db.prepare(sql).get(...a))[0] ?? 0;
const sum = (list, f) => list.reduce((a, x) => a + f(x), 0);

// Отчётный период: 12 полных месяцев до текущего
function period(db) {
  const asOf = asOfDate(db);
  return { from: monthStart(asOf, -12), to: addDays(monthStart(asOf), -1), asOf };
}

function profit(db) {
  const { from, to } = period(db);
  const group = (key, name, joins) => db.prepare(`
    SELECT ${key} id, ${name} name, SUM(l.amount) revenue, SUM(l.cost) cost, SUM(l.delivery) delivery,
           SUM(l.amount - l.cost - l.delivery) contribution
    FROM sale_lines l JOIN sales s ON s.id = l.sale_id ${joins}
    WHERE s.date BETWEEN ? AND ? GROUP BY 1, 2 ORDER BY contribution DESC`).all(from, to);
  const categories = group('c.id', 'c.name', 'JOIN products p ON p.id = l.product_id JOIN categories c ON c.id = p.category_id');
  const customers = group('c.id', 'c.name', 'JOIN customers c ON c.id = s.customer_id');
  const expenses = db.prepare('SELECT kind, SUM(amount) amount FROM expenses WHERE date BETWEEN ? AND ? GROUP BY kind ORDER BY amount DESC').all(from, to);
  const byMonth = (sql) => Object.fromEntries(db.prepare(sql).all(from, to).map((r) => [r.m, r.v]));
  const contribution = byMonth('SELECT substr(s.date, 1, 7) m, SUM(l.amount - l.cost - l.delivery) v FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date BETWEEN ? AND ? GROUP BY 1');
  const spent = byMonth('SELECT substr(date, 1, 7) m, SUM(amount) v FROM expenses WHERE date BETWEEN ? AND ? GROUP BY 1');
  const revenue = byMonth('SELECT substr(s.date, 1, 7) m, SUM(l.amount) v FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date BETWEEN ? AND ? GROUP BY 1');
  const months = Object.keys(contribution).sort().map((month) => ({ month, revenue: revenue[month], profit: contribution[month] - (spent[month] || 0) }));
  const total = { revenue: sum(categories, (c) => c.revenue), cost: sum(categories, (c) => c.cost), delivery: sum(categories, (c) => c.delivery), expenses: sum(expenses, (e) => e.amount) };
  total.contribution = total.revenue - total.cost - total.delivery;
  total.profit = total.contribution - total.expenses;
  return { from, to, total, categories, customers, expenses, months };
}

// Деньги на счетах: начальный остаток плюс все движения до даты демо
function cashNow(db) {
  const d = asOfDate(db);
  return Number(meta(db, 'opening_cash'))
    + one(db, 'SELECT SUM(l.amount) FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.paid_date <= ?', d)
    - one(db, 'SELECT SUM(l.delivery) FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date <= ?', d)
    - one(db, 'SELECT SUM(amount) FROM purchases WHERE pay_date <= ?', d)
    - one(db, 'SELECT SUM(amount) FROM expenses WHERE date <= ?', d)
    - one(db, 'SELECT SUM(amount) FROM owner_draws WHERE date <= ?', d);
}

function receivables(db) {
  const asOf = asOfDate(db);
  const invoices = db.prepare(`
    SELECT s.id, s.date, s.due_date due, c.id customerId, c.name customer, c.city, SUM(l.amount) amount
    FROM sales s JOIN customers c ON c.id = s.customer_id JOIN sale_lines l ON l.sale_id = s.id
    WHERE s.paid_date IS NULL GROUP BY s.id ORDER BY s.due_date`).all()
    .map((i) => ({ ...i, overdueDays: Math.max(0, diffDays(asOf, i.due)) }));
  const map = new Map();
  for (const i of invoices) {
    const c = map.get(i.customerId) || { customer: i.customer, city: i.city, total: 0, overdue: 0, maxDays: 0 };
    c.total += i.amount;
    if (i.overdueDays) c.overdue += i.amount;
    c.maxDays = Math.max(c.maxDays, i.overdueDays);
    map.set(i.customerId, c);
  }
  const customers = [...map.values()].sort((a, b) => b.overdue - a.overdue || b.total - a.total);
  return { invoices, customers, total: sum(customers, (c) => c.total), overdue: sum(customers, (c) => c.overdue) };
}

// Прогноз остатка по дням на 8 недель.
// change: проверка «что если» — другие крупные оплаты (planned) и сбор просроченных долгов за 2 недели (collect)
function forecast(db, change = {}) {
  const asOf = asOfDate(db);
  const end = addDays(asOf, FORECAST_DAYS);
  const start = cashNow(db);
  const moves = [];
  const add = (date, amount, kind) => { if (date > asOf && date <= end && amount) moves.push({ date, amount: Math.round(amount), kind }); };

  // Уже выставленные счета: срок оплаты плюс обычная задержка этого клиента
  const usual = Object.fromEntries(db.prepare('SELECT customer_id id, AVG(julianday(paid_date) - julianday(due_date)) d FROM sales WHERE paid_date IS NOT NULL GROUP BY 1').all().map((r) => [r.id, Math.round(r.d)]));
  for (const i of receivables(db).invoices) {
    if (i.overdueDays > DOUBTFUL_DAYS) continue;
    const expected = addDays(i.due, usual[i.customerId] || 0);
    const date = expected > asOf ? expected : addDays(asOf, 7);
    add(change.collect && i.overdueDays && date > addDays(asOf, 14) ? addDays(asOf, 14) : date, i.amount, 'Оплаты клиентов');
  }
  // Новые продажи и закупки в темпе последних 12 недель
  const since = addDays(asOf, -RUN_DAYS);
  const pace = db.prepare('SELECT SUM(l.amount) revenue, SUM(l.cost) cost, SUM(l.delivery) delivery FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date > ?').get(since);
  const lag = Math.round(one(db, 'SELECT AVG(julianday(paid_date) - julianday(date)) FROM sales WHERE paid_date IS NOT NULL'));
  for (let n = 1; n <= FORECAST_DAYS; n++) {
    const d = addDays(asOf, n);
    if (n > lag) add(d, pace.revenue / RUN_DAYS, 'Оплаты клиентов');
    if (n > 14) add(d, -pace.cost / RUN_DAYS, 'Поставщики');
    add(d, -pace.delivery / RUN_DAYS, 'Доставка');
  }
  // Известные оплаты поставщикам
  for (const p of db.prepare('SELECT pay_date date, SUM(amount) amount FROM purchases WHERE pay_date > ? GROUP BY 1').all(asOf)) add(p.date, -p.amount, 'Поставщики');
  const planned = change.planned || db.prepare('SELECT * FROM planned_payments ORDER BY date').all();
  for (const p of planned) add(p.date, -p.amount, p.note);
  // Регулярные расходы: как в прошлом полном месяце, в те же числа
  const { from, to } = { from: monthStart(asOf, -1), to: addDays(monthStart(asOf), -1) };
  const regular = [
    ...db.prepare("SELECT date, amount, 'Расходы' kind FROM expenses WHERE date BETWEEN ? AND ?").all(from, to),
    ...db.prepare("SELECT date, amount, 'Выплата собственнику' kind FROM owner_draws WHERE date BETWEEN ? AND ?").all(from, to),
  ];
  for (let shift = 0; shift <= 2; shift++) {
    const base = monthStart(asOf, shift);
    const last = diffDays(monthStart(base, 1), base);
    for (const r of regular) add(addDays(base, Math.min(+r.date.slice(8), last) - 1), -r.amount, r.kind);
  }

  let balance = start;
  const days = Array.from({ length: FORECAST_DAYS }, (_, i) => {
    const date = addDays(asOf, i + 1);
    balance += sum(moves.filter((m) => m.date === date), (m) => m.amount);
    return { date, balance };
  });
  const weeks = Array.from({ length: FORECAST_DAYS / 7 }, (_, w) => {
    const part = days.slice(w * 7, w * 7 + 7);
    const inWeek = moves.filter((m) => m.date >= part[0].date && m.date <= part[6].date);
    return { from: part[0].date, to: part[6].date, income: sum(inWeek.filter((m) => m.amount > 0), (m) => m.amount), outcome: -sum(inWeek.filter((m) => m.amount < 0), (m) => m.amount), balance: part[6].balance };
  });
  const low = days.reduce((a, d) => (d.balance < a.balance ? d : a));
  const gap = days.find((d) => d.balance < 0);
  // cause: крупная оплата, на которую пришёлся разрыв (последняя не позже его даты)
  const cause = gap && (planned.filter((x) => x.date <= gap.date).at(-1) || planned[0] || null);
  return { start, days, weeks, planned, low: { date: low.date, balance: low.balance }, gap: gap ? { date: gap.date, inDays: diffDays(gap.date, asOf), lowest: low.balance, lowestDate: low.date, cause } : null };
}

// Крупная оплата по частям. От исходной даты: сдвиг в днях, число частей, дней между ними
function splitPayments(db, { shift = 0, parts = 1, interval = 14 }) {
  const planned = db.prepare('SELECT * FROM planned_payments ORDER BY date').all();
  const total = sum(planned, (p) => p.amount);
  const note = planned[0].note.replace(/, часть.*$/, '');
  const part = Math.round(total / parts / 100_000) * 100_000;
  return Array.from({ length: parts }, (_, i) => ({
    date: addDays(planned[0].date, shift + i * interval),
    amount: i === parts - 1 ? total - part * (parts - 1) : part,
    note: parts > 1 ? `${note}, часть ${i + 1} из ${parts}` : note,
  }));
}
// Самый мягкий вариант без разрыва: меньше частей и короче срок. Сначала те, где вся сумма видна в прогнозе
function suggestPlan(db) {
  const end = addDays(asOfDate(db), FORECAST_DAYS);
  const plans = [2, 3, 4].flatMap((parts) => [7, 14, 21].map((interval) => ({ shift: 0, parts, interval })));
  const good = plans.filter((p) => !forecast(db, { planned: splitPayments(db, p) }).gap);
  return good.find((p) => splitPayments(db, p).at(-1).date <= end) || good[0] || null;
}
function whatIf(db, { shift, parts, interval, collect }) {
  const planned = splitPayments(db, { shift, parts, interval });
  const { days, gap } = forecast(db, { planned, collect });
  const later = sum(planned.filter((p) => p.date > days.at(-1).date), (p) => p.amount);
  return { planned, days, gap, later, lowest: Math.min(...days.map((d) => d.balance)) };
}

function stock(db) {
  const asOf = asOfDate(db);
  const items = db.prepare(`
    SELECT p.id, p.name, c.name category, p.cost,
      p.opening_qty + COALESCE((SELECT SUM(qty) FROM purchases WHERE product_id = p.id), 0)
                    - COALESCE((SELECT SUM(qty) FROM sale_lines WHERE product_id = p.id), 0) qty,
      COALESCE((SELECT SUM(qty) FROM orders WHERE product_id = p.id), 0) ordered,
      (SELECT MAX(s.date) FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE l.product_id = p.id) lastSale
    FROM products p JOIN categories c ON c.id = p.category_id`).all()
    .map((p) => ({ ...p, value: p.qty * p.cost, idleDays: diffDays(asOf, p.lastSale) }));
  const sold = Object.fromEntries(db.prepare('SELECT l.product_id id, SUM(l.qty) q FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date > ? GROUP BY 1').all(addDays(asOf, -RUN_DAYS)).map((r) => [r.id, r.q]));
  for (const p of items) {
    p.perDay = (sold[p.id] || 0) / RUN_DAYS;
    p.daysLeft = p.perDay ? Math.floor(p.qty / p.perDay) : null;
    p.order = p.perDay && !p.ordered && p.daysLeft < LEAD_DAYS ? Math.ceil(p.perDay * COVER_DAYS - p.qty) : 0;
    p.orderAmount = p.order * p.cost;
  }
  items.sort((a, b) => b.value - a.value);
  const dead = items.filter((p) => p.qty > 0 && p.idleDays > DEAD_DAYS);
  const order = items.filter((p) => p.order).sort((a, b) => a.daysLeft - b.daysLeft);
  return { items, dead, order, leadDays: LEAD_DAYS, coverDays: COVER_DAYS, deadDays: DEAD_DAYS, value: sum(items, (p) => p.value), deadValue: sum(dead, (p) => p.value), orderAmount: sum(order, (p) => p.orderAmount), orderedAmount: one(db, 'SELECT SUM(amount) FROM orders') };
}

function channels(db) {
  const { from, to } = period(db);
  return db.prepare(`
    SELECT channel name, COUNT(*) leads, SUM(stage = 'won') won,
      COALESCE((SELECT SUM(amount) FROM expenses e WHERE e.channel = leads.channel AND e.date BETWEEN ?1 AND ?2), 0) spend,
      COALESCE(SUM((SELECT SUM(amount - cost - delivery) FROM sale_lines l WHERE l.sale_id = leads.sale_id)), 0) contribution
    FROM leads WHERE created BETWEEN ?1 AND ?2 GROUP BY channel`).all(from, to)
    .map((c) => ({ ...c, result: c.contribution - c.spend })).sort((a, b) => b.result - a.result);
}

function leads(db) {
  const { from, to } = period(db);
  const r = db.prepare(`SELECT COUNT(*) total, SUM(response_hours IS NULL) missed, SUM(stage = 'won') won, SUM(sale_id IS NOT NULL) linked FROM leads WHERE created BETWEEN ? AND ?`).get(from, to);
  const answered = r.total - r.missed;
  const contribution = sum(channels(db), (c) => c.contribution);
  return { ...r, from, to, answered, conversion: r.won / answered, averageDeal: contribution / r.linked };
}

const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

// Экран «Продажи»: доска за последние 30 дней, все заявки без ответа, менеджеры за отчётный период
function sales(db) {
  const { from, to, asOf } = period(db);
  const rows = db.prepare('SELECT l.*, m.name manager FROM leads l JOIN managers m ON m.id = l.manager_id ORDER BY l.created DESC, l.id DESC').all()
    .map(({ sale_id, ...l }) => ({ ...l, days: diffDays(asOf, l.created) }));
  const isOpen = (l) => !['won', 'lost'].includes(l.stage);
  const next = {};
  for (const a of db.prepare("SELECT lead_id, kind, due, text FROM activities WHERE done = 0 ORDER BY due DESC").all()) next[a.lead_id] = a; // останется самое раннее
  const board = rows.filter((l) => l.days <= BOARD_DAYS || (isOpen(l) && l.stage !== 'new')).map((l) => ({ ...l, next: next[l.id] || null }));
  const open = board.filter(isOpen);
  const missed = rows.filter((l) => l.response_hours === null);
  const year = rows.filter((l) => l.created >= from && l.created <= to);
  const revenue = Object.fromEntries(db.prepare('SELECT s.manager_id id, SUM(l.amount) v FROM sale_lines l JOIN sales s ON s.id = l.sale_id WHERE s.date BETWEEN ? AND ? GROUP BY 1').all(from, to).map((r) => [r.id, r.v]));
  const managers = db.prepare('SELECT * FROM managers').all().map((m) => {
    const mine = year.filter((l) => l.manager_id === m.id);
    const answered = mine.filter((l) => l.response_hours !== null);
    const won = mine.filter((l) => l.stage === 'won').length;
    return { ...m, leads: mine.length, missed: mine.length - answered.length, won, conversion: answered.length ? won / answered.length : 0, response: median(answered.map((l) => l.response_hours)), revenue: revenue[m.id] || 0 };
  });
  return {
    stages: STAGES, board, missed, managers, funnel: leads(db),
    openCount: open.length, openAmount: sum(open, (l) => l.amount),
    missedNow: missed.filter((l) => l.created > to).length,
    response: median(year.filter((l) => l.response_hours !== null).map((l) => l.response_hours)),
    channels: db.prepare('SELECT DISTINCT channel v FROM leads ORDER BY 1').all().map((r) => r.v),
    interests: db.prepare('SELECT name v FROM categories').all().map((r) => r.v),
  };
}

// Звонки, встречи и задачи со сроком
const tasks = (db) => ({
  asOf: asOfDate(db),
  managers: db.prepare('SELECT id, name FROM managers').all(),
  list: db.prepare(`SELECT a.id, a.lead_id, a.kind, a.due, a.text, a.done, l.company, l.contact, l.phone, l.manager_id, m.name manager
    FROM activities a JOIN leads l ON l.id = a.lead_id JOIN managers m ON m.id = l.manager_id
    WHERE a.kind != 'change' AND (a.done OR l.stage NOT IN ('won', 'lost')) ORDER BY a.due, a.id`).all(),
});

// Покупатели и те, кто пока только обратился
function clients(db) {
  const debts = Object.fromEntries(receivables(db).customers.map((c) => [c.customer, c]));
  const last = Object.fromEntries(db.prepare('SELECT * FROM leads ORDER BY id').all().map((l) => [l.company, l]));
  const open = Object.fromEntries(db.prepare("SELECT company, COUNT(*) n FROM leads WHERE stage IN ('work', 'offer', 'payment') GROUP BY company").all().map((r) => [r.company, r.n]));
  const card = (company, city, x = {}) => ({ company, city, contact: last[company]?.contact || '', phone: last[company]?.phone || '', lead: last[company]?.id ?? null, open: open[company] || 0, orders: 0, revenue: 0, lastSale: null, debt: debts[company]?.total || 0, overdue: debts[company]?.overdue || 0, ...x });
  const buyers = db.prepare(`SELECT c.name, c.city, COUNT(DISTINCT s.id) orders, SUM(l.amount) revenue, MAX(s.date) lastSale
    FROM customers c JOIN sales s ON s.customer_id = c.id JOIN sale_lines l ON l.sale_id = s.id GROUP BY c.id ORDER BY revenue DESC`).all();
  const known = new Set(buyers.map((b) => b.name));
  return [...buyers.map((b) => card(b.name, b.city, { orders: b.orders, revenue: b.revenue, lastSale: b.lastSale })),
    ...Object.values(last).filter((l) => !known.has(l.company)).sort((a, b) => b.id - a.id).map((l) => card(l.company, l.city))];
}

function lead(db, id) {
  const l = db.prepare('SELECT l.*, m.name manager FROM leads l JOIN managers m ON m.id = l.manager_id WHERE l.id = ?').get(id);
  return l && { ...l, asOf: asOfDate(db),
    notes: db.prepare('SELECT date, text FROM lead_notes WHERE lead_id = ? ORDER BY id DESC').all(id),
    activities: db.prepare('SELECT id, kind, date, due, text, done FROM activities WHERE lead_id = ? ORDER BY id DESC').all(id),
    client: clients(db).find((c) => c.company === l.company && c.orders) || null };
}

const kzt = (n) => Math.round(n).toLocaleString('ru-RU') + ' ₸';
const plural = (n, one, few, many) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const pct = (n) => (n * 100).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%';

// Что горит по сроку: свежие заявки без ответа (сейчас), товар, который закончится раньше поставки, и кассовый разрыв.
// days: через сколько дней станет поздно. Пустой список: срочного нет.
function urgent(db) {
  const f = forecast(db), s = stock(db), l = sales(db);
  const list = [];
  if (l.missedNow) list.push({ id: 'missed', days: 0, count: l.missedNow, screen: 'sales/missed' });
  if (s.order.length) list.push({ id: 'order', days: s.order[0].daysLeft, count: s.order.length, name: s.order[0].name, amount: s.orderAmount, lead: s.leadDays, screen: 'stock/order' });
  if (f.gap) list.push({ id: 'gap', days: f.gap.inDays, date: f.gap.date, amount: -f.gap.lowest, cause: f.gap.cause, screen: 'audit/gap' });
  return list.sort((a, b) => a.days - b.days);
}

// Потери. group: year = недополученная прибыль за год, frozen = замороженные деньги. Между собой не складываются.
function audit(db) {
  const { from, to, asOf } = period(db);
  const p = profit(db);
  const findings = [];
  const add = (f) => findings.push({ ...f, amount: Math.round(f.amount) });

  for (const c of p.categories.filter((x) => x.contribution < 0)) add({
    id: 'category', group: 'year', title: `«${c.name}» продаётся в убыток`, short: `Убыток: ${c.name}`, amount: -c.contribution, screen: 'profit/categories',
    why: 'Наценка есть, но доставка объёмного товара её съедает.',
    formula: `Выручка ${kzt(c.revenue)} − себестоимость ${kzt(c.cost)} − доставка ${kzt(c.delivery)}`,
    action: 'Поднять цену, ввести платную доставку или убрать убыточные позиции',
  });
  const l = leads(db);
  add({
    id: 'leads', group: 'year', title: `${plural(l.missed, 'заявка осталась', 'заявки остались', 'заявок осталось')} без ответа`, short: 'Заявки без ответа', amount: l.missed * l.conversion * l.averageDeal, screen: 'sales/missed',
    why: 'Заявки приходят в разные мессенджеры, и никто не видит забытые.',
    formula: `${plural(l.missed, 'заявка', 'заявки', 'заявок')} × конверсия ${pct(l.conversion)} × средняя прибыль со сделки ${kzt(l.averageDeal)}`,
    action: 'Собрать заявки в CRM и напоминать, если нет ответа 30 минут',
  });
  for (const c of channels(db).filter((x) => x.result < 0)) add({
    id: 'channel', group: 'year', title: `Реклама «${c.name}» не окупается`, short: `Реклама: ${c.name}`, amount: -c.result, screen: 'marketing/losing',
    why: `${plural(c.leads, 'заявка', 'заявки', 'заявок')} за год, но купили только ${c.won}.`,
    formula: `Расход ${kzt(c.spend)} − прибыль с первых продаж ${kzt(c.contribution)}`,
    action: 'Остановить канал и перенести бюджет туда, где реклама окупается',
  });
  const t = db.prepare("SELECT COUNT(*) n, SUM(cost) cost FROM tickets WHERE reason = 'Ошибка отгрузки' AND date BETWEEN ? AND ?").get(from, to);
  add({
    id: 'returns', group: 'year', title: `${plural(t.n, 'ошибка', 'ошибки', 'ошибок')} при отгрузке`, short: 'Ошибки отгрузки', amount: t.cost, screen: 'service/errors',
    why: 'Заказ собирают по памяти, без сверки перед отправкой.',
    formula: `Повторная доставка и компенсации: ${plural(t.n, 'обращение', 'обращения', 'обращений')}, в среднем ${kzt(t.cost / t.n)}`,
    action: 'Ввести чек-лист сборки и подпись ответственного',
  });
  const s = stock(db);
  add({
    id: 'dead', group: 'frozen', title: `${plural(s.dead.length, 'товар лежит', 'товара лежат', 'товаров лежат')} без продаж`, short: 'Зависший товар', amount: s.deadValue, screen: 'stock/dead',
    why: `Их не покупали больше ${DEAD_DAYS} дней, а деньги уже потрачены.`,
    formula: `Остаток × закупочная цена: ${pct(s.deadValue / s.value)} всего склада`,
    action: 'Распродать со скидкой или в наборах, больше не закупать',
  });
  const r = receivables(db);
  add({
    id: 'debts', group: 'frozen', title: 'Клиенты просрочили оплату', short: 'Просроченные долги', amount: r.overdue, screen: 'money/overdue',
    why: `Клиентов с просрочкой: ${r.customers.filter((c) => c.overdue).length}. Напоминают им нерегулярно.`,
    formula: `Неоплаченные счета с истёкшим сроком: ${pct(r.overdue / r.total)} всех долгов`,
    action: 'Напоминать до срока, должникам отгружать по предоплате',
  });
  const by = (g) => findings.filter((f) => f.group === g).sort((a, b) => b.amount - a.amount);
  const year = by('year');
  const frozen = by('frozen');
  return { from, to, asOf, profit: p.total.profit, revenue: p.total.revenue, year, frozen, yearTotal: sum(year, (f) => f.amount), frozenTotal: sum(frozen, (f) => f.amount), gap: forecast(db).gap, urgent: urgent(db) };
}

// share: какую часть потери планируем вернуть. Это допущение для плана, его видно на экране.
const STEPS = [
  { until: 30, title: 'Остановить потери', tasks: [
    { text: 'Договориться о рассрочке крупной оплаты и собрать долги до даты разрыва', owner: 'Собственник', day: 10, result: 'Остаток на счетах не уходит в минус' },
    { text: 'Остановить убыточную рекламу', owner: 'Маркетолог', day: 7, finding: 'channel', share: 0.9 },
    { text: 'Собрать все заявки в CRM, включить напоминания', owner: 'Руководитель продаж', day: 21, finding: 'leads', share: 0.6 },
    { text: 'Назначить ответственного за долги, ввести лимиты отгрузки', owner: 'Бухгалтер', day: 30, finding: 'debts', share: 0.5 },
  ] },
  { until: 60, title: 'Навести порядок', tasks: [
    { text: 'Пересчитать цены и доставку по убыточной категории', owner: 'Собственник', day: 40, finding: 'category', share: 0.7 },
    { text: 'Ввести чек-лист сборки заказа', owner: 'Заведующий складом', day: 45, finding: 'returns', share: 0.5 },
    { text: 'Распродать зависший товар', owner: 'Руководитель продаж', day: 60, finding: 'dead', share: 0.4 },
  ] },
  { until: 90, title: 'Закрепить систему', tasks: [
    { text: 'Утвердить роли, KPI и регламенты', owner: 'Собственник', day: 75, result: 'За каждый показатель отвечает один человек' },
    { text: 'Запустить дашборд и ежедневную сводку', owner: 'Консультант', day: 80, result: 'Собственник видит прибыль и деньги каждый день' },
    { text: 'Обучить команду и сверить результат с аудитом', owner: 'Консультант', day: 90, result: 'Отчёт «было и стало»' },
  ] },
];

function plan(db) {
  const a = audit(db);
  const found = Object.fromEntries([...a.year, ...a.frozen].map((f) => [f.id, f]));
  const steps = STEPS.map((s) => ({ ...s, tasks: s.tasks.map((t) => {
    const f = found[t.finding];
    return { ...t, date: addDays(a.asOf, t.day), ...(f && { loss: f.short, group: f.group, effect: Math.round(f.amount * t.share) }) };
  }) }));
  const tasks = steps.flatMap((s) => s.tasks);
  const total = (g) => sum(tasks.filter((t) => t.group === g), (t) => t.effect);
  return { asOf: a.asOf, until: addDays(a.asOf, 90), steps, yearEffect: total('year'), frozenEffect: total('frozen') };
}

function marketing(db) {
  const list = channels(db).map((c) => ({ ...c, perLead: c.spend / c.leads, perClient: c.won ? c.spend / c.won : null }));
  const paid = list.filter((c) => c.spend);
  const losing = paid.filter((c) => c.result < 0);
  const spend = sum(paid, (c) => c.spend);
  return { ...period(db), channels: list, paid, losing, spend, contribution: sum(paid, (c) => c.contribution), result: sum(paid, (c) => c.result), losingAmount: -sum(losing, (c) => c.result), perClient: spend / sum(paid, (c) => c.won) };
}

function service(db) {
  const { from, to } = period(db);
  const reasons = db.prepare('SELECT reason, COUNT(*) n, SUM(cost) cost FROM tickets WHERE date BETWEEN ? AND ? GROUP BY 1 ORDER BY cost DESC').all(from, to);
  const errors = db.prepare(`SELECT t.date, t.cost, c.name customer, c.city FROM tickets t JOIN sales s ON s.id = t.sale_id JOIN customers c ON c.id = s.customer_id
    WHERE t.reason = 'Ошибка отгрузки' AND t.date BETWEEN ? AND ? ORDER BY t.date DESC`).all(from, to);
  const scores = db.prepare('SELECT score, COUNT(*) n FROM ratings WHERE date BETWEEN ? AND ? GROUP BY 1 ORDER BY 1 DESC').all(from, to);
  const checks = db.prepare('SELECT item, manager_id manager, AVG(passed) share FROM call_checks GROUP BY 1, 2').all();
  const managers = db.prepare('SELECT * FROM managers').all();
  const calls = team.calls.map((name, item) => {
    const by = managers.map((m) => checks.find((c) => c.item === item && c.manager === m.id).share);
    return { name, by, share: sum(by, (x) => x) / by.length };
  });
  const count = sum(scores, (s) => s.n);
  return { from, to, reasons, errors, scores, managers, calls,
    tickets: sum(reasons, (r) => r.n), cost: sum(reasons, (r) => r.cost), errorsCost: sum(errors, (e) => e.cost),
    rating: sum(scores, (s) => s.score * s.n) / count, ratings: count,
    callsChecked: one(db, 'SELECT COUNT(*) FROM call_checks') / team.calls.length, callsShare: sum(calls, (c) => c.share) / calls.length };
}

// План KPI: примерные цели, их согласуют с клиентом. better: в какую сторону хорошо
function kpi(db) {
  const p = profit(db), l = leads(db), s = sales(db), r = receivables(db), st = stock(db), m = marketing(db), sv = service(db);
  const orders = one(db, 'SELECT COUNT(*) FROM sales WHERE date BETWEEN ? AND ?', p.from, p.to);
  return [
    { name: 'Чистая прибыль от выручки', owner: 'Собственник', plan: 0.05, fact: p.total.profit / p.total.revenue, unit: '%', better: 'more', screen: 'profit' },
    { name: 'Заявки без ответа', owner: 'Руководитель продаж', plan: 0.02, fact: l.missed / l.total, unit: '%', better: 'less', screen: 'sales/missed' },
    { name: 'Конверсия заявки в продажу', owner: 'Руководитель продаж', plan: 0.2, fact: l.conversion, unit: '%', better: 'more', screen: 'sales/funnel' },
    { name: 'Время ответа на заявку', owner: 'Менеджер по продажам', plan: 0.5, fact: s.response, unit: 'ч', better: 'less', screen: 'sales/managers' },
    { name: 'Качество звонков', owner: 'Менеджер по продажам', plan: 0.85, fact: sv.callsShare, unit: '%', better: 'more', screen: 'service/calls' },
    { name: 'Просроченные долги', owner: 'Бухгалтер', plan: 0.1, fact: r.overdue / r.total, unit: '%', better: 'less', screen: 'money/overdue' },
    { name: 'Заказы с ошибкой отгрузки', owner: 'Заведующий складом', plan: 0.02, fact: sv.errors.length / orders, unit: '%', better: 'less', screen: 'service/errors' },
    { name: 'Зависший товар на складе', owner: 'Заведующий складом', plan: 0.05, fact: st.deadValue / st.value, unit: '%', better: 'less', screen: 'stock/dead' },
    { name: 'Прибыль на 1 ₸ рекламы', owner: 'Маркетолог', plan: 1.5, fact: m.contribution / m.spend, unit: '₸', better: 'more', screen: 'marketing/result' },
  ].map((k) => ({ ...k, done: k.better === 'more' ? k.fact >= k.plan : k.fact <= k.plan }));
}

// lag: во сколько раз показатель хуже плана (0, если план выполнен)
const lag = (k) => (k.done ? 0 : Math.min(1e6, k.better === 'more' ? k.plan / Math.max(k.fact, 1e-9) : k.fact / k.plan));
const teamScreen = (db) => ({ kpi: kpi(db).map((k) => ({ ...k, lag: lag(k) })), roles: team.roles, rules: team.rules });
const money = (db) => ({ asOf: asOfDate(db), cash: cashNow(db), forecast: forecast(db), receivables: receivables(db), suggest: suggestPlan(db) });

module.exports = { urgent, asOfDate, period, profit, cashNow, receivables, forecast, stock, channels, leads, splitPayments, suggestPlan, whatIf, audit, plan, money, sales, lead, tasks, clients, marketing, service, team: teamScreen, STAGES };

},
'./seed.js': (module, require, process, __dirname, fetch) => {
// Вымышленная оптовая компания: 12 полных месяцев и текущий месяц до asOf.
// Генератор случайных чисел с постоянным зерном: набор повторяется.
const { addDays, diffDays, monthStart } = require('./dates');
const metrics = require('./metrics');
const team = require('./team.json');

const CASH_NOW = 23_600_000;   // остаток на счетах на дату демо
const GAP_DEPTH = 6_200_000;   // глубина заложенного кассового разрыва
const GAP_DAY = 33;            // через сколько дней крупная оплата поставщику

// delivery: доля доставки в выручке. Упаковка объёмная, поэтому доставка съедает её наценку.
const CATEGORIES = [
  { name: 'Посуда', delivery: 0.035, items: [['Набор кастрюль, 6 предметов', 14200, 20900, 12], ['Сковорода 26 см', 4100, 6100, 24], ['Сервиз чайный, 12 предметов', 8900, 13100, 14], ['Контейнер стеклянный', 1250, 1850, 70], ['Набор ножей', 5600, 8200, 18]] },
  { name: 'Текстиль', delivery: 0.03, items: [['Комплект постельного белья', 7800, 11000, 20], ['Полотенце махровое', 1450, 2050, 80], ['Плед 150×200', 4300, 6100, 24], ['Скатерть', 2100, 2950, 40]] },
  { name: 'Хозтовары', delivery: 0.04, items: [['Швабра с отжимом', 4900, 6500, 24], ['Ведро 12 л', 900, 1190, 90], ['Сушилка для белья', 6200, 8250, 14], ['Набор губок, 10 шт.', 380, 510, 260], ['Перчатки, 12 пар', 1650, 2180, 60]] },
  { name: 'Бытовая химия', delivery: 0.04, items: [['Средство для посуды 5 л', 1900, 2440, 60], ['Порошок стиральный 6 кг', 3700, 4720, 36], ['Чистящий гель 1 л', 720, 930, 140], ['Мыло жидкое 5 л', 1600, 2060, 60]] },
  { name: 'Упаковка', delivery: 0.145, items: [['Короб картонный, 50 шт.', 8200, 9500, 20], ['Плёнка пищевая, 6 рулонов', 3900, 4550, 40], ['Стаканы бумажные, 1000 шт.', 13200, 15300, 12], ['Пакеты, 1000 шт.', 6100, 7100, 26]] },
  { name: 'Подарки и декор', delivery: 0.03, items: [['Свеча ароматическая', 1300, 1950, 60], ['Рамка для фото', 1100, 1650, 60], ['Набор ваз', 7400, 10900, 14, 'dead'], ['Часы настенные', 5200, 7700, 16, 'dead'], ['Статуэтка интерьерная', 3900, 5900, 20, 'dead'], ['Набор для пикника', 9800, 14300, 10, 'dead']] },
];
const HOT = new Set(['Набор губок, 10 шт.', 'Сковорода 26 см', 'Полотенце махровое', 'Порошок стиральный 6 кг', 'Контейнер стеклянный']); // закупаются впритык

const CITIES = ['Алматы', 'Астана', 'Шымкент', 'Караганда', 'Актобе', 'Тараз', 'Павлодар', 'Костанай'];
const NAMES = ['Дом 1', 'Уют 2', 'Хозяйка 3', 'Быт 4', 'Лавка 5', 'Мебель 6', 'Кухня 7', 'Маркет 8', 'Базар 9', 'Склад 10', 'Порядок 11', 'Очаг 12', 'Мастер 13', 'Сервис 14', 'Отель 15', 'Кафе 16', 'Столовая 17', 'Подарки 18', 'Ремонт 19', 'Чистота 20', 'Полка 21', 'Витрина 22'];
const LATE = new Set([3, 9, 16]);     // номера клиентов, которые платят с большой задержкой
const CONTACTS = ['Айгерим', 'Данияр', 'Елена', 'Ерлан', 'Жанна', 'Марат', 'Ольга', 'Руслан', 'Сауле', 'Тимур'];
const CHANNELS = [ // расход в месяц, доля заявок, выигранных сделок в месяц
  { name: 'Instagram', spend: 150_000, share: 0.33, wins: 3 },
  { name: 'Google', spend: 130_000, share: 0.2, wins: 2 },
  { name: '2ГИС', spend: 60_000, share: 0.13, wins: 1 },
  { name: 'Блогеры', spend: 210_000, share: 0.22, wins: 0.34 },
  { name: 'Рекомендации', spend: 0, share: 0.12, wins: 2 },
];
const LEADS_PER_MONTH = 46;

function rng(seedValue) {
  let a = seedValue;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seed(db, asOf) {
  const rnd = rng(20260);
  const between = (a, b) => a + rnd() * (b - a);
  const int = (a, b) => Math.floor(between(a, b + 1));
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const round = (n, step = 1) => Math.round(n / step) * step;
  const insert = (table, cols) => {
    const st = db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${cols.split(',').map(() => '?').join(',')})`);
    return (...v) => Number(st.run(...v).lastInsertRowid);
  };

  // Месяцы: 12 полных и текущий
  const months = Array.from({ length: 13 }, (_, i) => {
    const start = monthStart(asOf, i - 12);
    const full = diffDays(monthStart(start, 1), start);
    return { start, days: i === 12 ? diffDays(asOf, start) + 1 : full, full };
  });

  // Справочники
  const products = [];
  const addCategory = insert('categories', 'id,name');
  CATEGORIES.forEach((c, ci) => {
    addCategory(ci + 1, c.name);
    for (const [name, cost, price, qty, dead] of c.items) {
      products.push({ id: products.length + 1, categoryId: ci + 1, name, cost, price, qty, dead: !!dead, delivery: c.delivery, demand: Array(13).fill(0) });
    }
  });
  const addManager = insert('managers', 'id,name');
  ['Асель', 'Нурлан', 'Виктория'].forEach((n, i) => addManager(i + 1, n));
  const addCustomer = insert('customers', 'id,name,city,terms_days');
  const customers = NAMES.map((name, i) => {
    const c = { id: i + 1, name: `«${name}»`, city: CITIES[i % CITIES.length], terms: pick([14, 14, 21, 30]), size: between(0.7, 1.5), discount: between(0, 0.05), delay: LATE.has(i) ? 48 : int(0, 9) };
    addCustomer(c.id, c.name, c.city, c.terms);
    return c;
  });

  // Продажи
  const addSale = insert('sales', 'date,customer_id,manager_id,due_date,paid_date');
  const addLine = insert('sale_lines', 'sale_id,product_id,qty,amount,cost,delivery');
  const sales = [];
  const lines = [];
  months.forEach((m, mi) => {
    const count = Math.round((between(44, 50) + mi * 0.4) * m.days / m.full);
    for (let i = 0; i < count; i++) {
      const c = pick(customers);
      const date = addDays(m.start, int(0, m.days - 1));
      const due = addDays(date, c.terms);
      const paid = addDays(due, c.delay + int(-3, 6));
      const s = { month: mi, date, customer: c, manager: int(1, 3), amount: 0, packaging: false };
      s.id = addSale(date, c.id, s.manager, due, paid <= asOf ? paid : null);
      const available = products.filter((p) => !p.dead || mi < 5);
      const chosen = new Set();
      while (chosen.size < int(2, 4)) chosen.add(pick(available));
      for (const p of chosen) {
        const qty = Math.max(1, Math.round(p.qty * c.size * between(0.85, 2)));
        const amount = round(qty * p.price * (1 - c.discount), 10);
        lines.push([s.id, p.id, qty, amount, qty * p.cost, round(amount * p.delivery)]);
        p.demand[mi] += qty;
        s.amount += amount;
        if (p.categoryId === 5) s.packaging = true;
      }
      sales.push(s);
    }
  });

  // Закупки: в начале месяца под спрос плюс запас. Зависший товар куплен один раз и с избытком.
  const addProduct = insert('products', 'id,category_id,name,cost,price,opening_qty');
  const addPurchase = insert('purchases', 'date,product_id,qty,amount,pay_date');
  for (const p of products) {
    const average = p.demand.slice(0, 12).reduce((a, b) => a + b, 0) / 12;
    const reserve = Math.round(average * (HOT.has(p.name) ? 0.15 : 1.1));
    let stock = p.dead ? Math.round(p.demand.reduce((a, b) => a + b, 0) + 3_900_000 / p.cost) : reserve;
    addProduct(p.id, p.categoryId, p.name, p.cost, p.price, stock);
    months.forEach((m, mi) => {
      const need = p.dead ? 0 : p.demand[mi] + reserve - stock;
      if (need > 0) {
        addPurchase(m.start, p.id, need, need * p.cost, addDays(m.start, 10 + (p.id * 7) % 25)); // у поставщиков разные отсрочки
        stock += need;
      }
      stock -= p.demand[mi];
    });
  }
  lines.forEach((l) => addLine(...l));

  // Расходы и выплаты собственнику
  const addExpense = insert('expenses', 'date,kind,amount,channel');
  const addDraw = insert('owner_draws', 'date,amount');
  months.forEach((m, mi) => {
    const on = (day, fn) => { const d = addDays(m.start, day - 1); if (d <= asOf) fn(d); };
    on(3, (d) => CHANNELS.forEach((c) => c.spend && addExpense(d, 'Реклама', c.spend, c.name)));
    on(5, (d) => addExpense(d, 'Аренда склада и офиса', 900_000, null));
    on(15, (d) => addExpense(d, 'Связь, сервисы, прочее', 250_000 + int(-3, 3) * 10_000, null));
    on(20, (d) => addDraw(d, 500_000));
    on(25, (d) => addExpense(d, 'Налоги (условно 3%)', round(sales.filter((s) => s.month === mi).reduce((a, s) => a + s.amount, 0) * 0.03), null));
    on(28, (d) => addExpense(d, 'Зарплата', 2_900_000, null));
  });

  // Возвраты и претензии: прямые затраты на повторную доставку и компенсации
  const addTicket = insert('tickets', 'date,sale_id,reason,cost');
  for (const s of sales) {
    if (rnd() > 0.15) continue;
    const date = addDays(s.date, int(1, 6));
    if (date > asOf) continue;
    const reason = rnd() < 0.58 ? 'Ошибка отгрузки' : pick(['Брак', 'Опоздание доставки', 'Передумал клиент']);
    const cost = round(between(18_000, 62_000), 100);
    addTicket(date, s.id, reason, cost);
    addExpense(date, 'Возвраты и претензии', cost, null);
  }

  // Заявки. Выигранные связаны с реальными продажами, без упаковки: чтобы её убыток не попал в аудит дважды.
  const addLead = insert('leads', 'created,channel,company,contact,phone,city,interest,amount,manager_id,response_hours,stage,sale_id');
  const response = () => round(rnd() < 0.7 ? between(0.2, 5) : between(6, 40), 0.1);
  let phone = 0;
  const lead = (date, channel, company, city, amount, manager, hours, stage, saleId) => {
    phone += 1;
    addLead(date, channel, company, pick(CONTACTS), `+7 700 000-${String(Math.floor(phone / 100)).padStart(2, '0')}-${String(phone % 100).padStart(2, '0')}`, city, pick(CATEGORIES).name, amount, manager, hours, stage, saleId);
  };
  months.forEach((m, mi) => {
    const part = m.days / m.full;
    const pool = sales.filter((s) => s.month === mi && !s.packaging);
    let won = 0;
    for (const c of CHANNELS) {
      const wins = c.wins < 1 ? (mi % 3 === 0 && mi < 12 ? 1 : 0) : Math.round(c.wins * part);
      for (let i = 0; i < wins && pool.length; i++) {
        if (c.name === 'Блогеры') pool.sort((a, b) => a.amount - b.amount);
        const s = pool.splice(c.name === 'Блогеры' ? 0 : int(0, pool.length - 1), 1)[0];
        lead(s.date, c.name, s.customer.name, s.customer.city, s.amount, s.manager, response(), 'won', s.id);
        won += 1;
      }
    }
    for (let i = Math.round(LEADS_PER_MONTH * part) - won; i > 0; i--) {
      let r = rnd();
      const channel = (CHANNELS.find((c) => (r -= c.share) < 0) || CHANNELS[0]).name;
      const date = addDays(m.start, int(0, m.days - 1));
      const age = diffDays(asOf, date);
      const missed = rnd() < 0.16;
      const stage = missed ? 'new' : age <= 25 ? pick(['work', 'work', 'offer', 'payment', 'lost']) : 'lost';
      lead(date, channel, `«Магазин ${100 + phone}»`, pick(CITIES), round(between(250_000, 1_400_000), 10_000), int(1, 3), missed ? null : response(), stage, null);
    }
  });

  // Оценки клиентов и проверенные звонки: у третьего менеджера слабее последние пункты чек-листа
  const addRating = insert('ratings', 'date,sale_id,score');
  for (const s of sales) {
    const date = addDays(s.date, 7);
    if (date <= asOf && rnd() < 0.4) addRating(date, s.id, rnd() < 0.72 ? int(4, 5) : int(1, 4));
  }
  const addCheck = insert('call_checks', 'date,manager_id,item,passed');
  const chance = [0.95, 0.88, 0.8, 0.34, 0.58, 0.5];
  for (let i = 0; i < 90; i++) {
    const manager = 1 + (i % 3);
    const date = addDays(asOf, -int(1, 60));
    team.calls.forEach((_, item) => addCheck(date, manager, item, rnd() < chance[item] + (manager === 1 ? 0.12 : manager === 3 ? -0.14 : 0) ? 1 : 0));
  }

  // Деньги: начальный остаток подобран под CASH_NOW, крупная оплата под глубину разрыва
  const setMeta = insert('meta', 'key,value');
  setMeta('as_of', asOf);
  setMeta('opening_cash', '0');
  db.prepare("UPDATE meta SET value = ? WHERE key = 'opening_cash'").run(String(CASH_NOW - metrics.cashNow(db)));
  const before = metrics.forecast(db).days[GAP_DAY - 1].balance;
  insert('planned_payments', 'date,amount,note')(addDays(asOf, GAP_DAY), round(before + GAP_DEPTH, 100_000), 'Предоплата за крупную партию');

  // Действия по открытым сделкам. В конце, чтобы не сдвинуть случайные числа остальных данных
  const addActivity = insert('activities', 'lead_id,kind,date,due,text,done');
  const PLANS = { work: [['call', 'Уточнить объём и срок'], ['meeting', 'Показать образцы'], ['task', 'Подобрать товар под запрос']], offer: [['call', 'Обсудить предложение'], ['task', 'Отправить обновлённый прайс']], payment: [['call', 'Напомнить об оплате'], ['task', 'Выставить счёт']] };
  for (const l of db.prepare("SELECT id, created, stage FROM leads WHERE stage IN ('work', 'offer', 'payment') AND created > ? ORDER BY id").all(addDays(asOf, -30))) {
    const next = l.created < asOf ? addDays(l.created, 1) : asOf;
    addActivity(l.id, 'call', l.created, `${next}T11:00`, 'Первый звонок: узнать товар, объём и город', 1);
    if (rnd() < 0.15) continue; // сделка без следующего шага: это видно на доске
    const [kind, text] = pick(PLANS[l.stage]);
    addActivity(l.id, kind, next, `${addDays(asOf, int(-2, 5))}T${String(int(9, 17)).padStart(2, '0')}:${pick(['00', '30'])}`, text, 0);
  }
}

module.exports = { seed };

},
'./server.js': (module, require, process, __dirname, fetch) => {
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { open, reset } = require('./db');
const metrics = require('./metrics');
const config = require('./config.json');
const { diffDays } = require('./dates');
const createAutomation = require('./automation');
const { savePlan } = require('./decisions');
const { answer } = require('./answers');

const PORT = Number(process.env.PORT || 8090);
const HOST = process.env.HOST || '127.0.0.1'; // входа по паролю нет, поэтому только этот компьютер
const db = open(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'demo.db'));

const automation = createAutomation(db);

const PUBLIC = path.join(__dirname, 'public');
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/office.js': ['office.js', 'text/javascript'] };
for (const f of ['latin', 'latin-ext', 'cyrillic']) FILES[`/fonts/inter-${f}.woff2`] = [`fonts/inter-${f}.woff2`, 'font/woff2'];

const API = {
  config: () => ({ ...config, asOf: metrics.asOfDate(db) }),
  audit: () => metrics.audit(db),
  plan: () => metrics.plan(db),
  profit: () => metrics.profit(db),
  money: () => metrics.money(db),
  sales: () => metrics.sales(db),
  tasks: () => metrics.tasks(db),
  clients: () => metrics.clients(db),
  stock: () => metrics.stock(db),
  marketing: () => metrics.marketing(db),
  service: () => metrics.service(db),
  team: () => metrics.team(db),
  automation: () => automation.screen(),
  offer: () => config.offer,
};

// Таблицы для Excel: заголовки и строки
const groupTable = (first, rows) => [[first, 'Выручка', 'Себестоимость', 'Доставка', 'Прибыль до общих расходов'], ...rows.map((r) => [r.name, r.revenue, r.cost, r.delivery, r.contribution])];
const TABLES = {
  categories: () => groupTable('Категория', metrics.profit(db).categories),
  customers: () => groupTable('Клиент', metrics.profit(db).customers),
  forecast: () => [['Неделя с', 'по', 'Поступит', 'Уйдёт', 'Остаток'], ...metrics.forecast(db).weeks.map((w) => [w.from, w.to, w.income, w.outcome, w.balance])],
  debts: () => [['Клиент', 'Город', 'Всего должен', 'Просрочено', 'Дней просрочки'], ...metrics.receivables(db).customers.map((c) => [c.customer, c.city, c.total, c.overdue, c.maxDays])],
};

Object.assign(TABLES, {
  missed: () => [['Дата', 'Компания', 'Контакт', 'Телефон', 'Город', 'Источник', 'Сумма', 'Ждёт дней'], ...metrics.sales(db).missed.map((l) => [l.created, l.company, l.contact, l.phone, l.city, l.channel, l.amount, l.days])],
  stock: () => [['Товар', 'Категория', 'Остаток, шт.', 'Закупочная цена', 'Сумма', 'Хватит на дней', 'Дней без продаж'], ...metrics.stock(db).items.map((p) => [p.name, p.category, p.qty, p.cost, p.value, p.daysLeft ?? '', p.idleDays])],
  order: () => [['Товар', 'Остаток, шт.', 'Хватит на дней', 'Заказать, шт.', 'Сумма'], ...metrics.stock(db).order.map((p) => [p.name, p.qty, p.daysLeft, p.order, p.orderAmount])],
  channels: () => [['Канал', 'Расход', 'Заявки', 'Купили', 'Прибыль с продаж', 'Результат'], ...metrics.marketing(db).channels.map((c) => [c.name, c.spend, c.leads, c.won, c.contribution, c.result])],
  errors: () => [['Дата', 'Клиент', 'Город', 'Затраты'], ...metrics.service(db).errors.map((e) => [e.date, e.customer, e.city, e.cost])],
});

// CRM: проверяем всё, что приходит из браузера
class BadRequest extends Error {}
const text = (v, name, required) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new BadRequest(`Заполните поле «${name}»`);
  if (s.length > 500) throw new BadRequest(`Поле «${name}» длиннее 500 символов`);
  return s;
};
function leadFields(b) {
  const amount = Number(b.amount);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new BadRequest('Сумма должна быть целым числом');
  if (!db.prepare('SELECT 1 FROM managers WHERE id = ?').get(Number(b.manager_id))) throw new BadRequest('Выберите менеджера');
  return [text(b.company, 'Компания', true), text(b.contact, 'Контакт'), text(b.phone, 'Телефон'), text(b.city, 'Город'), text(b.interest, 'Интерес'), text(b.channel, 'Источник', true), amount, Number(b.manager_id)];
}
function createLead(b) {
  const r = db.prepare("INSERT INTO leads (company, contact, phone, city, interest, channel, amount, manager_id, created, stage) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'new')").run(...leadFields(b), metrics.asOfDate(db));
  const id = Number(r.lastInsertRowid);
  const note = text(b.note, 'Заметка');
  if (note) addNote(id, note);
  return metrics.lead(db, id);
}
const addNote = (id, note) => db.prepare('INSERT INTO lead_notes (lead_id, date, text) VALUES (?, ?, ?)').run(id, metrics.asOfDate(db), note);
function updateLead(id, b) {
  const old = metrics.lead(db, id);
  if (!old) return null;
  const next = { ...old, ...b };
  if (!Object.hasOwn(metrics.STAGES, next.stage)) throw new BadRequest('Неизвестный этап');
  const fields = leadFields(next);
  const note = text(b.note, 'Заметка');
  // Заявку сдвинули с «Новой»: значит, на неё ответили
  const hours = old.response_hours ?? (next.stage === 'new' ? null : Math.max(0.5, diffDays(metrics.asOfDate(db), old.created) * 24));
  db.prepare('UPDATE leads SET company = ?, contact = ?, phone = ?, city = ?, interest = ?, channel = ?, amount = ?, manager_id = ?, stage = ?, response_hours = ? WHERE id = ?').run(...fields, next.stage, hours, id);
  if (next.stage !== old.stage) {
    const reason = next.stage === 'lost' ? text(b.reason, 'Причина отказа') : '';
    db.prepare("INSERT INTO activities (lead_id, kind, date, text, done) VALUES (?, 'change', ?, ?, 1)").run(id, metrics.asOfDate(db), `${metrics.STAGES[old.stage]} → ${metrics.STAGES[next.stage]}${reason ? `. Причина: ${reason}` : ''}`);
  }
  if (note) addNote(id, note);
  return metrics.lead(db, id);
}
function addActivity(id, b) {
  if (!metrics.lead(db, id)) return null;
  if (!['call', 'meeting', 'task'].includes(b.kind)) throw new BadRequest('Неизвестный вид действия');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.due) || Number.isNaN(Date.parse(b.due))) throw new BadRequest('Укажите дату и время');
  db.prepare('INSERT INTO activities (lead_id, kind, date, due, text) VALUES (?, ?, ?, ?, ?)').run(id, b.kind, metrics.asOfDate(db), b.due, text(b.text, 'Что сделать', true));
  return metrics.lead(db, id);
}
function paymentPlan(b) {
  const pick = (v, list, name) => { if (!list.includes(v)) throw new BadRequest(`Недопустимое значение: ${name}`); return v; };
  return { shift: pick(b.shift, [0, 7, 14, 21, 28], 'перенос'), parts: pick(b.parts, [1, 2, 3, 4], 'число частей'), interval: pick(b.interval, [7, 14, 21], 'интервал'), collect: b.collect === true };
}
async function readBody(req) {
  let s = '';
  for await (const part of req) {
    s += part;
    if (s.length > 20_000) throw new BadRequest('Слишком большой запрос');
  }
  try {
    const b = JSON.parse(s);
    if (b && typeof b === 'object' && !Array.isArray(b)) return b;
  } catch { /* ниже общая ошибка */ }
  throw new BadRequest('Ожидается JSON');
}

const cell = (v) => {
  if (typeof v === 'number') return String(v).replace('.', ',');
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v; // Excel не должен принять текст за формулу
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const csv = (rows) => '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n');

function send(res, status, type, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
}
const json = (res, status, data) => send(res, status, 'application/json', JSON.stringify(data));

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const leadId = /^\/api\/leads\/(\d+)$/.exec(pathname)?.[1];
    if (req.method !== 'GET') {
      // Свой заголовок не даст чужому сайту менять демо из браузера
      if (req.headers['x-demo'] !== '1') return json(res, 403, { error: 'Нет заголовка x-demo' });
      if (req.method === 'POST' && pathname === '/api/reset') {
        reset(db);
        automation.clear();
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && pathname === '/api/leads') {
        const created = createLead(await readBody(req));
        // Заявку создал человек: пусть сценарий её оценит. Свои заявки n8n помечает, чтобы не было круга.
        if (req.headers['x-source'] !== 'n8n') automation.run('lead', created).catch(() => {});
        return json(res, 201, created);
      }
      if (req.method === 'POST' && pathname === '/api/office') return json(res, 200, automation.setStatus(await readBody(req)));
      if (req.method === 'POST' && pathname === '/api/messages') return json(res, 201, automation.addMessage(await readBody(req)));
      if (req.method === 'POST' && pathname === '/api/whatif') return json(res, 200, metrics.whatIf(db, paymentPlan(await readBody(req))));
      if (req.method === 'POST' && pathname === '/api/payments') {
        savePlan(db, paymentPlan(await readBody(req)));
        db.prepare("DELETE FROM decisions WHERE kind = 'cash' AND status = 'pending'").run(); // вопрос уже решён вручную
        return json(res, 200, { ok: true });
      }
      if (req.method === 'POST' && pathname === '/api/ask') {
        const b = await readBody(req);
        const a = answer(db, b.id, b.question);
        return a ? json(res, 200, a) : json(res, 404, { error: 'Такого вопроса нет' });
      }
      const activityLead = /^\/api\/leads\/(\d+)\/activities$/.exec(pathname)?.[1];
      if (req.method === 'POST' && activityLead) {
        const saved = addActivity(Number(activityLead), await readBody(req));
        return saved ? json(res, 201, saved) : json(res, 404, { error: 'Заявка не найдена' });
      }
      const activityId = /^\/api\/activities\/(\d+)$/.exec(pathname)?.[1];
      if (req.method === 'PATCH' && activityId) {
        const { changes } = db.prepare("UPDATE activities SET done = ? WHERE id = ? AND kind != 'change'").run((await readBody(req)).done === true ? 1 : 0, Number(activityId));
        return changes ? json(res, 200, { ok: true }) : json(res, 404, { error: 'Действие не найдено' });
      }
      const decisionId = /^\/api\/decisions\/(\d+)$/.exec(pathname)?.[1];
      if (req.method === 'POST' && decisionId) {
        const d = automation.decide(Number(decisionId), (await readBody(req)).approve === true);
        return d ? json(res, 200, d) : json(res, 404, { error: 'Это решение уже принято' });
      }
      const runId = /^\/api\/run\/(\w+)$/.exec(pathname)?.[1];
      if (req.method === 'POST' && runId) {
        try {
          await automation.run(runId);
          return json(res, 202, { ok: true });
        } catch (e) {
          return json(res, 502, { error: e.message });
        }
      }
      if (req.method === 'PATCH' && leadId) {
        const updated = updateLead(Number(leadId), await readBody(req));
        return updated ? json(res, 200, updated) : json(res, 404, { error: 'Заявка не найдена' });
      }
      return json(res, 405, { error: 'Метод не поддерживается' });
    }
    if (leadId) {
      const found = metrics.lead(db, Number(leadId));
      return found ? json(res, 200, found) : json(res, 404, { error: 'Заявка не найдена' });
    }
    if (Object.hasOwn(FILES, pathname)) {
      const [file, type] = FILES[pathname];
      return send(res, 200, type, fs.readFileSync(path.join(PUBLIC, file)));
    }
    const [, kind, name] = pathname.split('/');
    if (kind === 'api' && Object.hasOwn(API, name)) return json(res, 200, await API[name]());
    if (kind === 'csv' && Object.hasOwn(TABLES, name)) return send(res, 200, 'text/csv', csv(TABLES[name]()), { 'Content-Disposition': `attachment; filename="${name}.csv"` });
    return json(res, 404, { error: 'Не найдено' });
  } catch (e) {
    if (e instanceof BadRequest) return json(res, 400, { error: e.message });
    console.error(e);
    json(res, 500, { error: 'Ошибка сервера, подробности в окне запуска' });
  }
});

server.listen(PORT, HOST, () => console.log(`Демо открыто: http://localhost:${PORT}`));

},
'./team.json': (module, require, process, __dirname, fetch) => {
module.exports = {
  "roles": [
    { "role": "Собственник", "does": "Утверждает цели и крупные платежи, раз в неделю смотрит дашборд", "result": "Чистая прибыль" },
    { "role": "Руководитель продаж", "does": "Распределяет заявки, проверяет сделки и звонки", "result": "Заявки без ответа, конверсия" },
    { "role": "Менеджер по продажам", "does": "Отвечает клиентам, ведёт сделку до оплаты", "result": "Время ответа, качество звонков" },
    { "role": "Бухгалтер", "does": "Ведёт платежи, напоминает клиентам об оплате", "result": "Просроченные долги" },
    { "role": "Заведующий складом", "does": "Собирает и сверяет заказы, следит за остатками", "result": "Ошибки отгрузки, зависший товар" },
    { "role": "Маркетолог", "does": "Ведёт рекламу, отключает каналы без окупаемости", "result": "Окупаемость рекламы" }
  ],
  "rules": [
    { "title": "Обработка новой заявки", "owner": "Менеджер по продажам", "steps": ["Ответить в течение 30 минут в рабочее время", "Узнать товар, объём, город и срок", "Записать ответы в карточку CRM", "Отправить предложение в тот же день", "Поставить дату следующего контакта"] },
    { "title": "Сборка и отгрузка заказа", "owner": "Заведующий складом", "steps": ["Распечатать лист сборки из заказа", "Собрать товар и отметить каждую позицию", "Второй сотрудник сверяет количество", "Сфотографировать заказ перед отправкой", "Подписать лист и передать водителю"] },
    { "title": "Работа с долгами", "owner": "Бухгалтер", "steps": ["За 3 дня до срока напомнить клиенту", "В день срока проверить оплату", "На 3-й день просрочки позвонить", "На 10-й день остановить отгрузки в долг", "На 30-й день передать собственнику"] }
  ],
  "calls": ["Представился и назвал компанию", "Выяснил товар и объём", "Уточнил срок и город", "Предложил сопутствующий товар", "Договорился о следующем шаге", "Записал итог в CRM"]
}

}
};
// Сервер демо внутри браузера: для GitHub Pages, где нет Node и n8n.
// Код из app/ не меняется, здесь только замены для модулей Node. MODULES подставляет build.js.
(() => {
  let handler;
  const ready = initSqlJs({ locateFile: (f) => `sqljs/${f}` }).then((SQL) => {
    // Та часть node:sqlite, которой пользуется app/
    class DatabaseSync {
      constructor() { this.db = new SQL.Database(); this.cache = new Map(); }
      exec(sql) { this.db.exec(sql); }
      prepare(sql) {
        const { db, cache } = this;
        if (!cache.has(sql)) cache.set(sql, db.prepare(sql));
        const s = cache.get(sql);
        const all = (args) => {
          const rows = [];
          try {
            s.bind(args);
            while (s.step()) rows.push(s.getAsObject());
          } finally { s.reset(); }
          return rows;
        };
        return {
          all: (...args) => all(args),
          get: (...args) => all(args)[0],
          run: (...args) => {
            all(args);
            return { changes: db.getRowsModified(), lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0] };
          },
        };
      }
    }
    const node = {
      'node:sqlite': { DatabaseSync },
      'node:fs': {},
      'node:path': { join: (...p) => p.join('/') },
      'node:http': { createServer: (h) => { handler = h; return { listen() {} }; } },
    };
    const loaded = {};
    const load = (name) => {
      if (node[name]) return node[name];
      const id = name.endsWith('.json') ? name : `${name}.js`;
      if (!loaded[id]) {
        loaded[id] = { exports: {} };
        MODULES[id](loaded[id], load, { env: { DB_FILE: ':memory:' } }, '', () => Promise.reject(new Error('n8n здесь нет')));
      }
      return loaded[id].exports;
    };
    load('./server');
  });

  async function call(url, { method = 'GET', headers = {}, body = '' } = {}) {
    await ready;
    let status, type;
    return new Promise((done, fail) => {
      const req = { url, method, headers, async* [Symbol.asyncIterator]() { yield body; } };
      const res = {
        writeHead(s, h) { status = s; type = h['Content-Type']; },
        end(text) { done(new Response(text, { status, headers: { 'Content-Type': type } })); },
      };
      handler(req, res).catch(fail);
    });
  }
  const real = window.fetch.bind(window);
  window.fetch = (url, options) => (String(url).startsWith('/api/') ? call(url, options) : real(url, options));

  // Файлы для Excel
  document.addEventListener('click', async (e) => {
    const link = e.target.closest('a[href^="/csv/"]');
    if (!link) return;
    e.preventDefault();
    const url = link.getAttribute('href');
    const bytes = await (await call(url)).arrayBuffer();
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([bytes], { type: 'text/csv' })), download: `${url.split('/').pop()}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
})();
