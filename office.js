// Виртуальный офис: изометрическая комната, нарисованная кодом (SVG).
// Office.update(svg, agents, отдел) сообщает, кто чем занят. Сотрудники сами доходят до места и обходят мебель.
const Office = (() => {
  const W = 1100, H = 700, SIZE = 9, WALL = 2.7;
  const at = (x, y, z = 0) => [W / 2 + (x - y) * 56, 152 + (x + y) * 29 - z * 52];
  const pts = (list) => list.map((p) => at(...p).map((n) => n.toFixed(1)).join(',')).join(' ');
  const poly = (list, fill, extra = '') => `<polygon points="${pts(list)}" fill="${fill}" ${extra}/>`;

  // Коробка: верх, левая передняя и правая передняя грани
  const box = (x, y, z, w, d, h, [top, left, right]) =>
    poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], left)
    + poly([[x + w, y + d, z], [x + w, y, z], [x + w, y, z + h], [x + w, y + d, z + h]], right)
    + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], top);
  const shadow = (x, y, rx, ry = rx * 0.5) => { const [a, b] = at(x, y); return `<ellipse cx="${a}" cy="${b}" rx="${rx}" ry="${ry}" fill="#000" opacity=".16"/>`; };

  const WOOD = ['#d9a066', '#b87f48', '#a06c3b'], DARK = ['#46536a', '#2b3547', '#222b3b'], STEEL = ['#5b6880', '#364156', '#2b3548'];
  const BOOKS = ['#6aa58c', '#d8b25a', '#7b8fc4', '#c97b63', '#9fb8c9'];
  const COLORS = [['#f2f4f7', '#c9d1dc'], ['#e59a6c', '#bd7347'], ['#a8b88f', '#7d8d66'], ['#b6a3e6', '#8b76c4'], ['#7cc4bd', '#4f9790']];
  const STATUS = { running: ['#16a34a', 'Работает'], waiting: ['#d97706', 'Ждёт решения'], idle: ['#64748b', 'Отдыхает'], error: ['#dc2626', 'Ошибка'] };

  const DESKS = [[1, 0.9], [1, 3.5], [1, 6.1], [4.1, 0.9], [4.1, 3.5]];
  const SEAT = DESKS.map(([x, y]) => ({ x: x + 1.5, y: y + 0.9, via: [x + 2.15, y + 0.9] }));
  // Где отдыхают: via — точка, с которой садятся
  const SPOTS = [
    { x: 7.05, y: 6.35, sofa: true, via: [7.85, 6.35] }, { x: 7.05, y: 7.35, sofa: true, via: [7.85, 7.35] },
    { x: 1.4, y: 8.4 }, { x: 6.9, y: 1.05 }, { x: 4.3, y: 7.3 }, { x: 5.7, y: 0.65 }, { x: 7.5, y: 3.7 }, { x: 5.2, y: 6 },
  ];

  function room() {
    let s = poly([[0, 0, 0], [SIZE, 0, 0], [SIZE, SIZE, 0], [0, SIZE, 0]], 'url(#floor)');
    for (let i = 1; i < 12; i++) { // доски пола
      const k = (i * SIZE) / 12;
      s += `<polyline points="${pts([[k, 0], [k, SIZE]])}" class="plank"/>`;
      for (let j = 0; j < 3; j++) { const y = ((i % 3) + j * 3 + 0.8); if (y < SIZE) s += `<polyline points="${pts([[k, y], [k + SIZE / 12, y]])}" class="plank"/>`; }
    }
    // Стены, их толщина и плинтус
    s += poly([[0, 0, 0], [0, SIZE, 0], [0, SIZE, WALL], [0, 0, WALL]], 'url(#wallL)') + poly([[0, 0, 0], [SIZE, 0, 0], [SIZE, 0, WALL], [0, 0, WALL]], 'url(#wallR)');
    s += poly([[0, SIZE, WALL], [0, 0, WALL], [SIZE, 0, WALL], [SIZE, -0.16, WALL], [-0.16, -0.16, WALL], [-0.16, SIZE, WALL]], '#5d6b83');
    s += poly([[0, 0, 0], [0, SIZE, 0], [0, SIZE, 0.14], [0, 0, 0.14]], '#222c3d') + poly([[0, 0, 0], [SIZE, 0, 0], [SIZE, 0, 0.14], [0, 0, 0.14]], '#1c2534');
    // Край пола
    s += poly([[0, SIZE, 0], [SIZE, SIZE, 0], [SIZE, SIZE, -0.16], [0, SIZE, -0.16]], '#7c5530') + poly([[SIZE, SIZE, 0], [SIZE, 0, 0], [SIZE, 0, -0.16], [SIZE, SIZE, -0.16]], '#6a4728');
    // Окна на левой стене и свет от них
    for (const y of [1.9, 4.9]) {
      s += poly([[0, y - 0.08, 0.92], [0, y + 1.78, 0.92], [0, y + 1.78, 2.28], [0, y - 0.08, 2.28]], '#d9a066') + poly([[0, y, 1], [0, y + 1.7, 1], [0, y + 1.7, 2.2], [0, y, 2.2]], 'url(#sky)', 'class="glass"');
      s += `<polyline points="${pts([[0, y + 0.85, 1], [0, y + 0.85, 2.2]])}" stroke="#d9a066" stroke-width="4"/><polyline points="${pts([[0, y, 1.6], [0, y + 1.7, 1.6]])}" stroke="#d9a066" stroke-width="4"/>`;
      s += poly([[0.5, y + 0.2, 0], [0.5, y + 1.9, 0], [3, y + 2.3, 0], [3, y + 0.6, 0]], '#fff6d8', 'class="sun"');
    }
    // Дверь, доска с графиком
    s += poly([[1.5, 0, 0], [2.7, 0, 0], [2.7, 0, 2.2], [1.5, 0, 2.2]], '#c48a52') + poly([[1.62, 0, 0], [2.58, 0, 0], [2.58, 0, 2.08], [1.62, 0, 2.08]], '#2b3547') + `<circle cx="${at(2.42, 0, 1)[0]}" cy="${at(2.42, 0, 1)[1]}" r="3" fill="#e8c07d"/>`;
    s += poly([[3.4, 0, 0.95], [5.5, 0, 0.95], [5.5, 0, 2.15], [3.4, 0, 2.15]], '#c3ccd8') + poly([[3.47, 0, 1.02], [5.43, 0, 1.02], [5.43, 0, 2.08], [3.47, 0, 2.08]], '#f8fafc');
    [0.3, 0.45, 0.38, 0.62, 0.8].forEach((h, i) => { const x = 3.7 + i * 0.3; s += poly([[x, 0, 1.12], [x + 0.18, 0, 1.12], [x + 0.18, 0, 1.12 + h], [x, 0, 1.12 + h]], i === 4 ? '#16a34a' : '#94a3b8'); });
    return s;
  }

  const plant = (x, y, k = 1) => {
    const [a, b] = at(x, y);
    const leaf = (dx, dy, r, c) => `<ellipse cx="${a + dx * k}" cy="${b - 38 * k + dy * k}" rx="${7 * k}" ry="${19 * k}" transform="rotate(${r} ${a + dx * k} ${b - 38 * k + dy * k})" fill="${c}"/>`;
    return shadow(x, y, 20 * k) + leaf(-14, -4, -48, '#3f8a5a') + leaf(14, -4, 48, '#3f8a5a') + leaf(-7, -14, -20, '#4fa36c') + leaf(8, -14, 22, '#4fa36c') + leaf(0, -18, 0, '#63b981')
      + `<path d="M${a - 13 * k},${b - 24 * k}h${26 * k}l${-4 * k},${24 * k}q${-9 * k},${5 * k} ${-18 * k},0z" fill="#eef1f5"/><ellipse cx="${a}" cy="${b - 24 * k}" rx="${13 * k}" ry="${5 * k}" fill="#cfd6df"/>`;
  };

  function bookshelf() {
    let s = box(5.9, 0.05, 0, 2, 0.5, 1.9, WOOD);
    for (let r = 0; r < 3; r++) {
      const z = 0.12 + r * 0.6;
      s += poly([[6, 0.55, z], [7.8, 0.55, z], [7.8, 0.55, z + 0.48], [6, 0.55, z + 0.48]], '#6d4a2a');
      for (let i = 0; i < 9; i++) { if ((i + r * 2) % 5 === 4) continue; const x = 6.05 + i * 0.19, h = 0.3 + ((i * 7 + r * 3) % 4) * 0.045; s += poly([[x, 0.55, z], [x + 0.15, 0.55, z], [x + 0.15, 0.55, z + h], [x, 0.55, z + h]], BOOKS[(i + r) % 5]); }
    }
    return s;
  }
  function server() {
    let s = box(8.05, 0.1, 0, 0.8, 0.9, 2.1, STEEL);
    for (let i = 0; i < 6; i++) { const z = 0.25 + i * 0.3; s += poly([[8.12, 1, z], [8.78, 1, z], [8.78, 1, z + 0.2], [8.12, 1, z + 0.2]], '#1a2231') + `<circle class="led" style="animation-delay:${i * 0.37}s" cx="${at(8.24, 1, z + 0.1)[0]}" cy="${at(8.24, 1, z + 0.1)[1]}" r="2.6" fill="#4ade80"/>`; }
    return s;
  }
  const coffee = () => box(0.15, 7.75, 0, 0.8, 1.1, 0.95, [WOOD[0], DARK[1], DARK[2]]) + box(0.3, 7.95, 0.95, 0.45, 0.45, 0.55, DARK) + box(0.45, 8.52, 0.95, 0.16, 0.16, 0.16, ['#fff', '#e2e8f0', '#cbd5e1']);
  const rug = () => poly([[5.9, 5.7, 0], [8.7, 5.7, 0], [8.7, 8.6, 0], [5.9, 8.6, 0]], '#8fa3b8', 'opacity=".55"') + poly([[6.05, 5.85, 0], [8.55, 5.85, 0], [8.55, 8.45, 0], [6.05, 8.45, 0]], 'none', 'stroke="#eef2f6" stroke-width="2" opacity=".7"');
  const SOFA = ['#64789a', '#4a5c7c', '#3f4f6c'];
  const sofaBack = () => shadow(7.1, 7, 76, 40) + box(6.35, 5.95, 0, 0.35, 2.25, 0.95, SOFA) + box(6.7, 5.95, 0, 0.85, 0.28, 0.62, SOFA) + box(6.7, 6.23, 0, 0.85, 1.7, 0.4, ['#7287aa', SOFA[1], SOFA[2]]);
  const sofaFront = () => box(6.7, 7.93, 0, 0.85, 0.28, 0.62, SOFA);
  const lowTable = () => shadow(8.55, 7.1, 24) + box(8.3, 6.7, 0.32, 0.5, 0.85, 0.07, WOOD) + box(8.5, 7.05, 0, 0.1, 0.15, 0.32, DARK);
  const lamp = () => { const [a, b] = at(8.6, 4.9); return shadow(8.6, 4.9, 14) + `<ellipse cx="${a}" cy="${b}" rx="12" ry="5" fill="#2b3547"/><path d="M${a},${b}V${b - 96}" stroke="#2b3547" stroke-width="4"/><circle class="glow" cx="${a}" cy="${b - 100}" r="62" fill="url(#lamp)"/><path d="M${a - 14},${b - 118}h28l8,28h-44z" fill="#fff1cf"/>`; };

  // Робот стоит или идёт: лицом к нам либо спиной. Начало координат — точка на полу
  function robotStand([c1, c2], back) {
    const head = back
      ? `<rect x="-22" y="-82" width="44" height="37" rx="16" fill="${c1}"/><rect x="-12" y="-72" width="24" height="16" rx="7" fill="${c2}" opacity=".45"/>`
      : `<rect x="-22" y="-82" width="44" height="37" rx="16" fill="${c1}"/><rect x="-17" y="-74" width="34" height="22" rx="10" fill="#1e293b"/>
        <path class="shut" d="M-11,-62q4,-5 8,0M3,-62q4,-5 8,0" stroke="#a5f3fc" stroke-width="2.6" stroke-linecap="round" fill="none"/><g class="open" fill="#a5f3fc"><ellipse cx="-7" cy="-63" rx="2.8" ry="4.2"/><ellipse cx="7" cy="-63" rx="2.8" ry="4.2"/></g>`;
    return `<ellipse rx="19" ry="8" fill="#000" opacity=".18"/><path class="leg" d="M-7,-16v13" stroke="${c2}" stroke-width="8" stroke-linecap="round"/><path class="leg two" d="M7,-16v13" stroke="${c2}" stroke-width="8" stroke-linecap="round"/>
      <g class="torso"><path class="arm" d="M-16,-36q-7,9 -3,17" stroke="${c2}" stroke-width="7" stroke-linecap="round" fill="none"/><path class="arm two" d="M16,-36q7,9 3,17" stroke="${c2}" stroke-width="7" stroke-linecap="round" fill="none"/>
      <rect x="-15" y="-44" width="30" height="32" rx="12" fill="${c1}"/><rect x="${back ? -9 : -7}" y="${back ? -38 : -34}" width="${back ? 18 : 14}" height="${back ? 18 : 9}" rx="4" fill="${c2}"/>
      <path d="M0,-82v-9" stroke="${c2}" stroke-width="3"/><circle cy="-93" r="4" fill="#818cf8"/>${head}</g>`;
  }
  // Робот сидит на диване
  const robotSofa = ([c1, c2]) => `<g class="breathe"><path d="M-6,-32l13,9v15M6,-36l13,9v15" stroke="${c2}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      <path d="M-16,-60q-7,9 -3,17M16,-60q7,9 3,17" stroke="${c2}" stroke-width="7" stroke-linecap="round" fill="none"/><rect x="-15" y="-68" width="30" height="32" rx="12" fill="${c1}"/><rect x="-7" y="-58" width="14" height="9" rx="4" fill="${c2}"/>
      <path d="M0,-106v-9" stroke="${c2}" stroke-width="3"/><circle cy="-117" r="4" fill="#818cf8"/><rect x="-22" y="-106" width="44" height="37" rx="16" fill="${c1}"/><rect x="-17" y="-98" width="34" height="22" rx="10" fill="#1e293b"/>
      <path d="M-11,-86q4,-5 8,0M3,-86q4,-5 8,0" stroke="#a5f3fc" stroke-width="2.6" stroke-linecap="round" fill="none"/></g>`;
  // Робот за столом: смотрит на экран, к нам вполоборота
  function robotDesk([a, b], [c1, c2], status, i) {
    const y = b - 20, wave = status === 'waiting';
    const eye = { running: '#a5f3fc', waiting: '#fde68a', error: '#fca5a5' }[status];
    return `<g class="${status === 'running' ? 'work' : 'breathe'}" style="animation-delay:-${i * 0.23}s">
      <path class="${status === 'running' ? 'type' : ''}" d="M${a - 12},${y - 34}q-14,5 -25,-2" stroke="${c2}" stroke-width="7" stroke-linecap="round" fill="none"/>
      ${wave ? `<path class="wave" style="transform-origin:${a + 13}px ${y - 36}px" d="M${a + 13},${y - 36}q12,-18 7,-46" stroke="${c2}" stroke-width="8" stroke-linecap="round" fill="none"/>` : ''}
      <rect x="${a - 16}" y="${y - 46}" width="32" height="40" rx="13" fill="${c1}"/><path d="M${a + 4},${y - 46}h1q11,0 11,13v14q0,13 -11,13h-1z" fill="${c2}" opacity=".55"/>
      <path d="M${a + 3},${y - 84}v-9" stroke="${c2}" stroke-width="3"/><circle cx="${a + 3}" cy="${y - 95}" r="4" fill="#818cf8"/>
      <rect x="${a - 21}" y="${y - 84}" width="43" height="38" rx="17" fill="${c1}"/><path d="M${a - 21},${y - 68}q0,-13 14,-13q9,1 8,14q0,12 -10,13q-12,0 -12,-14z" fill="#1e293b"/>
      <ellipse cx="${a - 15}" cy="${y - 67}" rx="2.6" ry="4" fill="${eye}"/><ellipse cx="${a - 6}" cy="${y - 67}" rx="2.6" ry="4" fill="${eye}"/><circle cx="${a + 13}" cy="${y - 65}" r="5" fill="${c2}"/></g>`;
  }

  const SCREEN = { running: '#4f6ef7', waiting: '#f5b83d', error: '#ef5350', idle: '#1b2433' };
  function desk(n) {
    const [x, y] = DESKS[n];
    return shadow(x + 0.9, y + 0.9, 78, 42) + box(x + 0.05, y + 0.08, 0, 0.8, 0.45, 0.7, DARK) + box(x + 0.72, y + 1.55, 0, 0.1, 0.1, 0.7, DARK) + box(x + 0.05, y + 1.55, 0, 0.1, 0.1, 0.7, DARK) + box(x, y, 0.7, 0.95, 1.75, 0.09, WOOD)
      + box(x + 0.22, y + 0.78, 0.79, 0.14, 0.2, 0.2, DARK) + box(x + 0.24, y + 0.32, 0.96, 0.07, 1.15, 0.72, [DARK[0], DARK[1], '#0f172a']) + `<g data-screen="${n}">${screen(n, 'idle')}</g>`
      + box(x + 0.6, y + 0.62, 0.79, 0.2, 0.55, 0.03, ['#e2e8f0', '#94a3b8', '#94a3b8']) + box(x + 0.62, y + 0.25, 0.79, 0.13, 0.13, 0.14, ['#fff', '#e2e8f0', '#cbd5e1']);
  }
  function screen(n, status) {
    const [x, y] = DESKS[n];
    let s = poly([[x + 0.31, y + 1.42, 1.01], [x + 0.31, y + 0.37, 1.01], [x + 0.31, y + 0.37, 1.63], [x + 0.31, y + 1.42, 1.63]], SCREEN[status]);
    if (status === 'running') for (let k = 0; k < 4; k++) s += `<polyline class="code" style="animation-delay:${k * 0.25}s" points="${pts([[x + 0.31, y + 1.32, 1.52 - k * 0.13], [x + 0.31, y + 1.32 - [0.6, 0.35, 0.7, 0.45][k], 1.52 - k * 0.13]])}"/>`;
    if (status === 'waiting' || status === 'error') { const [a, b] = at(x + 0.31, y + 0.9, 1.22); s += `<text x="${a}" y="${b}" class="mark">!</text>`; }
    return s;
  }
  function chairSeat(n) {
    const { x, y } = SEAT[n], [a, b] = at(x, y);
    return `<path d="M${a - 17},${b + 3}l34,-9M${a - 17},${b - 7}l34,11M${a},${b}v-20" stroke="#222b3b" stroke-width="5" stroke-linecap="round"/>` + box(x - 0.32, y - 0.32, 0.36, 0.64, 0.64, 0.1, DARK);
  }
  function chairBack(n) {
    const [a, b] = at(SEAT[n].x, SEAT[n].y);
    return `<g transform="translate(${a + 12},${b - 66})"><path d="M0,10q1,-9 9,-12l12,-6q7,-2 7,6v26q0,7 -6,10l-14,8q-8,3 -8,-6z" fill="#2b3547"/><path d="M4,12q0,-6 6,-9l10,-5q4,-1 4,4v22q0,4 -4,6l-11,6q-5,2 -5,-4z" fill="#3d4a60"/></g>`;
  }

  // Мебель: место на полу [x, y, ширина, глубина] и рисунок. solid: false — сквозь это можно пройти
  const FURNITURE = [
    { at: [0.3, 0.35, 0.5, 0.5], html: () => plant(0.55, 0.6, 1.25) }, { at: [5.9, 0.05, 2, 0.5], html: bookshelf }, { at: [8.05, 0.1, 0.8, 0.9], html: server },
    { at: [0.15, 7.75, 0.8, 1.1], html: coffee }, { at: [8.4, 4.7, 0.4, 0.4], html: lamp }, { at: [6.35, 5.95, 1.2, 1.98], html: sofaBack },
    { at: [6.7, 7.93, 0.85, 0.28], html: sofaFront, id: 'sofa' }, { at: [8.3, 6.7, 0.5, 0.85], html: lowTable }, { at: [8.25, 8.25, 0.5, 0.5], html: () => plant(8.5, 8.5, 0.9) }, { at: [8.15, 1.55, 0.5, 0.5], html: () => plant(8.4, 1.8, 0.8) },
    ...DESKS.flatMap(([x, y], n) => [
      { at: [x, y, 0.95, 1.75], html: () => desk(n) },
      { at: [x + 1.18, y + 0.58, 0.64, 0.64], html: () => chairSeat(n) },
      { at: [x + 1.2, y + 0.6, 0.66, 0.66], html: () => chairBack(n), id: `chair${n}` },
    ]),
  ].sort((a, b) => a.at[0] + a.at[1] + (a.at[2] + a.at[3]) / 2 - (b.at[0] + b.at[1] + (b.at[2] + b.at[3]) / 2));

  // Поиск пути по сетке: сотрудники обходят мебель
  const CELL = 0.2, N = Math.round(SIZE / CELL), GAP = 0.14;
  const blocked = (x, y, gap = GAP) => x < 0.3 || y < 0.3 || x > SIZE - 0.25 || y > SIZE - 0.25 || FURNITURE.some(({ at: [a, b, w, d] }) => x > a - gap && x < a + w + gap && y > b - gap && y < b + d + gap);
  const FREE = Array.from({ length: N * N }, (_, i) => !blocked((i % N + 0.5) * CELL, (Math.floor(i / N) + 0.5) * CELL));
  const center = (i) => [(i % N + 0.5) * CELL, (Math.floor(i / N) + 0.5) * CELL];
  function nearest(x, y) {
    let best = 0, dist = Infinity;
    FREE.forEach((ok, i) => { if (!ok) return; const [a, b] = center(i), d = (a - x) ** 2 + (b - y) ** 2; if (d < dist) { dist = d; best = i; } });
    return best;
  }
  function clear([x1, y1], [x2, y2]) {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.08);
    for (let i = 1; i < steps; i++) if (blocked(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps)) return false;
    return true;
  }
  function route(from, to) {
    const start = nearest(...from), goal = nearest(...to);
    const cost = new Float64Array(N * N).fill(Infinity), prev = new Int32Array(N * N).fill(-1), open = new Set([start]);
    cost[start] = 0;
    while (open.size) {
      let cur = -1, best = Infinity;
      for (const i of open) { const [a, b] = center(i), v = cost[i] + Math.hypot(a - to[0], b - to[1]) / CELL; if (v < best) { best = v; cur = i; } }
      if (cur === goal) break;
      open.delete(cur);
      const cx = cur % N, cy = Math.floor(cur / N);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy, i = ny * N + nx;
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= N || ny >= N || !FREE[i] || !FREE[cy * N + nx] || !FREE[ny * N + cx]) continue;
        const c = cost[cur] + Math.hypot(dx, dy);
        if (c < cost[i]) { cost[i] = c; prev[i] = cur; open.add(i); }
      }
    }
    const cells = [];
    for (let i = goal; i >= 0; i = prev[i]) cells.unshift(center(i));
    // Спрямляем лишние углы
    const path = [cells[0]];
    for (let i = 0; i < cells.length - 1;) { let j = cells.length - 1; while (j > i + 1 && !clear(cells[i], cells[j])) j--; path.push(cells[j]); i = j; }
    return path;
  }

  const DEFS = `<defs>
      <linearGradient id="floor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3b27c"/><stop offset="1" stop-color="#c78f56"/></linearGradient>
      <linearGradient id="wallL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a475d"/><stop offset="1" stop-color="#2e394d"/></linearGradient>
      <linearGradient id="wallR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#344056"/><stop offset="1" stop-color="#435169"/></linearGradient>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="sky1"/><stop offset="1" class="sky2"/></linearGradient>
      <radialGradient id="lamp"><stop offset="0" stop-color="#ffe9b0" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient></defs>`;

  // Сотрудники: mode rest (отдыхает), desk (за столом), walk (идёт)
  const crew = COLORS.map((colors, n) => ({ n, colors, ...SPOTS[n], spot: SPOTS[n], mode: 'rest', until: 0, path: [], lift: 0 }));
  let svg, layer, agents = [], dept = '', last = 0;
  const still = matchMediaSafe('(prefers-reduced-motion: reduce)');
  function matchMediaSafe(q) { return typeof matchMedia === 'function' ? matchMedia(q) : { matches: false }; }
  const wait = () => 5000 + Math.random() * 9000;

  function go(r, target, atDesk) {
    const exit = r.spot?.via && r.mode !== 'walk' ? [r.spot.via] : [];
    const from = exit[0] || [r.x, r.y], to = target.via || [target.x, target.y];
    r.path = [...exit, ...route(from, to), to, [target.x, target.y]];
    r.spot = target;
    r.mode = 'walk';
    r.toDesk = atDesk;
    if (still.matches) [r.x, r.y] = r.path.splice(0).at(-1);
  }
  const rest = (r) => {
    const free = SPOTS.filter((s) => !crew.some((c) => c.spot === s));
    go(r, free[Math.floor(Math.random() * free.length)], false);
  };

  function think(r, now) {
    const busy = agents[r.n].status !== 'idle';
    if (r.mode === 'walk' && !r.path.length) {
      r.mode = r.toDesk ? 'desk' : 'rest';
      r.until = now + (r.toDesk ? 2500 : wait()); // за столом сидит хотя бы 2,5 секунды, чтобы это было видно
    }
    if (busy && r.mode !== 'desk' && !(r.mode === 'walk' && r.toDesk)) go(r, SEAT[r.n], true);
    else if (!busy && now > r.until && (r.mode === 'desk' || (r.mode === 'rest' && !still.matches))) rest(r);
  }
  function step(r, dt) {
    let left = dt * (r.toDesk ? 2.5 : 1.4); // к работе идут быстрее
    while (left > 0 && r.path.length) {
      const [tx, ty] = r.path[0], d = Math.hypot(tx - r.x, ty - r.y);
      if (d > 0.02) r.back = tx - r.x + (ty - r.y) < -0.02;
      if (d <= left) { r.x = tx; r.y = ty; r.path.shift(); left -= d; } else { r.x += ((tx - r.x) / d) * left; r.y += ((ty - r.y) / d) * left; left = 0; }
    }
  }
  // Мебель, перед которой нужно вставить сотрудника, чтобы она его заслоняла
  function inFrontOf(r) {
    if (r.mode === 'desk') return `chair${r.n}`;
    if (r.mode === 'rest' && r.spot.sofa) return 'sofa';
    const i = FURNITURE.findIndex(({ at: [a, b, w, d] }) => {
      const hides = r.x <= a + 0.05 || r.y <= b + 0.05, behind = r.x >= a + w || r.y >= b + d;
      return hides === behind ? a + b + (w + d) / 2 > r.x + r.y : hides;
    });
    return i < 0 ? 'end' : i;
  }

  function paint(r) {
    const status = agents[r.n].status, sofa = r.mode === 'rest' && r.spot.sofa;
    const pose = r.mode === 'desk' ? `desk-${status === 'idle' ? 'running' : status}` : sofa ? 'sofa' : `${r.mode}-${r.mode === 'walk' && r.back ? 'back' : 'front'}`;
    if (pose !== r.pose) {
      r.pose = pose;
      r.el.setAttribute('class', r.mode);
      r.el.innerHTML = r.mode === 'desk' ? robotDesk([0, 0], r.colors, pose.slice(5), r.n) : sofa ? robotSofa(r.colors) : robotStand(r.colors, pose.endsWith('back'));
      svg.querySelector(`[data-screen="${r.n}"]`).innerHTML = screen(r.n, r.mode === 'desk' ? pose.slice(5) : 'idle');
    }
    const [a, b] = at(r.x, r.y);
    r.el.setAttribute('transform', `translate(${a.toFixed(1)},${b.toFixed(1)})`);
    r.px = a;
    r.py = b - (r.mode === 'desk' ? 152 : sofa ? 156 : 132);
    const slot = inFrontOf(r);
    if (slot !== r.slot) { r.slot = slot; layer.insertBefore(r.el, slot === 'end' ? null : typeof slot === 'number' ? layer.querySelector(`[data-f="${slot}"]`) : layer.querySelector(`[data-id="${slot}"]`)); }
  }
  // Подписи не наезжают друг на друга: верхняя плавно приподнимается
  function placeTags(dt) {
    const placed = [];
    for (const r of [...crew].sort((a, b) => b.py - a.py)) {
      let y = r.py;
      for (const p of placed) if (Math.abs(p.x - r.px) < (p.w + r.w) / 2 + 4 && y > p.y - 36 && y < p.y + 36) y = p.y - 36;
      placed.push({ x: r.px, y, w: r.w });
      r.lift += (y - r.py - r.lift) * Math.min(1, dt * 8);
      r.tag.setAttribute('transform', `translate(${(r.px - r.w / 2).toFixed(1)},${(r.py + r.lift).toFixed(1)})`);
    }
  }
  function frame(now) {
    if (!svg?.isConnected) { svg = null; return; } // ушли с вкладки
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    for (const r of crew) { think(r, now); step(r, dt); paint(r); }
    placeTags(dt);
    requestAnimationFrame(frame);
  }

  function mount(node) {
    svg = node;
    svg.innerHTML = `${DEFS}${room()}${rug()}<g>${FURNITURE.map((f, i) => `<g data-f="${i}" ${f.id ? `data-id="${f.id}"` : ''}>${f.html()}</g>`).join('')}</g>
      <polygon class="dusk" points="${pts([[0, 0, WALL], [SIZE, 0, WALL], [SIZE, 0, 0], [SIZE, SIZE, 0], [0, SIZE, 0], [0, SIZE, WALL]])}"/><g></g>`;
    layer = svg.children[svg.children.length - 3];
    const NS = 'http://www.w3.org/2000/svg';
    for (const r of crew) {
      r.el = layer.appendChild(document.createElementNS(NS, 'g'));
      r.el.dataset.chat = agents[r.n].id;
      r.tag = svg.lastElementChild.appendChild(document.createElementNS(NS, 'g'));
      r.pose = r.slot = null;
      r.w = agents[r.n].agent.length * 10.4 + 42;
      r.tag.setAttribute('class', 'tag');
      r.tag.innerHTML = `<rect width="${r.w}" height="32" rx="16"/><circle cx="18" cy="16" r="5.5"/><text x="30" y="22"></text>`;
      r.tag.lastElementChild.textContent = agents[r.n].agent;
    }
    last = performance.now();
    crew.forEach((r) => { if (r.until === 0) r.until = last + wait(); });
    requestAnimationFrame(frame);
  }
  function update(node, list, onlyDept) {
    agents = list;
    dept = onlyDept;
    if (svg !== node) mount(node);
    for (const r of crew) {
      r.tag.children[1].setAttribute('fill', STATUS[agents[r.n].status][0]);
      r.el.style.opacity = r.tag.style.opacity = dept && agents[r.n].department !== dept ? 0.25 : '';
    }
  }

  // Портрет для списка
  const avatar = (n) => { const [c1, c2] = COLORS[n]; return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24,12v-6" stroke="${c2}" stroke-width="2.5"/><circle cx="24" cy="5" r="3" fill="#818cf8"/><rect x="7" y="11" width="34" height="28" rx="12" fill="${c1}"/><rect x="11" y="17" width="26" height="16" rx="7.5" fill="#1e293b"/><ellipse cx="19" cy="25" rx="2.2" ry="3.2" fill="#a5f3fc"/><ellipse cx="29" cy="25" rx="2.2" ry="3.2" fill="#a5f3fc"/></svg>`; };

  return { update, avatar, W, H, plan: { route, blocked, SEAT, SPOTS } };
})();
