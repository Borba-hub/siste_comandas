/* =====================================================================
 * BORBA COMANDAS
 * Vanilla JS. Dados salvos no localStorage do aparelho a cada alteração e,
 * com o Supabase configurado (js/cloud.js), sincronizados entre aparelhos.
 * ===================================================================== */
'use strict';

(function () {
  const STORAGE_KEY = 'marcosLanches.comandas.v1';
  const Cloud = window.Cloud || { enabled: false };
  const CLOUD = !!Cloud.enabled; // login de verdade + dados na nuvem
  const PAYMENTS = [
    { id: 'pix', name: 'Pix' },
    { id: 'dinheiro', name: 'Dinheiro' },
    { id: 'credito', name: 'Crédito' },
    { id: 'debito', name: 'Débito' },
  ];
  const PRODUCT_BY_ID = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
  const CAT_BY_ID = Object.fromEntries(CATEGORIES.map(c => [c.id, c]));

  /* ---------------------------------------------------------------- utils */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const view = $('#view');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => Date.now();
  const uid = () => now().toString(36) + Math.random().toString(36).slice(2, 7);
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const compact = s => norm(s).replace(/[^a-z0-9]/g, '');

  function money(c) {
    const neg = c < 0;
    const [i, d] = (Math.abs(Math.round(c)) / 100).toFixed(2).split('.');
    return (neg ? '− ' : '') + 'R$ ' + i.replace(/\B(?=(\d{3})+$)/g, '.') + ',' + d;
  }
  function parseMoney(str) {
    const s = String(str || '').replace(/[^\d,.]/g, '');
    if (!s) return 0;
    // "1.234,56" / "12,5" / "12.50"
    const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
    const v = parseFloat(normalized);
    return isFinite(v) ? Math.round(v * 100) : 0;
  }
  function hhmm(ts) {
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function ago(ts) {
    if (!ts) return '';
    const m = Math.floor((now() - ts) / 60000);
    if (m < 1) return 'agora';
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60);
    return h + 'h' + String(m % 60).padStart(2, '0');
  }
  // Só vibra depois de um toque real (senão o Chrome registra erro no console)
  function vibrate(ms = 12) {
    try {
      const ua = navigator.userActivation;
      if (navigator.vibrate && (!ua || ua.hasBeenActive)) navigator.vibrate(ms);
    } catch (e) { /* ignore */ }
  }

  const ICON = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    receipt: '<path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    swap: '<path d="M7 7h13l-4-4M17 17H4l4 4"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    del: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><path d="M18 9l-6 6M12 9l6 6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    printer: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
  };
  // Marca: "B" em forma de lanche (mesmo desenho do icon.svg)
  const LOGO = '<svg viewBox="96 96 320 320"><g fill="currentColor" fill-rule="evenodd"><path d="M200 128H274A58 58 0 0 1 274 244H168V160A32 32 0 0 1 200 128ZM222 168V204H268A18 18 0 0 0 268 168Z"/><path d="M168 280H284A56 56 0 0 1 284 392H200A32 32 0 0 1 168 360ZM222 318V354H278A18 18 0 0 0 278 318Z"/></g><path d="M160 253H346A9 9 0 0 1 346 271H326Q318 271 316 281Q310 301 300 281Q298 271 288 271H160A9 9 0 0 1 160 253Z" fill="#e0a526"/></svg>';
  const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`;

  /* ---------------------------------------------------------------- state */
  function defaultState() {
    return {
      version: 1,
      settings: { theme: 'light', tableCount: TABLE_COUNT_DEFAULT, waiterName: '', loginRequired: false, tableNames: {}, printMode: null },
      ticketSeq: 1,
      comandas: {},
      avulsaSeq: 1,
      history: [],
      shiftStartedAt: now(),
      session: { operatorId: null },
    };
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw);
        const d = defaultState();
        return { ...d, ...s, settings: { ...d.settings, ...s.settings }, session: { ...d.session, ...s.session } };
      }
    } catch (e) { console.warn('Falha ao ler dados salvos', e); }
    return defaultState();
  }
  let state = load();
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { if (!save.warned) { save.warned = true; toast('Não foi possível salvar neste aparelho: os dados somem ao fechar a página.'); } }
    if (CLOUD) Cloud.push();
  }
  // Sincroniza se o app estiver aberto em outra aba do mesmo aparelho
  window.addEventListener('storage', e => { if (e.key === STORAGE_KEY) { state = load(); render(); } });

  const loginActive = () => CLOUD || LOGIN_ENABLED || state.settings.loginRequired;
  const currentWaiter = () => CLOUD ? Cloud.user() : (WAITERS.find(w => w.id === state.session.operatorId) || null);
  function operatorName() {
    if (loginActive()) { const w = currentWaiter(); return w ? w.name : ''; }
    return state.settings.waiterName || '';
  }

  /* ------------------------------------------------------------- comandas */
  // Nome fixo da mesa (ex.: "Varanda") — definido pelo garçom, continua depois de fechar
  const tableName = n => (state.settings.tableNames || {})[n] || '';
  // Nome completo da comanda: "Mesa 5 · Varanda · João" / "Avulsa 3 · Viagem"
  function shortLabel(c) {
    const parts = [c.kind === 'mesa' ? 'Mesa ' + c.number : 'Avulsa ' + c.number];
    if (c.kind === 'mesa' && tableName(c.number)) parts.push(tableName(c.number));
    if (c.name) parts.push(c.name);
    return parts.join(' · ');
  }
  // Nome secundário que aparece no card da mesa
  const cardName = c => [c.kind === 'mesa' ? tableName(c.number) : '', c.name].filter(Boolean).join(' · ');

  // Com vários aparelhos, o id da avulsa ganha um sufixo para dois garçons não abrirem a mesma
  const avulsaId = n => 'A' + n + (CLOUD ? uid().slice(-3) : '');

  function createComanda(kind, number, name = '') {
    const id = kind === 'mesa' ? 'M' + number : avulsaId(number);
    const c = {
      id, kind, number, name, items: [], status: 'open',
      createdAt: now(), lastOrderAt: null, waiter: operatorName(),
      discountType: 'brl', discountInput: '', serviceFee: false, people: 1,
      finalNote: '', payment: null, cashInput: '',
    };
    state.comandas[id] = c;
    save();
    return c;
  }

  const lineUnit = l => l.base + (l.choice ? l.choice.price : 0) + l.addons.reduce((s, a) => s + a.price, 0);
  const lineTotal = l => lineUnit(l) * l.qty;
  const itemCount = c => c.items.reduce((s, l) => s + l.qty, 0);
  const lineKey = l => [l.pid, l.choice ? l.choice.name : '', l.addons.map(a => a.id).sort().join(','),
    [...l.chips].sort().join(','), norm(l.note.trim())].join('|');

  function totals(c) {
    const sub = c.items.reduce((s, l) => s + lineTotal(l), 0);
    let disc = 0;
    if (c.discountType === 'pct') {
      const p = Math.min(100, Math.max(0, parseFloat(String(c.discountInput).replace(',', '.')) || 0));
      disc = Math.round(sub * p / 100);
    } else {
      disc = Math.min(sub, parseMoney(c.discountInput));
    }
    const fee = c.serviceFee ? Math.round((sub - disc) * SERVICE_FEE_PERCENT / 100) : 0;
    const total = sub - disc + fee;
    const people = Math.max(1, c.people || 1);
    const per = Math.ceil(total / people);
    const cash = parseMoney(c.cashInput);
    return { sub, disc, fee, total, people, per, cash, change: cash - total };
  }

  function makeLine(p, { choice = null, addonIds = [], chips = [], note = '', qty = 1 } = {}) {
    return {
      uid: uid(), pid: p.id, name: p.name, base: p.price,
      choice: choice ? { ...choice } : null,
      addons: (p.addons || []).filter(a => addonIds.includes(a.id)).map(a => ({ ...a })),
      chips: [...chips], note: note.trim(), qty, addedAt: now(),
    };
  }
  function addLine(c, line) {
    const k = lineKey(line);
    const same = c.items.find(l => lineKey(l) === k);
    if (same) same.qty += line.qty; else c.items.push(line);
    c.lastOrderAt = now();
    if (c.status === 'closing') c.status = 'open';
    save();
  }
  function snapshot(c) { return JSON.stringify(c.items); }
  function restoreItems(cid, snap) {
    const c = state.comandas[cid];
    if (!c) return;
    c.items = JSON.parse(snap);
    save(); rerender();
  }
  function lineDesc(l) {
    const parts = [];
    if (l.choice) parts.push(l.choice.name);
    l.addons.forEach(a => parts.push('+ ' + a.name));
    return parts;
  }
  function lineNotes(l) { return [...l.chips, ...(l.note ? [l.note] : [])]; }

  /* ------------------------------------------------------ envio p/ cozinha
   * c.sent guarda o que a cozinha já recebeu, agrupado pela "chave" do item
   * (produto + acréscimos + observações). Comparando com os itens atuais
   * sabemos o que é NOVO e o que precisa ser CANCELADO, mesmo depois de
   * edições, remoções ou "desfazer". */
  const stationOf = pid => (CAT_BY_ID[(PRODUCT_BY_ID[pid] || {}).cat] || {}).station || 'cozinha';
  function itemSummary(l, qty) {
    return { key: lineKey(l), pid: l.pid, name: l.name, qty, desc: lineDesc(l), notes: lineNotes(l), station: stationOf(l.pid) };
  }
  function aggregate(c) {
    const m = {};
    c.items.forEach(l => {
      const k = lineKey(l);
      if (m[k]) m[k].qty += l.qty; else m[k] = itemSummary(l, l.qty);
    });
    return m;
  }
  function kitchenDiff(c) {
    const cur = aggregate(c), sent = c.sent || {};
    const add = [], cancel = [];
    Object.values(cur).forEach(it => {
      const d = it.qty - (sent[it.key] ? sent[it.key].qty : 0);
      if (d > 0) add.push({ ...it, qty: d });
    });
    Object.values(sent).forEach(it => {
      const d = it.qty - (cur[it.key] ? cur[it.key].qty : 0);
      if (d > 0) cancel.push({ ...it, qty: d });
    });
    return { add, cancel, pending: add.reduce((s, i) => s + i.qty, 0) + cancel.reduce((s, i) => s + i.qty, 0) };
  }
  const pendingCount = c => kitchenDiff(c).pending;
  const sentQtyOf = (c, l) => Math.min(l.qty, ((c.sent || {})[lineKey(l)] || {}).qty || 0);
  const printMode = () => state.settings.printMode || PRINT_MODE;
  const paperMm = () => state.settings.paperMm || PRINT_PAPER_MM;

  /* --------------------------------------------------------------- router */
  let currentCid = null;
  let resumoUpdate = null; // atualiza os totais do resumo sem redesenhar a tela
  const ui = {
    mesasFilter: 'all',
    cat: 'all',
    q: '',
    login: { simulate: false, selected: null, pin: '', error: '' },
  };

  /* Rotas em "#nome" simples (#mesas, #turno, #login, #c-M5, #r-M5): funcionam
   * tanto abrindo o arquivo direto quanto dentro do link publicado, que só
   * aceita hash sem barras. O código interno ainda escreve "#/c/M5" etc.;
   * toHash() converte. */
  function toHash(h) {
    const [, a, b] = String(h || '').replace(/^#/, '').split('/');
    if (h && !String(h).startsWith('#/')) return h; // já está no formato novo
    if (a === 'c' && b) return '#c-' + b;
    if (a === 'r' && b) return '#r-' + b;
    if (a === 'h') return '#turno';
    if (a === 'login') return '#login';
    return '#mesas';
  }
  function parseRoute() {
    let h = location.hash || '';
    if (h.startsWith('#/')) h = toHash(h); // links antigos
    h = h.slice(1);
    const m = h.match(/^([cr])-([A-Za-z0-9]+)$/);
    if (m) return { name: m[1] === 'c' ? 'builder' : 'resumo', cid: m[2] };
    if (h === 'turno') return { name: 'historico' };
    if (h === 'login') return { name: 'login' };
    if (h === 'gerente') return { name: 'gerente' };
    return { name: 'mesas' };
  }
  function go(hash, replace = false) {
    hash = toHash(hash);
    if (location.hash === hash) { render(); return; }
    try {
      if (replace) location.replace(hash); else location.hash = hash;
    } catch (e) { location.hash = hash; }
  }

  function cleanupEmpty(exceptCid) {
    // Mesa aberta sem itens volta a ficar livre ao sair dela
    if (currentCid && currentCid !== exceptCid) {
      const c = state.comandas[currentCid];
      if (c && c.items.length === 0 && c.status === 'open' && !c.name) {
        delete state.comandas[currentCid];
        save();
      }
    }
  }

  function render() {
    const r = parseRoute();
    if (r.name !== 'login' && loginActive() && !currentWaiter()) { go('#/login', true); return; }
    cleanupEmpty(r.cid);
    currentCid = r.cid || null;
    closeSheet(true);
    document.body.dataset.view = r.name;
    if ((r.name === 'builder' || r.name === 'resumo') && !state.comandas[r.cid]) { go('#/', true); return; }
    switch (r.name) {
      case 'builder': renderBuilder(state.comandas[r.cid]); break;
      case 'resumo': renderResumo(state.comandas[r.cid]); break;
      case 'historico': renderHistorico(); break;
      case 'login': renderLogin(); break;
      case 'gerente': renderGerente(); break;
      default: renderMesas();
    }
  }
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

  /* ---------------------------------------------------------------- theme */
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const t = state.settings.theme;
    const dark = t === 'dark' || (t === 'auto' && mq.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#1a1412' : '#7a1f1f';
  }
  mq.addEventListener && mq.addEventListener('change', applyTheme);

  /* --------------------------------------------------------- shared parts */
  function brandHeader() {
    const op = operatorName();
    const dark = document.documentElement.dataset.theme === 'dark';
    return `
    <header class="topbar">
      <div class="brand">
        <div class="logo" aria-hidden="true">${LOGO}</div>
        <div class="brand-text"><strong>BORBA</strong><small>Comandas</small></div>
      </div>
      <div class="topbar-actions">
        ${op || loginActive() ? `<button class="op-chip" data-action="${loginActive() ? 'switch-operator' : 'open-settings'}" title="${loginActive() ? 'Trocar operador' : 'Ajustes'}">${icon('user')}<span>${esc(op || 'Entrar')}</span>${CLOUD ? `<i class="sync-dot" data-s="${Cloud.status()}" title="${syncLabel()}"></i>` : ''}</button>` : ''}
        <button class="icon-btn" data-action="toggle-theme" aria-label="Alternar tema">${icon(dark ? 'sun' : 'moon')}</button>
        <button class="icon-btn" data-action="open-settings" aria-label="Ajustes">${icon('gear')}</button>
      </div>
    </header>`;
  }
  function tabbar(active) {
    const open = Object.keys(state.comandas).length;
    return `
    <nav class="tabbar">
      <button class="tab ${active === 'mesas' ? 'is-active' : ''}" data-action="nav" data-to="#/">${icon('grid')}<span>Mesas</span>${open ? `<b class="tab-badge">${open}</b>` : ''}</button>
      <button class="tab ${active === 'historico' ? 'is-active' : ''}" data-action="nav" data-to="#/h">${icon('clock')}<span>Turno</span></button>
      ${isGerente() ? `<button class="tab ${active === 'gerente' ? 'is-active' : ''}" data-action="nav" data-to="#gerente">${icon('chart')}<span>Gerente</span></button>` : ''}
    </nav>`;
  }

  /* ================================================================ MESAS */
  function comandaStatus(c) {
    if (!c) return 'free';
    return c.status === 'closing' ? 'closing' : 'busy';
  }
  const STATUS_TXT = { free: 'Livre', busy: 'Ocupada', closing: 'Fechando' };

  function tableCard(c, n) {
    const st = comandaStatus(c);
    if (!c) {
      const fixed = tableName(n);
      return `<button class="tcard is-free" data-action="open-mesa" data-n="${n}" aria-label="Mesa ${n}${fixed ? ' ' + esc(fixed) : ''} livre">
        <span class="tnum">${n}</span>${fixed ? `<span class="tname">${esc(fixed)}</span>` : ''}<span class="tstatus">Livre</span></button>`;
    }
    const t = totals(c);
    const pend = pendingCount(c);
    const name = c.kind === 'mesa' ? cardName(c) : '';
    const status = st === 'busy' && pend
      ? `<span class="tstatus tpend">${icon('send')}${pend} p/ enviar</span>`
      : `<span class="tstatus">${st === 'closing' ? icon('bell') : ''}${STATUS_TXT[st]}</span>`;
    return `<button class="tcard is-${st}${c.kind === 'avulsa' ? ' is-avulsa' : ''}" data-action="open-comanda" data-cid="${c.id}" aria-label="${esc(shortLabel(c))} ${STATUS_TXT[st]}${pend ? `, ${pend} não enviados` : ''}">
      <span class="tnum">${c.kind === 'mesa' ? c.number : esc(c.name || 'A' + c.number)}</span>
      ${status}
      <span class="ttotal">${money(t.total)}</span>
      <span class="tname">${esc(name)}</span>
      <span class="tmeta">${itemCount(c)} ${itemCount(c) === 1 ? 'item' : 'itens'}${c.lastOrderAt ? ' · ' + ago(c.lastOrderAt) : ''}</span>
    </button>`;
  }

  function renderMesas() {
    const all = Object.values(state.comandas);
    const openTotal = all.reduce((s, c) => s + totals(c).total, 0);
    const closing = all.filter(c => c.status === 'closing').length;
    const f = ui.mesasFilter;
    const show = st => f === 'all' || f === st;

    let tables = '';
    for (let n = 1; n <= state.settings.tableCount; n++) {
      const c = state.comandas['M' + n];
      if (show(comandaStatus(c))) tables += tableCard(c, n);
    }
    // mesas acima do limite configurado que ainda têm comanda aberta
    all.filter(c => c.kind === 'mesa' && c.number > state.settings.tableCount)
      .forEach(c => { if (show(comandaStatus(c))) tables += tableCard(c, c.number); });

    const avulsas = all.filter(c => c.kind === 'avulsa').sort((a, b) => a.number - b.number)
      .filter(c => show(comandaStatus(c))).map(c => tableCard(c)).join('');

    const chip = (id, txt, n) => `<button class="fchip ${f === id ? 'is-active' : ''}" data-action="mesas-filter" data-f="${id}">${txt}${n != null ? ` <b>${n}</b>` : ''}</button>`;
    const busyCount = all.filter(c => c.status !== 'closing').length;
    const freeCount = Math.max(0, state.settings.tableCount - all.filter(c => c.kind === 'mesa' && c.number <= state.settings.tableCount).length);

    view.innerHTML = `
      ${brandHeader()}
      <section class="kpis">
        <div class="kpi"><small>Abertas</small><strong>${all.length}</strong></div>
        <div class="kpi"><small>Em aberto</small><strong>${money(openTotal)}</strong></div>
        <div class="kpi ${closing ? 'kpi-warn' : ''}"><small>Fechando</small><strong>${closing}</strong></div>
      </section>
      <div class="filters">
        ${chip('all', 'Todas')}${chip('free', 'Livres', freeCount)}${chip('busy', 'Ocupadas', busyCount)}${chip('closing', 'Fechando', closing)}
      </div>
      <h2 class="sec-title">Mesas</h2>
      <section class="tgrid">${tables || '<p class="empty">Nenhuma mesa neste filtro.</p>'}</section>
      <div class="sec-row">
        <h2 class="sec-title">Avulsas / Balcão</h2>
        <button class="btn btn-soft btn-sm" data-action="new-avulsa">${icon('plus')} Nova avulsa</button>
      </div>
      <section class="tgrid">${avulsas || (f === 'all' || f === 'busy' ? '<p class="empty">Pedidos de balcão, viagem ou sem mesa.</p>' : '')}</section>
      ${tabbar('mesas')}`;
  }

  function openNewAvulsa() {
    openSheet({
      title: 'Nova comanda avulsa',
      body: `
        <label class="field-label" for="av-name">Identificação (opcional)</label>
        <input id="av-name" class="input" maxlength="24" placeholder="Nome do cliente, senha, nº…" autocomplete="off">
        <div class="chip-row mt">
          ${['Balcão', 'Viagem', 'Delivery'].map(x => `<button class="chip" data-sheet="av-quick" data-val="${x}">${x}</button>`).join('')}
        </div>`,
      footer: `<button class="btn btn-primary btn-block" data-sheet="av-create">Abrir comanda</button>`,
      onClick(el, root) {
        if (el.dataset.sheet === 'av-quick') {
          const i = $('#av-name', root);
          i.value = el.dataset.val;
        }
        if (el.dataset.sheet === 'av-create') create();
      },
      onMount(root) {
        const i = $('#av-name', root);
        setTimeout(() => i.focus(), 150);
        i.addEventListener('keydown', e => { if (e.key === 'Enter') create(); });
      },
    });
    function create() {
      const name = ($('#av-name') || {}).value || '';
      const n = state.avulsaSeq++;
      const c = createComanda('avulsa', n, name.trim());
      closeSheet();
      go('#/c/' + c.id);
    }
  }

  /* ============================================================== BUILDER */
  function renderBuilder(c) {
    const sub = [c.waiter ? 'Garçom: ' + c.waiter : '', 'Aberta ' + hhmm(c.createdAt)].filter(Boolean).join(' · ');
    view.innerHTML = `
      <div class="sticky-head">
        <header class="bar">
          <button class="icon-btn" data-action="nav" data-to="#/" aria-label="Voltar para mesas">${icon('back')}</button>
          <button class="bar-title" data-action="rename" aria-label="Nomear ${esc(shortLabel(c))}"><strong>${esc(shortLabel(c))} ${icon('edit', 'ic-sm')}</strong><small>${esc(sub)}</small></button>
          <button class="icon-btn" data-action="nav" data-to="#/r/${c.id}" aria-label="Ver resumo">${icon('receipt')}</button>
        </header>
        <div class="search">
          ${icon('search', 'search-ic')}
          <input id="q" type="search" inputmode="search" autocomplete="off" placeholder="Buscar item… (ex.: xbacon, coca, batata)" value="${esc(ui.q)}">
          <button class="search-clear ${ui.q ? '' : 'hidden'}" data-action="clear-search" aria-label="Limpar busca">${icon('x')}</button>
        </div>
        <div class="cats" id="cats"></div>
      </div>
      <div class="plist" id="plist"></div>
      <div class="cartbar" id="cartbar"></div>`;
    renderCats();
    renderProducts(c);
    renderCartBar(c);
    const q = $('#q');
    q.addEventListener('input', () => {
      ui.q = q.value;
      $('.search-clear').classList.toggle('hidden', !ui.q);
      renderCats();
      renderProducts(state.comandas[currentCid]);
      window.scrollTo(0, 0);
    });
    q.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const list = filteredProducts();
        if (list.length === 1) { quickAdd(list[0].id); q.select(); }
        q.blur();
      }
    });
    const activeChip = $('.cat.is-active');
    if (activeChip) activeChip.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  function renderCats() {
    const el = $('#cats');
    if (!el) return;
    const searching = !!ui.q.trim();
    el.innerHTML = [{ id: 'all', name: 'Todos', icon: '📋' }, ...CATEGORIES].map(cat =>
      `<button class="cat ${!searching && ui.cat === cat.id ? 'is-active' : ''}" data-action="cat" data-cat="${cat.id}"><span>${cat.icon}</span>${esc(cat.name)}</button>`
    ).join('');
  }

  function filteredProducts() {
    const q = ui.q.trim();
    if (q) {
      const nq = norm(q), cq = compact(q);
      return PRODUCTS.filter(p => {
        const hay = norm(p.name + ' ' + (p.desc || '') + ' ' + CAT_BY_ID[p.cat].name);
        return nq.split(/\s+/).every(t => hay.includes(t)) || (cq && compact(p.name).includes(cq));
      });
    }
    return ui.cat === 'all' ? PRODUCTS : PRODUCTS.filter(p => p.cat === ui.cat);
  }

  function renderProducts(c) {
    const el = $('#plist');
    if (!el || !c) return;
    const list = filteredProducts();
    const counts = {};
    c.items.forEach(l => { counts[l.pid] = (counts[l.pid] || 0) + l.qty; });
    if (!list.length) {
      el.innerHTML = `<p class="empty big">Nada encontrado para “${esc(ui.q)}”.</p>`;
      return;
    }
    let html = '', lastCat = null;
    list.forEach(p => {
      if (p.cat !== lastCat) {
        lastCat = p.cat;
        const cat = CAT_BY_ID[p.cat];
        html += `<h3 class="cat-head">${cat.icon} ${esc(cat.name)}</h3>`;
      }
      const n = counts[p.id] || 0;
      const quick = p.quick && p.addons.find(a => a.id === p.quick);
      const required = (p.groups || []).some(g => g.required);
      html += `
        <div class="prod ${n ? 'in-cart' : ''}">
          <button class="prod-info" data-action="prod-open" data-pid="${p.id}">
            <span class="prod-name">${esc(p.name)}</span>
            ${p.desc ? `<span class="prod-desc">${esc(p.desc)}</span>` : ''}
            <span class="prod-price">${money(p.price)}${required ? ' <em class="tag">escolher recheio</em>' : ''}</span>
          </button>
          <div class="prod-side">
            <div class="stepper">
              ${n ? `<button class="st-btn" data-action="prod-dec" data-pid="${p.id}" aria-label="Remover um">${icon('minus')}</button><span class="st-n">${n}</span>` : ''}
              <button class="st-btn st-plus" data-action="prod-inc" data-pid="${p.id}" aria-label="Adicionar ${esc(p.name)}">${icon('plus')}</button>
            </div>
            ${quick ? `<button class="quick" data-action="prod-quick" data-pid="${p.id}">+ ${esc(quick.name)} <b>${money(p.price + quick.price)}</b></button>` : ''}
          </div>
        </div>`;
    });
    el.innerHTML = html;
  }

  function renderCartBar(c) {
    const el = $('#cartbar');
    if (!el || !c) return;
    const n = itemCount(c);
    const pend = pendingCount(c);
    el.innerHTML = n || pend
      ? `<div class="cartbar-row">
          <button class="send-btn ${pend ? 'has-pending' : ''}" data-action="send-kitchen" ${pend ? '' : 'disabled'}>
            ${icon(pend ? 'send' : 'check')}<span>${pend ? `Enviar <b>${pend}</b>` : 'Enviado'}</span>
          </button>
          <button class="cartbar-btn" data-action="nav" data-to="#/r/${c.id}">
            <span class="cb-count">${n}</span><span class="cb-txt">Comanda</span><strong>${money(totals(c).total)}</strong>
          </button>
        </div>`
      : `<div class="cartbar-hint">Toque em <b>+</b> para lançar itens na ${esc(shortLabel(c))}</div>`;
  }

  // Na montagem, redesenha só a lista (mantém busca e rolagem); nas outras telas, tudo
  function rerender() {
    if (parseRoute().name === 'builder') refreshBuilder(); else render();
  }

  function refreshBuilder() {
    const c = state.comandas[currentCid];
    renderProducts(c);
    renderCartBar(c);
  }

  function quickAdd(pid, addonId) {
    const c = state.comandas[currentCid];
    const p = PRODUCT_BY_ID[pid];
    if (!c || !p) return;
    if ((p.groups || []).some(g => g.required)) { openItemSheet(pid); return; }
    const snap = snapshot(c);
    const line = makeLine(p, { addonIds: addonId ? [addonId] : [] });
    addLine(c, line);
    vibrate();
    refreshBuilder();
    toast(`+1 ${p.name}${addonId ? ' · ' + line.addons[0].name : ''}`, { undo: () => restoreItems(c.id, snap) });
  }

  function decProduct(pid) {
    const c = state.comandas[currentCid];
    if (!c) return;
    for (let i = c.items.length - 1; i >= 0; i--) {
      if (c.items[i].pid === pid) {
        c.items[i].qty--;
        if (c.items[i].qty <= 0) c.items.splice(i, 1);
        break;
      }
    }
    save();
    vibrate(6);
    refreshBuilder();
  }

  /* ---------------------------------------------------------- item sheet */
  function openItemSheet(pid, editUid) {
    const c = state.comandas[currentCid];
    const p = PRODUCT_BY_ID[pid];
    if (!c || !p) return;
    const editing = editUid ? c.items.find(l => l.uid === editUid) : null;
    const d = {
      choice: editing && editing.choice ? editing.choice.name : null,
      addons: new Set(editing ? editing.addons.map(a => a.id) : []),
      chips: new Set(editing ? editing.chips : []),
      note: editing ? editing.note : '',
      qty: editing ? editing.qty : 1,
    };
    const groups = p.groups || [];
    const chips = p.notes ? NOTE_SETS[p.notes] : [];

    const body = `
      ${p.desc ? `<p class="sheet-desc">${esc(p.desc)}</p>` : ''}
      ${groups.map((g, gi) => `
        <div class="opt">
          <div class="opt-title">${esc(g.name)} ${g.required ? '<span class="req">Obrigatório</span>' : ''}</div>
          <div class="chip-row">${g.choices.map(ch => `<button class="chip chip-lg ${d.choice === ch.name ? 'is-on' : ''}" data-sheet="choice" data-g="${gi}" data-val="${esc(ch.name)}">${esc(ch.name)}${ch.price ? ' +' + money(ch.price) : ''}</button>`).join('')}</div>
        </div>`).join('')}
      ${(p.addons || []).length ? `
        <div class="opt">
          <div class="opt-title">Acréscimos</div>
          ${p.addons.map(a => `<button class="addon ${d.addons.has(a.id) ? 'is-on' : ''}" data-sheet="addon" data-val="${a.id}">
            <span class="addon-check">${icon('check')}</span><span class="addon-name">${esc(a.name)}</span><span class="addon-price">+ ${money(a.price)}</span></button>`).join('')}
        </div>` : ''}
      ${chips.length ? `
        <div class="opt">
          <div class="opt-title">Observações rápidas</div>
          <div class="chip-row">${chips.map(x => `<button class="chip ${d.chips.has(x) ? 'is-on' : ''}" data-sheet="chip" data-val="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        </div>` : ''}
      <div class="opt">
        <label class="opt-title" for="item-note">Outra observação</label>
        <input id="item-note" class="input" maxlength="80" autocomplete="off" placeholder="Ex.: molho à parte, sem gelo…" value="${esc(d.note)}">
      </div>`;

    const footer = `
      <div class="sheet-foot-row">
        ${editing ? `<button class="icon-btn icon-btn-danger" data-sheet="remove" aria-label="Remover item">${icon('trash')}</button>` : ''}
        <div class="stepper stepper-lg">
          <button class="st-btn" data-sheet="qdec" aria-label="Diminuir">${icon('minus')}</button>
          <span class="st-n" id="sq">${d.qty}</span>
          <button class="st-btn" data-sheet="qinc" aria-label="Aumentar">${icon('plus')}</button>
        </div>
        <button class="btn btn-primary grow" data-sheet="confirm" id="sconfirm"></button>
      </div>`;

    openSheet({
      title: p.name,
      subtitle: money(p.price),
      body, footer,
      onMount: root => { update(root); },
      onClick(el, root) {
        const a = el.dataset.sheet;
        if (a === 'choice') { d.choice = d.choice === el.dataset.val && !groups[el.dataset.g].required ? null : el.dataset.val; }
        if (a === 'addon') { d.addons.has(el.dataset.val) ? d.addons.delete(el.dataset.val) : d.addons.add(el.dataset.val); }
        if (a === 'chip') { d.chips.has(el.dataset.val) ? d.chips.delete(el.dataset.val) : d.chips.add(el.dataset.val); }
        if (a === 'qinc') d.qty = Math.min(99, d.qty + 1);
        if (a === 'qdec') d.qty = Math.max(1, d.qty - 1);
        if (a === 'remove') { removeLine(c, editing.uid); closeSheet(); return; }
        if (a === 'confirm') { confirm(root); return; }
        update(root);
      },
    });

    function unitPrice() {
      let u = p.price;
      (p.addons || []).forEach(a => { if (d.addons.has(a.id)) u += a.price; });
      groups.forEach(g => g.choices.forEach(ch => { if (ch.name === d.choice) u += ch.price; }));
      return u;
    }
    function update(root) {
      $$('[data-sheet="choice"]', root).forEach(b => b.classList.toggle('is-on', b.dataset.val === d.choice));
      $$('[data-sheet="addon"]', root).forEach(b => b.classList.toggle('is-on', d.addons.has(b.dataset.val)));
      $$('[data-sheet="chip"]', root).forEach(b => b.classList.toggle('is-on', d.chips.has(b.dataset.val)));
      $('#sq', root).textContent = d.qty;
      const missing = groups.some(g => g.required && !g.choices.some(ch => ch.name === d.choice));
      const btn = $('#sconfirm', root);
      btn.disabled = missing;
      btn.innerHTML = missing ? 'Escolha o recheio' : `${editing ? 'Salvar' : 'Adicionar'} · ${money(unitPrice() * d.qty)}`;
    }
    function confirm(root) {
      d.note = $('#item-note', root).value;
      let choice = null;
      groups.forEach(g => g.choices.forEach(ch => { if (ch.name === d.choice) choice = ch; }));
      const snap = snapshot(c);
      const line = makeLine(p, { choice, addonIds: [...d.addons], chips: [...d.chips], note: d.note, qty: d.qty });
      if (editing) {
        const idx = c.items.findIndex(l => l.uid === editing.uid);
        c.items.splice(idx, 1);
        const k = lineKey(line);
        const same = c.items.find(l => lineKey(l) === k);
        if (same) same.qty += line.qty; else c.items.splice(idx, 0, line);
        save();
      } else {
        addLine(c, line);
      }
      vibrate();
      closeSheet();
      rerender();
      toast(editing ? 'Item atualizado' : `+${d.qty} ${p.name}`, { undo: () => restoreItems(c.id, snap) });
    }
  }

  function removeLine(c, luid) {
    const snap = snapshot(c);
    const l = c.items.find(x => x.uid === luid);
    c.items = c.items.filter(x => x.uid !== luid);
    save();
    rerender();
    if (l) toast(`Removido: ${l.name}`, { undo: () => restoreItems(c.id, snap) });
  }

  /* =============================================================== RESUMO */
  function renderResumo(c) {
    const t = totals(c);
    const n = itemCount(c);
    const lines = c.items.map(l => {
      const desc = lineDesc(l), notes = lineNotes(l);
      return `
      <div class="line">
        <div class="stepper stepper-sm">
          <button class="st-btn" data-action="line-dec" data-uid="${l.uid}" aria-label="Diminuir">${icon(l.qty === 1 ? 'trash' : 'minus')}</button>
          <span class="st-n">${l.qty}</span>
          <button class="st-btn" data-action="line-inc" data-uid="${l.uid}" aria-label="Aumentar">${icon('plus')}</button>
        </div>
        <button class="line-info" data-action="line-edit" data-uid="${l.uid}">
          <span class="line-name">${esc(l.name)} ${(() => {
            const sq = sentQtyOf(c, l);
            if (sq >= l.qty) return `<em class="kbadge kb-sent">${icon('check')}enviado</em>`;
            return `<em class="kbadge kb-new">${l.qty - sq} ${l.qty - sq === 1 ? 'novo' : 'novos'}</em>`;
          })()}</span>
          ${desc.length ? `<span class="line-add">${esc(desc.join(' · '))}</span>` : ''}
          ${notes.length ? `<span class="line-note">${esc(notes.join(' · '))}</span>` : ''}
          <span class="line-unit">${l.qty > 1 ? l.qty + ' × ' + money(lineUnit(l)) : ''}</span>
        </button>
        <div class="line-total">${money(lineTotal(l))}</div>
      </div>`;
    }).join('');

    view.innerHTML = `
      <div class="sticky-head">
        <header class="bar">
          <button class="icon-btn" data-action="nav" data-to="#/c/${c.id}" aria-label="Voltar para itens">${icon('back')}</button>
          <button class="bar-title" data-action="rename" aria-label="Nomear"><strong>${esc(shortLabel(c))} ${icon('edit', 'ic-sm')}</strong>
            <small>Resumo · aberta ${hhmm(c.createdAt)} (${ago(c.createdAt)})${c.waiter ? ' · ' + esc(c.waiter) : ''}</small></button>
          <button class="icon-btn" data-action="nav" data-to="#/" aria-label="Mesas">${icon('grid')}</button>
        </header>
      </div>

      <div class="resumo">
        <div class="row-actions">
          <button class="btn btn-soft btn-sm ${c.status === 'closing' ? 'is-warn' : ''}" data-action="toggle-closing">${icon('bell')} ${c.status === 'closing' ? 'Aguardando conta' : 'Pediu a conta'}</button>
          <button class="btn btn-soft btn-sm" data-action="rename">${icon('edit')} Nomear</button>
          <button class="btn btn-soft btn-sm" data-action="move-comanda">${icon('swap')} Trocar</button>
          <button class="btn btn-soft btn-sm" data-action="copy-comanda">${icon('copy')} Copiar</button>
        </div>

        ${(() => {
          const d = kitchenDiff(c);
          if (!d.pending) return c.sends && c.sends.length
            ? `<div class="kitchen ok">${icon('check')}<span>Tudo enviado para a cozinha${c.lastSentAt ? ' · ' + hhmm(c.lastSentAt) : ''}</span></div>` : '';
          const na = d.add.reduce((s, i) => s + i.qty, 0), nc = d.cancel.reduce((s, i) => s + i.qty, 0);
          return `<div class="kitchen">
            <div class="kitchen-txt"><strong>${na ? `${na} ${na === 1 ? 'item novo' : 'itens novos'}` : ''}${na && nc ? ' + ' : ''}${nc ? `${nc} p/ cancelar` : ''}</strong>
              <small>ainda não ${na + nc === 1 ? 'foi' : 'foram'} para a cozinha</small></div>
            <button class="btn btn-accent" data-action="send-kitchen">${icon('send')} Enviar</button>
          </div>`;
        })()}

        <section class="card">
          <div class="card-head"><h2>Itens <span class="muted">(${n})</span></h2>
            <button class="btn btn-ghost btn-sm" data-action="nav" data-to="#/c/${c.id}">${icon('plus')} Adicionar</button></div>
          ${lines || `<p class="empty">Nenhum item lançado ainda.</p>`}
        </section>

        ${c.sends && c.sends.length ? `
        <section class="card">
          <h2>Envios à cozinha</h2>
          ${c.sends.map(s => `
            <div class="send-row">
              <div><strong>Pedido #${s.number}</strong>
                <small>${hhmm(s.at)} · ${s.sections.map(x => x.items.reduce((a, i) => a + i.qty, 0) + ' ' + (x.cancel ? 'cancel.' : x.title === 'COZINHA' ? 'cozinha' : 'bar')).join(' · ')}</small></div>
              <button class="btn btn-soft btn-sm" data-action="reprint" data-n="${s.number}">${icon('printer')} Reimprimir</button>
            </div>`).join('')}
        </section>` : ''}

        <section class="card">
          <div class="trow"><span>Subtotal</span><strong id="t-sub">${money(t.sub)}</strong></div>
          <div class="trow trow-input">
            <span>Desconto</span>
            <div class="disc">
              <div class="seg">
                <button class="${c.discountType === 'brl' ? 'is-on' : ''}" data-action="disc-type" data-val="brl">R$</button>
                <button class="${c.discountType === 'pct' ? 'is-on' : ''}" data-action="disc-type" data-val="pct">%</button>
              </div>
              <input id="disc" class="input input-sm" inputmode="decimal" placeholder="0" value="${esc(c.discountInput)}">
            </div>
          </div>
          <div class="trow sub" id="t-disc-row" ${t.disc ? '' : 'hidden'}><span></span><span id="t-disc">${money(-t.disc)}</span></div>
          <div class="trow">
            <span>Taxa de serviço (${SERVICE_FEE_PERCENT}%)</span>
            <label class="switch"><input type="checkbox" id="fee" ${c.serviceFee ? 'checked' : ''}><span></span></label>
          </div>
          <div class="trow sub" id="t-fee-row" ${t.fee ? '' : 'hidden'}><span></span><span id="t-fee">+ ${money(t.fee)}</span></div>
          <div class="trow total"><span>Total</span><strong id="t-total">${money(t.total)}</strong></div>
          <div class="trow split">
            <span>Dividir por</span>
            <div class="stepper stepper-sm">
              <button class="st-btn" data-action="people" data-d="-1" aria-label="Menos pessoas">${icon('minus')}</button>
              <span class="st-n" id="people">${t.people}</span>
              <button class="st-btn" data-action="people" data-d="1" aria-label="Mais pessoas">${icon('plus')}</button>
            </div>
            <strong id="t-per" class="per">${t.people > 1 ? money(t.per) + ' / pessoa' : ''}</strong>
          </div>
        </section>

        <section class="card" id="pay-card">
          <h2>Pagamento</h2>
          <div class="pay-grid">
            ${PAYMENTS.map(p => `<button class="pay ${c.payment === p.id ? 'is-on' : ''}" data-action="pay" data-val="${p.id}">${p.name}</button>`).join('')}
          </div>
          <div class="cash" ${c.payment === 'dinheiro' ? '' : 'hidden'}>
            <label class="field-label" for="cash">Valor recebido</label>
            <div class="cash-row">
              <input id="cash" class="input" inputmode="decimal" placeholder="R$ 0,00" value="${esc(c.cashInput)}">
              <div class="change"><small>Troco</small><strong id="t-change">${t.cash ? money(Math.max(0, t.change)) : '—'}</strong></div>
            </div>
            <div class="chip-row mt">${[t.total, 2000, 5000, 10000].filter((v, i, a) => v > 0 && a.indexOf(v) === i)
              .map((v, i) => `<button class="chip" data-action="cash-quick" data-val="${v}">${i === 0 ? 'Exato' : money(v)}</button>`).join('')}</div>
          </div>
          <label class="field-label mt" for="fnote">Observação final</label>
          <input id="fnote" class="input" maxlength="120" placeholder="Ex.: cliente pagou parte no Pix…" value="${esc(c.finalNote)}">
        </section>
      </div>

      <div class="closebar">
        ${n ? `<button class="btn btn-primary btn-block btn-xl" data-action="close-comanda">
          ${icon('check')} Fechar comanda · <span id="close-total">${money(t.total)}</span>
        </button>` : `<button class="btn btn-soft btn-block btn-xl" data-action="free-comanda">
          ${icon('x')} Liberar ${c.kind === 'mesa' ? 'mesa' : 'comanda'} (sem itens)<span id="close-total" hidden></span>
        </button>`}
      </div>`;

    const updateTotals = () => {
      const tt = totals(c);
      $('#t-sub').textContent = money(tt.sub);
      $('#t-disc').textContent = money(-tt.disc);
      $('#t-disc-row').hidden = !tt.disc;
      $('#t-fee').textContent = '+ ' + money(tt.fee);
      $('#t-fee-row').hidden = !tt.fee;
      $('#t-total').textContent = money(tt.total);
      $('#close-total').textContent = money(tt.total);
      $('#people').textContent = tt.people;
      $('#t-per').textContent = tt.people > 1 ? money(tt.per) + ' / pessoa' : '';
      $('#t-change').textContent = tt.cash ? (tt.change >= 0 ? money(tt.change) : 'falta ' + money(-tt.change)) : '—';
    };
    resumoUpdate = updateTotals;
    $('#disc').addEventListener('input', e => { c.discountInput = e.target.value; save(); updateTotals(); });
    $('#fee').addEventListener('change', e => { c.serviceFee = e.target.checked; save(); updateTotals(); });
    $('#cash').addEventListener('input', e => { c.cashInput = e.target.value; save(); updateTotals(); });
    $('#fnote').addEventListener('input', e => { c.finalNote = e.target.value; save(); });
    updateTotals();
  }

  function closeComanda(c, force = false) {
    if (!c.items.length) return;
    if (!c.payment) {
      toast('Escolha a forma de pagamento');
      const pc = $('#pay-card');
      if (pc) { pc.scrollIntoView({ behavior: 'smooth', block: 'center' }); pc.classList.add('flash'); setTimeout(() => pc.classList.remove('flash'), 900); }
      return;
    }
    const notSent = kitchenDiff(c).add.reduce((s, i) => s + i.qty, 0);
    if (notSent && !force) {
      confirmSheet('Itens não enviados', `${notSent} ${notSent === 1 ? 'item desta comanda não foi enviado' : 'itens desta comanda não foram enviados'} para a cozinha. Fechar mesmo assim?`,
        'Fechar mesmo assim', () => closeComanda(c, true));
      return;
    }
    const t = totals(c);
    const entry = JSON.parse(JSON.stringify(c));
    entry.closedAt = now();
    entry.totals = { sub: t.sub, disc: t.disc, fee: t.fee, total: t.total };
    entry.closedBy = operatorName();
    entry.hid = uid();
    state.history.unshift(entry);
    delete state.comandas[c.id];
    save();
    currentCid = null;
    go('#/');
    toast(`${shortLabel(c)} fechada · ${money(t.total)}`, { undo: () => reopenFromHistory(entry.hid) });
  }

  function reopenFromHistory(hid) {
    const idx = state.history.findIndex(h => h.hid === hid);
    if (idx < 0) return;
    const h = state.history[idx];
    let id = h.id;
    if (state.comandas[id]) {
      if (h.kind === 'mesa') { toast(`Mesa ${h.number} já está ocupada. Libere-a antes de reabrir.`); return; }
      const n = state.avulsaSeq++;
      id = avulsaId(n); h.number = n;
    }
    const c = { ...h, id, status: 'open' };
    ['closedAt', 'totals', 'closedBy', 'hid'].forEach(k => delete c[k]);
    state.comandas[id] = c;
    state.history.splice(idx, 1);
    save();
    go('#/r/' + id);
    toast(`${shortLabel(c)} reaberta`);
  }

  function openRenameSheet(c) {
    const isMesa = c.kind === 'mesa';
    openSheet({
      title: 'Nomear ' + (isMesa ? 'Mesa ' + c.number : 'Avulsa ' + c.number),
      body: `
        <div class="opt">
          <label class="opt-title" for="rn-name">Nome desta comanda</label>
          <input id="rn-name" class="input" maxlength="24" autocomplete="off" placeholder="Cliente, grupo, aniversário…" value="${esc(c.name)}">
          <p class="muted small">Aparece no card, no resumo e no ticket da cozinha. Some quando a comanda é fechada.</p>
          <div class="chip-row">${['Família', 'Aniversário', 'Viagem', 'Reservada'].map(x => `<button class="chip" data-sheet="rn-quick" data-val="${x}">${x}</button>`).join('')}</div>
        </div>
        ${isMesa ? `
        <div class="opt">
          <label class="opt-title" for="rn-fixed">Nome fixo da mesa</label>
          <input id="rn-fixed" class="input" maxlength="18" autocomplete="off" placeholder="Ex.: Varanda, Salão 2, Calçada" value="${esc(tableName(c.number))}">
          <p class="muted small">Fica gravado na Mesa ${c.number} mesmo depois de fechar.</p>
        </div>` : ''}`,
      footer: `<button class="btn btn-primary btn-block" data-sheet="rn-save">Salvar</button>`,
      onMount(root) {
        const i = $('#rn-name', root);
        setTimeout(() => i.focus(), 150);
        root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) saveNames(root); });
      },
      onClick(el, root) {
        if (el.dataset.sheet === 'rn-quick') $('#rn-name', root).value = el.dataset.val;
        if (el.dataset.sheet === 'rn-save') saveNames(root);
      },
    });
    function saveNames(root) {
      c.name = $('#rn-name', root).value.trim();
      const f = $('#rn-fixed', root);
      if (f) setTableName(c.number, f.value);
      save();
      closeSheet();
      render();
      toast('Nome salvo');
    }
  }
  function setTableName(n, name) {
    const names = state.settings.tableNames || (state.settings.tableNames = {});
    name = String(name || '').trim();
    if (name) names[n] = name; else delete names[n];
  }

  // Ajustes → nomes fixos de todas as mesas de uma vez
  function openTableNamesSheet() {
    let rows = '';
    for (let n = 1; n <= state.settings.tableCount; n++) {
      rows += `<label class="tn-row"><span>Mesa ${n}</span><input class="input input-sm2" data-n="${n}" maxlength="18" placeholder="—" value="${esc(tableName(n))}"></label>`;
    }
    openSheet({
      title: 'Nomes das mesas',
      subtitle: 'Opcional — ex.: Varanda, Salão, Calçada',
      body: `<div class="tn-list">${rows}</div>`,
      footer: `<button class="btn btn-primary btn-block" data-sheet="tn-save">Salvar nomes</button>`,
      onClick(el, root) {
        if (el.dataset.sheet !== 'tn-save') return;
        $$('input[data-n]', root).forEach(i => setTableName(+i.dataset.n, i.value));
        save(); closeSheet(); render(); toast('Nomes das mesas salvos');
      },
    });
  }

  function openMoveSheet(c) {
    let free = '';
    for (let n = 1; n <= state.settings.tableCount; n++) {
      if (!state.comandas['M' + n]) free += `<button class="tcard is-free tcard-sm" data-sheet="move" data-n="${n}"><span class="tnum">${n}</span>${tableName(n) ? `<span class="tname">${esc(tableName(n))}</span>` : ''}</button>`;
    }
    openSheet({
      title: 'Trocar para qual mesa?',
      subtitle: 'Atual: ' + shortLabel(c),
      body: `<div class="tgrid tgrid-sm">${free || '<p class="empty">Nenhuma mesa livre.</p>'}</div>`,
      onClick(el) {
        if (el.dataset.sheet !== 'move') return;
        const n = +el.dataset.n;
        const old = c.id;
        delete state.comandas[old];
        c.id = 'M' + n; c.kind = 'mesa'; c.number = n;
        state.comandas[c.id] = c;
        save();
        closeSheet();
        currentCid = c.id;
        go('#/r/' + c.id, true);
        toast('Comanda movida para Mesa ' + n);
      },
    });
  }

  function comandaText(c, t = totals(c)) {
    const out = [`BORBA COMANDAS — ${shortLabel(c)}`, `Aberta ${hhmm(c.createdAt)}${c.waiter ? ' · ' + c.waiter : ''}`, ''];
    c.items.forEach(l => {
      out.push(`${l.qty}x ${l.name}${lineDesc(l).length ? ' (' + lineDesc(l).join(', ') + ')' : ''} — ${money(lineTotal(l))}`);
      const nt = lineNotes(l);
      if (nt.length) out.push('   obs: ' + nt.join(', '));
    });
    out.push('', `Subtotal: ${money(t.sub)}`);
    if (t.disc) out.push(`Desconto: ${money(-t.disc)}`);
    if (t.fee) out.push(`Serviço ${SERVICE_FEE_PERCENT}%: ${money(t.fee)}`);
    out.push(`TOTAL: ${money(t.total)}`);
    if ((c.people || 1) > 1) out.push(`Dividido por ${c.people}: ${money(Math.ceil(t.total / c.people))} cada`);
    if (c.finalNote) out.push('Obs.: ' + c.finalNote);
    return out.join('\n');
  }

  /* ------------------------------------------- ticket / impressora (cozinha) */
  function buildTicket(c, diff) {
    const sections = [];
    const food = diff.add.filter(i => i.station === 'cozinha');
    const drinks = diff.add.filter(i => i.station !== 'cozinha');
    const cancel = diff.cancel.filter(i => TICKET_INCLUDE_DRINKS || i.station === 'cozinha');
    if (food.length) sections.push({ title: 'COZINHA', items: food });
    if (TICKET_INCLUDE_DRINKS && drinks.length) sections.push({ title: 'BAR / BEBIDAS', items: drinks });
    if (cancel.length) sections.push({ title: '*** CANCELAR ***', items: cancel, cancel: true });
    return {
      number: state.ticketSeq, comandaId: c.id, table: shortLabel(c),
      waiter: operatorName() || c.waiter || '', at: now(), sections, reprint: false,
    };
  }

  // Impressoras térmicas baratas não entendem acentos em UTF-8: troca "ã" por "a" etc.
  const ascii = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[–—·]/g, '-').replace(/[^\x20-\x7e]/g, '');
  const ticketCols = () => (paperMm() >= 80 ? 48 : 32);
  // Quebra o texto em linhas de até "w" colunas; as linhas seguintes recebem "indent"
  function wrap(text, w, indent = '') {
    const t = ascii(text);
    const lead = t.match(/^\s*/)[0]; // recuo da primeira linha é mantido
    const out = []; let line = lead;
    t.trim().split(/\s+/).filter(Boolean).forEach(word => {
      const lim = out.length ? w - indent.length : w;
      if (line.trim() && (line + ' ' + word).length > lim) { out.push(line); line = word; }
      else line = line.trim() ? line + ' ' + word : line + word;
    });
    if (line.trim()) out.push(line);
    return out.map((l, i) => (i ? indent : '') + l);
  }

  // Texto puro (monoespaçado, sem acentos) — enviado junto no webhook
  function ticketText(t) {
    const W = ticketCols();
    const hr = '-'.repeat(W);
    const center = x => ' '.repeat(Math.max(0, Math.floor((W - x.length) / 2))) + x;
    const out = [center('BORBA COMANDAS'), center(`PEDIDO #${t.number}${t.reprint ? ' (REIMPRESSAO)' : ''}`), hr,
      ...wrap(t.table.toUpperCase(), W),
      ascii(`${new Date(t.at).toLocaleDateString('pt-BR')} ${hhmm(t.at)}${t.waiter ? '  Garcom: ' + t.waiter : ''}`)];
    t.sections.forEach(sec => {
      out.push(hr, center(ascii(sec.title)), hr);
      sec.items.forEach(i => {
        out.push(...wrap(`${i.qty}x ${i.name.toUpperCase()}`, W, '   '));
        i.desc.forEach(d => out.push(...wrap('   ' + d, W, '   ')));
        i.notes.forEach(n => out.push(...wrap('   > ' + n.toUpperCase(), W, '     ')));
      });
    });
    out.push(hr, '', '', '');
    return out.join('\n');
  }

  /* Ticket em ESC/POS (linguagem padrão das térmicas Bluetooth/USB): negrito,
   * letra dupla para mesa e itens, faixa invertida no CANCELAR, avanço e corte. */
  function ticketEscPos(t) {
    const W = ticketCols();
    const b = [];
    const ESC = 0x1b, GS = 0x1d;
    const cmd = (...x) => b.push(...x);
    const txt = x => { for (const ch of ascii(x)) b.push(ch.charCodeAt(0)); b.push(0x0a); };
    const align = n => cmd(ESC, 0x61, n);           // 0 esq, 1 centro
    const bold = on => cmd(ESC, 0x45, on ? 1 : 0);
    const size = n => cmd(GS, 0x21, n);             // 0x00 normal, 0x01 alto, 0x11 alto+largo
    const invert = on => cmd(GS, 0x42, on ? 1 : 0);
    const hr = () => txt('-'.repeat(W));

    cmd(ESC, 0x40);                                  // reinicia a impressora
    align(1); bold(true); size(0x11); txt('BORBA COMANDAS'); size(0);
    txt(`PEDIDO #${t.number}${t.reprint ? ' (REIMPRESSAO)' : ''}`); bold(false);
    align(0); hr();
    bold(true); size(0x01); wrap(t.table.toUpperCase(), W).forEach(txt); size(0); bold(false);
    txt(`${new Date(t.at).toLocaleDateString('pt-BR')} ${hhmm(t.at)}${t.waiter ? '  Garcom: ' + t.waiter : ''}`);
    t.sections.forEach(sec => {
      hr(); align(1); bold(true);
      if (sec.cancel) invert(true);
      txt(` ${sec.title} `);
      if (sec.cancel) invert(false);
      bold(false); align(0); hr();
      sec.items.forEach(i => {
        bold(true); size(0x01); wrap(`${i.qty}x ${i.name.toUpperCase()}`, W, '   ').forEach(txt); size(0); bold(false);
        i.desc.forEach(d => wrap('   ' + d, W, '   ').forEach(txt));
        bold(true); i.notes.forEach(n => wrap('   > ' + n.toUpperCase(), W, '     ').forEach(txt)); bold(false);
      });
    });
    hr(); align(1); txt(`fim do pedido #${t.number}`); align(0);
    cmd(ESC, 0x64, 4);                               // avança 4 linhas
    cmd(GS, 0x56, 0x42, 0x00);                       // corta o papel (se a impressora tiver guilhotina)
    return Uint8Array.from(b);
  }
  const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  const toBase64 = bytes => { let bin = ''; bytes.forEach(x => { bin += String.fromCharCode(x); }); return btoa(bin); };

  // HTML do ticket para impressão pelo navegador (bobina térmica)
  function ticketHtml(t) {
    return `
      <div class="ticket" style="--paper:${paperMm()}mm">
        <div class="tk-head"><strong>BORBA COMANDAS</strong><span>PEDIDO #${t.number}${t.reprint ? ' · REIMPRESSÃO' : ''}</span></div>
        <div class="tk-table">${esc(t.table)}</div>
        <div class="tk-meta">${new Date(t.at).toLocaleDateString('pt-BR')} ${hhmm(t.at)}${t.waiter ? ' · Garçom: ' + esc(t.waiter) : ''}</div>
        ${t.sections.map(s => `
          <div class="tk-sec ${s.cancel ? 'tk-cancel' : ''}">${esc(s.title)}</div>
          ${s.items.map(i => `
            <div class="tk-item"><b>${i.qty}x</b> ${esc(i.name)}</div>
            ${i.desc.map(d => `<div class="tk-sub">${esc(d)}</div>`).join('')}
            ${i.notes.map(n => `<div class="tk-note">&gt; ${esc(n)}</div>`).join('')}`).join('')}`).join('')}
        <div class="tk-end">— fim do pedido #${t.number} —</div>
      </div>`;
  }

  /* PONTO DE INTEGRAÇÃO COM A IMPRESSORA.
   * Recebe o ticket e devolve true se foi entregue. Para outro tipo de
   * impressora, acrescente um "case" aqui (e um valor novo em PRINT_MODE). */
  const deliverTicket = t => deliver({
    text: ticketText(t), bytes: ticketEscPos(t), html: ticketHtml(t), extra: { ticket: t }, copies: PRINT_COPIES,
    failMsg: ' Nada foi marcado como enviado.',
  });
  // Usado pelos pedidos da cozinha e pelos relatórios
  async function deliver({ text, bytes, html, extra, copies: nCopies, failMsg = '' }, mode = printMode()) {
    switch (mode) {
      case 'none':
        return true;
      case 'webhook':
        try {
          const r = await fetch(PRINT_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...extra, text, escposBase64: toBase64(bytes), copies: nCopies, paperMm: paperMm() }),
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return true;
        } catch (e) {
          toast('Impressora não respondeu (' + e.message + ').' + failMsg);
          return false;
        }
      case 'rawbt': {
        /* Android + app RawBT (Play Store), que fala com a impressora Bluetooth.
         * Se o RawBT não estiver instalado, o Android abre a página dele na loja. */
        const one = bytes;
        const copies = Math.max(1, nCopies);
        const all = new Uint8Array(one.length * copies);
        for (let i = 0; i < copies; i++) all.set(one, i * one.length);
        const data = toBase64(all);
        const url = /Android/i.test(navigator.userAgent)
          ? 'intent:base64,' + data + '#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;'
          : 'rawbt:base64,' + data;
        if (inFrame) {
          // Dentro do link do Claude (moldura): abre por um link comum, sem tirar o app da tela
          const a = document.createElement('a');
          a.href = url; a.target = '_blank'; a.rel = 'noopener';
          document.body.appendChild(a); a.click(); a.remove();
        } else {
          window.location.href = url;
        }
        return true;
      }
      default: { // 'browser'
        const root = $('#print-root');
        root.innerHTML = html;
        await new Promise(r => setTimeout(r, 50));
        try { window.print(); } catch (e) { /* bloqueado */ }
        if (inFrame) toast('Se a janela de impressão não abriu, use o modo RawBT em Ajustes.');
        return true;
      }
    }
  }

  let sending = false;
  async function sendToKitchen(c) {
    if (sending) return;
    const diff = kitchenDiff(c);
    if (!diff.pending) { toast('Nada novo para enviar'); return; }
    const t = buildTicket(c, diff);
    const snapshotAgg = aggregate(c); // o que está sendo enviado agora
    sending = true;
    let ok = true;
    try { if (t.sections.length) ok = await deliverTicket(t); } finally { sending = false; }
    if (!ok) return;
    const cc = state.comandas[c.id] || c;
    cc.sent = snapshotAgg;
    if (t.sections.length) {
      state.ticketSeq++;
      cc.sends = [t, ...(cc.sends || [])].slice(0, 30);
    }
    cc.lastSentAt = now();
    save();
    rerender();
    vibrate(20);
    const n = diff.add.reduce((s, i) => s + i.qty, 0);
    toast(t.sections.length ? `Pedido #${t.number} enviado${n ? ` · ${n} ${n === 1 ? 'item' : 'itens'}` : ''}` : 'Itens marcados como enviados');
  }

  async function reprintTicket(c, number) {
    const t = (c.sends || []).find(s => s.number === +number);
    if (!t) return;
    if (await deliverTicket({ ...t, reprint: true })) toast(`Pedido #${t.number} reimpresso`);
  }

  async function copyText(text, okMsg = 'Copiado') {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e2) { toast('Não foi possível copiar'); ta.remove(); return; }
      ta.remove();
    }
    toast(okMsg);
  }

  /* ============================================================ HISTÓRICO */
  function renderHistorico() {
    const H = state.history;
    const total = H.reduce((s, h) => s + h.totals.total, 0);
    const byPay = PAYMENTS.map(p => ({ ...p, v: H.filter(h => h.payment === p.id).reduce((s, h) => s + h.totals.total, 0), n: H.filter(h => h.payment === p.id).length }));
    const items = H.reduce((s, h) => s + h.items.reduce((a, l) => a + l.qty, 0), 0);

    const list = H.map(h => `
      <details class="hist">
        <summary>
          <div class="hist-main"><strong>${esc(shortLabel(h))}</strong>
            <small>${hhmm(h.createdAt)} → ${hhmm(h.closedAt)} · ${esc(PAYMENTS.find(p => p.id === h.payment)?.name || '—')}${h.closedBy ? ' · ' + esc(h.closedBy) : ''}</small></div>
          <strong class="hist-total">${money(h.totals.total)}</strong>
        </summary>
        <div class="hist-body">
          ${h.items.map(l => `<div class="hl"><span>${l.qty}× ${esc(l.name)}${lineDesc(l).length ? ' <em>(' + esc(lineDesc(l).join(', ')) + ')</em>' : ''}${lineNotes(l).length ? `<small>${esc(lineNotes(l).join(' · '))}</small>` : ''}</span><span>${money(lineTotal(l))}</span></div>`).join('')}
          ${h.totals.disc ? `<div class="hl muted"><span>Desconto</span><span>${money(-h.totals.disc)}</span></div>` : ''}
          ${h.totals.fee ? `<div class="hl muted"><span>Serviço</span><span>${money(h.totals.fee)}</span></div>` : ''}
          ${h.finalNote ? `<p class="muted small">Obs.: ${esc(h.finalNote)}</p>` : ''}
          <button class="btn btn-soft btn-sm mt" data-action="reopen" data-hid="${h.hid}">Reabrir comanda</button>
        </div>
      </details>`).join('');

    view.innerHTML = `
      ${brandHeader()}
      <div class="sec-row"><h2 class="sec-title">Turno atual</h2><small class="muted">desde ${hhmm(state.shiftStartedAt)} · ${new Date(state.shiftStartedAt).toLocaleDateString('pt-BR')}</small></div>
      <section class="kpis">
        <div class="kpi"><small>Faturado</small><strong>${money(total)}</strong></div>
        <div class="kpi"><small>Comandas</small><strong>${H.length}</strong></div>
        <div class="kpi"><small>Ticket médio</small><strong>${money(H.length ? Math.round(total / H.length) : 0)}</strong></div>
      </section>
      <section class="card">
        <div class="pay-sum">${byPay.map(p => `<div><small>${p.name} (${p.n})</small><strong>${money(p.v)}</strong></div>`).join('')}</div>
        <p class="muted small">${items} itens vendidos</p>
      </section>
      <div class="sec-row"><h2 class="sec-title">Comandas fechadas</h2></div>
      <section class="hist-list">${list || '<p class="empty">Nenhuma comanda fechada neste turno.</p>'}</section>
      <div class="row-actions center">
        <button class="btn btn-soft" data-action="shift-report" ${H.length ? '' : 'disabled'}>${icon('printer')} Relatório</button>
        <button class="btn btn-danger-soft" data-action="end-shift">Encerrar o dia</button>
      </div>
      ${loadLastReport() ? `<div class="row-actions center"><button class="btn btn-soft btn-sm" data-action="last-report">${icon('clock')} Relatório do último dia encerrado</button></div>` : ''}
      ${tabbar('historico')}`;
  }

  /* ----------------------------------------------- relatórios: imprimir / salvar
   * O relatório é uma lista de linhas simples, usada igual na bobina, no PDF e na cópia:
   * { h: título } · { s: seção } · { c: texto centralizado } · { l, r, b }: esquerda, direita, negrito */
  const LAST_REPORT_KEY = 'marcosLanches.lastReport';
  function loadLastReport() {
    try { const r = JSON.parse(localStorage.getItem(LAST_REPORT_KEY) || 'null'); return r && Array.isArray(r.lines) ? r : null; }
    catch (e) { return null; }
  }
  function reportLines(R, periodo, comLucro) {
    const L = [{ h: 'BORBA COMANDAS' }, { c: 'RELATÓRIO DO DIA' }, { c: periodo }, { s: 'RESUMO' }];
    const kv = (l, r, b) => L.push({ l, r: String(r), b: !!b });
    kv('Comandas fechadas', R.n); kv('Itens vendidos', R.itens);
    kv('Vendas em produtos', money(R.sub));
    if (R.disc) kv('Descontos', money(-R.disc));
    if (comLucro) { kv('Vendas líquidas', money(R.liquido)); kv('Custo dos produtos', money(-R.custo)); kv(`Lucro estimado (${pct(R.lucro, R.liquido)})`, money(R.lucro), true); }
    if (R.fee) kv('Taxa de serviço', money(R.fee));
    kv('Ticket médio', money(R.n ? Math.round(R.total / R.n) : 0));
    kv('FATURAMENTO', money(R.total), true);
    L.push({ s: 'PAGAMENTOS' });
    Object.entries(R.pay).forEach(([k, p]) => kv(`${PAY_NAME(k)} (${p.n})`, money(p.v)));
    L.push({ s: 'GARÇONS' });
    Object.values(R.garcons).sort((a, b) => b.total - a.total).forEach(g => {
      kv(g.name, money(g.total), true);
      L.push({ l: `  ${g.n} ${g.n === 1 ? 'comanda' : 'comandas'}, ${g.itens} ${g.itens === 1 ? 'item' : 'itens'}` });
      if (g.fee) kv('  Taxa de serviço', money(g.fee));
    });
    L.push({ s: 'PRODUTOS' });
    Object.values(R.produtos).sort((a, b) => b.receita - a.receita).forEach(p => kv(`${p.qty}x ${p.name}`, money(p.receita)));
    if (comLucro && R.semCusto.size) L.push({ l: `Atenção: ${R.semCusto.size} produto(s) sem custo cadastrado; o lucro real é menor.` });
    return L;
  }
  // Só os caracteres que a fonte do PDF e a cópia aceitam (mantém acentos)
  const latin = s => String(s == null ? '' : s).replace(/[\u2212\u2013\u2014]/g, '-').replace(/\u00a0/g, ' ').replace(/[^\x20-\x7e\u00a1-\u00ff]/g, '');
  const termica = s => ascii(latin(s)); // sem acentos, mas mantém o sinal de menos dos valores
  // Linhas em colunas fixas (W caracteres). "fmt" = termica (bobina) ou latin (PDF, cópia)
  function monoLines(lines, W, fmt) {
    const out = [];
    const center = x => ' '.repeat(Math.max(0, Math.floor((W - x.length) / 2))) + x;
    lines.forEach(x => {
      if (x.h) { out.push({ t: center(fmt(x.h)), b: true, h: true }); return; }
      if (x.c) { out.push({ t: center(fmt(x.c)) }); return; }
      if (x.s) { out.push({ t: '-'.repeat(W), hr: true }, { t: fmt(x.s), b: true }); return; }
      const r = x.r ? fmt(x.r) : '';
      const lim = W - (r ? r.length + 1 : 0);
      let l = fmt(x.l);
      while (l.length > lim) { // nome comprido: continua na linha de baixo
        let cut = l.lastIndexOf(' ', lim); if (cut <= 3) cut = lim;
        out.push({ t: l.slice(0, cut), b: x.b }); l = '   ' + l.slice(cut).trim();
      }
      out.push({ t: r ? l.padEnd(W - r.length) + r : l, b: x.b });
    });
    return out;
  }
  const reportText = lines => monoLines(lines, 40, latin).map(x => x.t).join('\n');
  function reportEscPos(lines) {
    const b = [0x1b, 0x40];
    const txt = x => { for (const ch of ascii(x)) b.push(ch.charCodeAt(0)); b.push(0x0a); };
    monoLines(lines, ticketCols(), termica).forEach(x => {
      b.push(0x1b, 0x45, x.b ? 1 : 0);
      if (x.h) { b.push(0x1b, 0x61, 1, 0x1d, 0x21, 0x11); txt(x.t.trim()); b.push(0x1d, 0x21, 0, 0x1b, 0x61, 0); } else txt(x.t);
    });
    b.push(0x1b, 0x45, 0, 0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0x00);
    return Uint8Array.from(b);
  }
  const reportHtml = lines => `<div class="ticket tk-report" style="--paper:${paperMm()}mm">${lines.map(x =>
    x.h ? `<div class="tk-head"><strong>${esc(x.h)}</strong></div>`
      : x.c ? `<div class="tk-c">${esc(x.c)}</div>`
        : x.s ? `<div class="tk-sec">${esc(x.s)}</div>`
          : `<div class="tk-kv ${x.b ? 'tk-b' : ''}"><span>${esc(x.l)}</span>${x.r ? `<span>${esc(x.r)}</span>` : ''}</div>`).join('')}</div>`;

  // PDF A4 montado aqui mesmo (texto simples), para funcionar sem internet e sem biblioteca
  function reportPdf(lines) {
    const W = 80, rows = monoLines(lines, W, latin), PER = 52, pages = [];
    for (let i = 0; i < rows.length; i += PER) pages.push(rows.slice(i, i + PER));
    const pdfStr = s => '(' + s.replace(/[\\()]/g, m => '\\' + m) + ')';
    const objs = [];
    const kids = pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ');
    objs.push('<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
    pages.forEach((pg, i) => {
      let s = '', y = 785;
      pg.forEach(x => {
        if (x.hr) s += `0.88 0.65 0.15 RG 57 ${y + 3} m 537 ${y + 3} l S\n`;
        else if (x.h) { const t = x.t.trim(); s += `0.48 0.12 0.12 rg BT /F2 18 Tf ${(595 - t.length * 10.8) / 2} ${y} Td ${pdfStr(t)} Tj ET 0 g\n`; }
        else s += `BT /${x.b ? 'F2' : 'F1'} 10 Tf 57 ${y} Td ${pdfStr(x.t)} Tj ET\n`;
        y -= 14;
      });
      if (pages.length > 1) s += `BT /F1 8 Tf 500 30 Td ${pdfStr(`${i + 1}/${pages.length}`)} Tj ET\n`;
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
        `<< /Length ${s.length} >>\nstream\n${s}endstream`);
    });
    let pdf = '%PDF-1.4\n'; const pos = [];
    objs.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return Uint8Array.from(pdf, ch => ch.charCodeAt(0)); // tudo já está em latin-1: 1 caractere = 1 byte
  }
  function savePdf(rep) {
    const url = URL.createObjectURL(new Blob([reportPdf(rep.lines)], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url; a.download = `relatorio-${rep.file}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast('Baixando o relatório em PDF');
  }
  function openReport(rep, title = 'Relatório do dia', subtitle = '') {
    openSheet({
      title, subtitle,
      body: `<div class="rep-actions">
          <button class="btn btn-primary btn-block btn-xl" data-sheet="print">${icon('printer')} Imprimir</button>
          <button class="btn btn-soft btn-block btn-xl" data-sheet="pdf">${icon('receipt')} Salvar em PDF</button>
          <button class="btn btn-soft btn-block" data-sheet="copy">${icon('copy')} Copiar texto</button>
        </div>
        <pre class="rep-prev">${esc(reportText(rep.lines))}</pre>`,
      footer: '<button class="btn btn-soft btn-block" data-close>Fechar</button>',
      async onClick(b) {
        const a = b.dataset.sheet;
        if (a === 'copy') copyText(reportText(rep.lines), 'Relatório copiado');
        if (a === 'pdf') savePdf(rep);
        if (a === 'print') {
          b.disabled = true;
          const mode = printMode() === 'none' ? 'browser' : printMode();
          await deliver({ text: monoLines(rep.lines, ticketCols(), termica).map(x => x.t).join('\n') + '\n\n\n', bytes: reportEscPos(rep.lines),
            html: reportHtml(rep.lines), extra: { report: true }, copies: 1 }, mode);
          b.disabled = false;
        }
      },
    });
  }
  const dmy = ts => new Date(ts).toLocaleDateString('pt-BR');
  function shiftReport() {
    const ini = state.shiftStartedAt, fim = now();
    const periodo = `${dmy(ini)} ${hhmm(ini)} até ${dmy(ini) === dmy(fim) ? '' : dmy(fim) + ' '}${hhmm(fim)}`;
    return { file: ymd(new Date(ini)), lines: reportLines(analisar(state.history, {}), periodo, false) };
  }
  function endShift() {
    const rep = state.history.length ? shiftReport() : null;
    if (rep) { try { localStorage.setItem(LAST_REPORT_KEY, JSON.stringify(rep)); } catch (e) { /* cheio */ } }
    state.history = []; state.shiftStartedAt = now(); save(); render();
    toast('Dia encerrado');
    if (rep) openReport(rep, 'Dia encerrado', 'Imprima ou salve o relatório');
  }

  /* ============================================================== GERENTE
   * Só aparece para contas com papel "gerente" (tabela perfis no Supabase).
   * Relatórios do dia (vendas, lucro, garçons, produtos, comandas), cadastro
   * da equipe e custo dos produtos. Dados vêm direto do banco. */
  const isGerente = () => CLOUD && !!Cloud.user() && Cloud.user().papel === 'gerente';
  const PAY_NAME = id => (PAYMENTS.find(p => p.id === id) || {}).name || 'Não informado';
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const ger = { tab: 'resumo', day: ymd(new Date()), vendas: null, custos: null, equipe: null, loading: false, erro: '', seq: 0 };
  const GER_TABS = [
    ['resumo', 'Resumo', 'chart', 'Faturamento e lucro do dia'],
    ['garcons', 'Garçons', 'user', 'Vendas de cada garçom'],
    ['produtos', 'Produtos', 'grid', 'O que mais vendeu'],
    ['comandas', 'Comandas', 'receipt', 'Todas as comandas fechadas'],
    ['equipe', 'Equipe', 'lock', 'Criar contas e trocar senhas'],
    ['custos', 'Custos', 'edit', 'Quanto custa cada produto'],
  ];
  const loginOf = email => String(email || '').endsWith('@' + (Cloud.dominio || '')) ? String(email).split('@')[0] : String(email || '');
  const pct = (a, b) => b ? (Math.round(a / b * 1000) / 10).toString().replace('.', ',') + '%' : '—';

  async function loadGerente(force) {
    const seq = ++ger.seq;
    ger.loading = true; ger.erro = '';
    if (force) { ger.vendas = null; }
    renderGerente();
    const [y, m, d] = ger.day.split('-').map(Number);
    const desde = new Date(y, m - 1, d), ate = new Date(y, m - 1, d + 1);
    const [v, c, e] = await Promise.all([Cloud.vendas(desde, ate), Cloud.custos(), Cloud.listarEquipe()]);
    if (seq !== ger.seq) return;
    ger.loading = false;
    ger.erro = v.erro || c.erro || e.erro || '';
    ger.vendas = v.lista || [];
    ger.custos = c.mapa || {};
    ger.equipe = e.lista || [];
    if (parseRoute().name === 'gerente') renderGerente();
  }

  // Custo de uma linha: produto + acréscimos (cadastrados como "addon:<id>")
  function lineCost(l, C) {
    const unit = (C[l.pid] || 0) + l.addons.reduce((s, a) => s + (C['addon:' + a.id] || 0), 0);
    return unit * l.qty;
  }
  function analisar(V, C) {
    const r = { n: V.length, sub: 0, disc: 0, fee: 0, total: 0, custo: 0, itens: 0, semCusto: new Set(),
      pay: {}, hora: {}, garcons: {}, produtos: {} };
    V.forEach(h => {
      const t = h.totals || { sub: 0, disc: 0, fee: 0, total: 0 };
      r.sub += t.sub; r.disc += t.disc; r.fee += t.fee; r.total += t.total;
      const pk = h.payment || 'outro';
      (r.pay[pk] = r.pay[pk] || { n: 0, v: 0 }); r.pay[pk].n++; r.pay[pk].v += t.total;
      const hr = new Date(h.closedAt).getHours(); r.hora[hr] = (r.hora[hr] || 0) + t.total;
      let custoCmd = 0, itensCmd = 0;
      h.items.forEach(l => {
        const lc = lineCost(l, C); custoCmd += lc; itensCmd += l.qty;
        if (!C[l.pid]) r.semCusto.add(l.pid);
        const p = r.produtos[l.pid] || (r.produtos[l.pid] = { pid: l.pid, name: l.name, cat: (PRODUCT_BY_ID[l.pid] || {}).cat, qty: 0, receita: 0, custo: 0 });
        p.qty += l.qty; p.receita += lineTotal(l); p.custo += lc;
      });
      r.custo += custoCmd; r.itens += itensCmd;
      const g = h.waiter || h.closedBy || 'Sem garçom';
      const G = r.garcons[g] || (r.garcons[g] = { name: g, n: 0, itens: 0, sub: 0, disc: 0, fee: 0, total: 0, custo: 0, cmds: [] });
      G.n++; G.itens += itensCmd; G.sub += t.sub; G.disc += t.disc; G.fee += t.fee; G.total += t.total; G.custo += custoCmd; G.cmds.push(h);
    });
    r.liquido = r.sub - r.disc;            // vendas depois dos descontos (sem a taxa de serviço)
    r.lucro = r.liquido - r.custo;         // lucro bruto estimado
    return r;
  }

  function renderGerente() {
    if (!isGerente()) { go('#/', true); return; }
    if (!ger.vendas && !ger.loading) { loadGerente(); return; }
    const V = ger.vendas || [], C = ger.custos || {};
    const R = analisar(V, C);
    const [y, m, d] = ger.day.split('-').map(Number);
    const dia = new Date(y, m - 1, d);
    const hoje = ymd(new Date()) === ger.day;
    const abertas = Object.values(state.comandas);
    const abertoV = abertas.reduce((s, c) => s + totals(c).total, 0);
    let body = '';

    if (ger.loading && !ger.vendas) body = '<p class="empty">Carregando relatório…</p>';
    else if (ger.tab === 'resumo') {
      const horas = Object.keys(R.hora).map(Number).sort((a, b) => a - b);
      const maxH = Math.max(1, ...horas.map(h => R.hora[h]));
      body = `
        <section class="kpis kpis-2">
          <div class="kpi kpi-big"><small>Faturamento</small><strong>${money(R.total)}</strong><em>total recebido</em></div>
          <div class="kpi kpi-big kpi-good"><small>Lucro estimado</small><strong>${money(R.lucro)}</strong><em>margem ${pct(R.lucro, R.liquido)}</em></div>
        </section>
        <section class="kpis">
          <div class="kpi"><small>Comandas</small><strong>${R.n}</strong></div>
          <div class="kpi"><small>Ticket médio</small><strong>${money(R.n ? Math.round(R.total / R.n) : 0)}</strong></div>
          <div class="kpi"><small>Itens</small><strong>${R.itens}</strong></div>
        </section>
        <section class="card g-card">
          <h2>Detalhamento</h2>
          <div class="hl"><span>Vendas em produtos</span><span>${money(R.sub)}</span></div>
          <div class="hl"><span>(−) Descontos</span><span>${money(-R.disc)}</span></div>
          <div class="hl"><b>Vendas líquidas</b><b>${money(R.liquido)}</b></div>
          <div class="hl"><span>(−) Custo dos produtos</span><span>${money(-R.custo)}</span></div>
          <div class="hl g-strong"><b>Lucro estimado</b><b>${money(R.lucro)}</b></div>
          <div class="hl muted"><span>Taxa de serviço (dos garçons)</span><span>${money(R.fee)}</span></div>
          <div class="hl muted"><span>Total recebido (vendas + taxa)</span><span>${money(R.total)}</span></div>
          ${R.semCusto.size ? `<p class="g-warn">${R.semCusto.size} produto(s) vendido(s) sem custo cadastrado: o lucro está maior do que o real. <button class="linkish" data-g="tab" data-v="custos">Cadastrar custos</button></p>` : ''}
        </section>
        <section class="card g-card">
          <h2>Formas de pagamento</h2>
          ${Object.keys(R.pay).length ? Object.entries(R.pay).sort((a, b) => b[1].v - a[1].v).map(([k, p]) => `<div class="hl"><span>${esc(PAY_NAME(k))} <small class="muted">(${p.n})</small></span><span>${money(p.v)} <small class="muted">${pct(p.v, R.total)}</small></span></div>`).join('') : '<p class="muted small">Nenhuma venda.</p>'}
        </section>
        ${horas.length ? `<section class="card g-card"><h2>Vendas por hora</h2>
          <div class="g-bars">${horas.map(h => `<div class="g-bar"><span>${String(h).padStart(2, '0')}h</span><i style="width:${Math.max(2, Math.round(R.hora[h] / maxH * 100))}%"></i><b>${money(R.hora[h])}</b></div>`).join('')}</div></section>` : ''}
        ${hoje ? `<section class="card g-card"><h2>Agora</h2>
          <div class="hl"><span>Comandas abertas</span><span>${abertas.length}</span></div>
          <div class="hl"><span>Valor em aberto (ainda não recebido)</span><span>${money(abertoV)}</span></div></section>` : ''}`;
    } else if (ger.tab === 'garcons') {
      const G = Object.values(R.garcons).sort((a, b) => b.total - a.total);
      body = G.length ? `<section class="hist-list">${G.map(g => `
        <details class="hist">
          <summary><div class="hist-main"><strong>${esc(g.name)}</strong>
            <small>${g.n} comanda(s) · ${g.itens} itens · ticket médio ${money(Math.round(g.total / g.n))}</small></div>
            <strong class="hist-total">${money(g.total)}</strong></summary>
          <div class="hist-body">
            <div class="hl"><span>Vendas em produtos</span><span>${money(g.sub)}</span></div>
            <div class="hl"><span>Descontos dados</span><span>${money(-g.disc)}</span></div>
            <div class="hl"><span>Taxa de serviço</span><span>${money(g.fee)}</span></div>
            <div class="hl"><span>Lucro estimado</span><span>${money(g.sub - g.disc - g.custo)}</span></div>
            <div class="hl"><span>Participação no dia</span><span>${pct(g.total, R.total)}</span></div>
            <h3 class="g-sub">Comandas</h3>
            ${g.cmds.map(h => `<div class="hl"><span>${hhmm(h.closedAt)} · ${esc(shortLabel(h))} <small class="muted">${esc(PAY_NAME(h.payment))}</small></span><span>${money(h.totals.total)}</span></div>`).join('')}
          </div>
        </details>`).join('')}</section>` : '<p class="empty">Nenhuma venda neste dia.</p>';
    } else if (ger.tab === 'produtos') {
      const P = Object.values(R.produtos).sort((a, b) => b.receita - a.receita);
      const cats = {};
      P.forEach(p => { const k = p.cat || 'outros'; (cats[k] = cats[k] || { q: 0, v: 0 }); cats[k].q += p.qty; cats[k].v += p.receita; });
      body = P.length ? `
        <section class="card g-card"><h2>Por categoria</h2>
          ${Object.entries(cats).sort((a, b) => b[1].v - a[1].v).map(([k, c]) => `<div class="hl"><span>${esc((CAT_BY_ID[k] || {}).name || k)} <small class="muted">(${c.q})</small></span><span>${money(c.v)}</span></div>`).join('')}
        </section>
        <section class="card g-card"><h2>Produtos vendidos</h2>
          <div class="g-table">
            <div class="g-tr g-th"><span>Produto</span><span>Qtd</span><span>Vendas</span><span>Lucro</span></div>
            ${P.map(p => `<div class="g-tr"><span>${esc(p.name)}${C[p.pid] ? '' : ' <small class="g-nocost">sem custo</small>'}</span><span>${p.qty}</span><span>${money(p.receita)}</span><span>${money(p.receita - p.custo)}</span></div>`).join('')}
          </div>
          <p class="muted small">Vendas por produto antes dos descontos da comanda.</p>
        </section>` : '<p class="empty">Nenhum produto vendido neste dia.</p>';
    } else if (ger.tab === 'comandas') {
      body = V.length ? `<section class="hist-list">${V.slice().reverse().map(h => `
        <details class="hist">
          <summary><div class="hist-main"><strong>${esc(shortLabel(h))}</strong>
            <small>${hhmm(h.createdAt)} → ${hhmm(h.closedAt)} · ${esc(h.waiter || h.closedBy || '—')} · ${esc(PAY_NAME(h.payment))}</small></div>
            <strong class="hist-total">${money(h.totals.total)}</strong></summary>
          <div class="hist-body">
            ${h.items.map(l => `<div class="hl"><span>${l.qty}× ${esc(l.name)}${lineDesc(l).length ? ' <em>(' + esc(lineDesc(l).join(', ')) + ')</em>' : ''}${lineNotes(l).length ? `<small>${esc(lineNotes(l).join(' · '))}</small>` : ''}</span><span>${money(lineTotal(l))}</span></div>`).join('')}
            ${h.totals.disc ? `<div class="hl muted"><span>Desconto</span><span>${money(-h.totals.disc)}</span></div>` : ''}
            ${h.totals.fee ? `<div class="hl muted"><span>Serviço</span><span>${money(h.totals.fee)}</span></div>` : ''}
            <div class="hl"><b>Total</b><b>${money(h.totals.total)}</b></div>
            ${h.people > 1 ? `<p class="muted small">Dividida por ${h.people} pessoas</p>` : ''}
            ${h.closedBy && h.closedBy !== h.waiter ? `<p class="muted small">Fechada por ${esc(h.closedBy)}</p>` : ''}
            ${h.finalNote ? `<p class="muted small">Obs.: ${esc(h.finalNote)}</p>` : ''}
          </div>
        </details>`).join('')}</section>` : '<p class="empty">Nenhuma comanda fechada neste dia.</p>';
    } else if (ger.tab === 'equipe') {
      const E = ger.equipe || [];
      body = `
        <section class="card g-card">
          <h2>Novo garçom</h2>
          <form id="g-new" class="g-form" autocomplete="off">
            <label class="field-label" for="g-nome">Nome</label>
            <input id="g-nome" class="input" maxlength="40" placeholder="Ex.: João Silva" required>
            <label class="field-label mt" for="g-user">Usuário (para entrar no app)</label>
            <input id="g-user" class="input" maxlength="30" placeholder="Ex.: joao" autocapitalize="off" spellcheck="false" required>
            <label class="field-label mt" for="g-pass">Senha (mínimo 6)</label>
            <input id="g-pass" class="input" type="text" minlength="6" placeholder="Senha inicial" autocomplete="new-password" required>
            <p class="pin-err" id="g-err" role="alert"></p>
            <button class="btn btn-primary btn-block" type="submit" id="g-btn">${icon('plus')} Criar conta</button>
          </form>
          <p class="muted small">O garçom entra digitando só o usuário (ex.: <b>joao</b>) e a senha.</p>
        </section>
        <section class="card g-card">
          <h2>Equipe (${E.length})</h2>
          ${E.map(p => `<div class="g-person">
            <span class="avatar">${esc((p.nome || '?').slice(0, 1))}</span>
            <div class="g-pmain"><b>${esc(p.nome)}</b><small>${esc(loginOf(p.email))}${p.papel === 'gerente' ? ' · <b class="g-badge">Gerente</b>' : ''}</small></div>
            ${p.papel !== 'gerente' ? `<button class="btn btn-soft btn-sm" data-g="senha" data-id="${p.id}" data-nome="${esc(p.nome)}">Senha</button>
              <button class="btn btn-danger-soft btn-sm" data-g="remover" data-id="${p.id}" data-nome="${esc(p.nome)}">Remover</button>` : ''}
          </div>`).join('')}
        </section>`;
    } else if (ger.tab === 'custos') {
      const addons = [];
      PRODUCTS.forEach(p => (p.addons || []).forEach(a => { if (!addons.some(x => x.id === a.id)) addons.push(a); }));
      const row = (key, name, price) => {
        const c = C[key];
        return `<div class="g-cost"><span><b>${esc(name)}</b><small>Venda ${money(price)}${c ? ` · lucro ${money(price - c)} (${pct(price - c, price)})` : ''}</small></span>
          <input class="input g-cin" inputmode="decimal" data-key="${esc(key)}" data-price="${price}" placeholder="R$ 0,00" value="${c ? (c / 100).toFixed(2).replace('.', ',') : ''}"></div>`;
      };
      body = `
        <p class="muted small g-pad">Informe quanto custa produzir/comprar cada item. É salvo ao sair do campo e usado no cálculo do lucro.</p>
        ${CATEGORIES.map(cat => {
          const ps = PRODUCTS.filter(p => p.cat === cat.id);
          return ps.length ? `<section class="card g-card"><h2>${esc(cat.name)}</h2>${ps.map(p => row(p.id, p.name, p.price)).join('')}</section>` : '';
        }).join('')}
        ${addons.length ? `<section class="card g-card"><h2>Acréscimos</h2>${addons.map(a => row('addon:' + a.id, a.name, a.price)).join('')}</section>` : ''}`;
    }

    view.innerHTML = `
      ${brandHeader()}
      <div class="g-head">
        <div class="g-date">
          <button class="icon-btn" data-g="day" data-d="-1" aria-label="Dia anterior">${icon('back')}</button>
          <label class="g-day"><input type="date" id="g-day" value="${ger.day}" max="${ymd(new Date())}"><span>${hoje ? 'Hoje' : dia.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span></label>
          <button class="icon-btn g-next" data-g="day" data-d="1" aria-label="Próximo dia" ${hoje ? 'disabled' : ''}>${icon('back')}</button>
          <button class="icon-btn" data-g="reload" aria-label="Atualizar">${icon('swap')}</button>
          <button class="icon-btn" data-g="report" aria-label="Imprimir ou salvar relatório" ${ger.loading ? 'disabled' : ''}>${icon('printer')}</button>
        </div>
        <button class="g-menu-btn" data-g="menu" aria-haspopup="dialog" aria-label="Abrir menu do gerente">${icon('menu')}<b>${(GER_TABS.find(t => t[0] === ger.tab) || GER_TABS[0])[1]}</b><small>Menu</small></button>
      </div>
      ${ger.erro ? `<p class="g-warn g-pad">Erro ao carregar: ${esc(ger.erro)}</p>` : ''}
      ${ger.loading && ger.vendas ? '<p class="muted small center">Atualizando…</p>' : ''}
      <div class="g-body">${body}</div>
      ${tabbar('gerente')}`;

    const root = view;
    const dayIn = $('#g-day');
    if (dayIn) dayIn.addEventListener('change', () => { if (dayIn.value) { ger.day = dayIn.value; loadGerente(true); } });
    $$('.g-cin', root).forEach(inp => inp.addEventListener('change', async () => {
      const key = inp.dataset.key, v = parseMoney(inp.value);
      const ok = await Cloud.salvarCusto(key, v);
      if (ok) {
        ger.custos[key] = v; if (!v) delete ger.custos[key]; toast('Custo salvo');
        inp.value = v ? (v / 100).toFixed(2).replace('.', ',') : '';
        const sm = inp.closest('.g-cost').querySelector('small'), price = +inp.dataset.price;
        if (sm) sm.textContent = 'Venda ' + money(price) + (v ? ` · lucro ${money(price - v)} (${pct(price - v, price)})` : '');
      }
      else toast('Não foi possível salvar o custo');
    }));
    const form = $('#g-new');
    if (form) form.addEventListener('submit', async e => {
      e.preventDefault();
      const nome = $('#g-nome').value.trim(), usuario = $('#g-user').value.trim().toLowerCase(), senha = $('#g-pass').value;
      const err = $('#g-err'), btn = $('#g-btn');
      if (!nome || !usuario || senha.length < 6) { err.textContent = 'Preencha nome, usuário e senha (mínimo 6).'; return; }
      btn.disabled = true; err.textContent = '';
      const r = await Cloud.equipe('criar', { nome, usuario, senha });
      btn.disabled = false;
      if (r.erro) { err.textContent = r.erro; return; }
      toast(`Conta criada: ${nome} (usuário ${r.usuario})`);
      const e2 = await Cloud.listarEquipe(); if (e2.lista) ger.equipe = e2.lista;
      renderGerente();
    });
  }

  function gerenteAction(el) {
    const a = el.dataset.g;
    if (a === 'tab') { ger.tab = el.dataset.v; renderGerente(); window.scrollTo(0, 0); }
    if (a === 'menu') openSheet({
      title: 'Menu do gerente',
      body: `<nav class="g-menu">${GER_TABS.map(([k, t, ic, d]) => `<button class="${ger.tab === k ? 'is-on' : ''}" data-sheet="${k}" ${ger.tab === k ? 'aria-current="page"' : ''}>${icon(ic)}<span><b>${t}</b><small>${d}</small></span></button>`).join('')}</nav>`,
      onClick(b) { ger.tab = b.dataset.sheet; closeSheet(); renderGerente(); window.scrollTo(0, 0); },
    });
    if (a === 'reload') loadGerente(true);
    if (a === 'day') {
      const [y, m, d] = ger.day.split('-').map(Number);
      const nd = new Date(y, m - 1, d + +el.dataset.d);
      if (nd > new Date()) return;
      ger.day = ymd(nd); loadGerente(true);
    }
    if (a === 'report') openReport(gerenteReport());
    if (a === 'senha') {
      openSheet({
        title: 'Nova senha', subtitle: el.dataset.nome,
        body: '<input id="g-np" class="input" type="text" minlength="6" placeholder="Nova senha (mínimo 6)" autocomplete="new-password"><p class="pin-err" id="g-np-err"></p>',
        footer: '<button class="btn btn-primary btn-block" data-sheet="ok">Salvar senha</button>',
        onMount(root) { setTimeout(() => $('#g-np', root).focus(), 150); },
        async onClick(b, root) {
          if (b.dataset.sheet !== 'ok') return;
          const senha = $('#g-np', root).value;
          if (senha.length < 6) { $('#g-np-err', root).textContent = 'Mínimo 6 caracteres'; return; }
          b.disabled = true;
          const r = await Cloud.equipe('senha', { id: el.dataset.id, senha });
          b.disabled = false;
          if (r.erro) { $('#g-np-err', root).textContent = r.erro; return; }
          closeSheet(); toast('Senha alterada');
        },
      });
    }
    if (a === 'remover') confirmSheet(`Remover ${el.dataset.nome}?`, 'A pessoa não vai mais conseguir entrar no app. As vendas dela continuam nos relatórios.', 'Remover', async () => {
      const r = await Cloud.equipe('remover', { id: el.dataset.id });
      if (r.erro) { toast(r.erro); return; }
      ger.equipe = (ger.equipe || []).filter(p => p.id !== el.dataset.id);
      renderGerente(); toast('Conta removida');
    });
  }

  function gerenteReport() {
    const [y, m, d] = ger.day.split('-').map(Number);
    return { file: ger.day, lines: reportLines(analisar(ger.vendas || [], ger.custos || {}), new Date(y, m - 1, d).toLocaleDateString('pt-BR'), true) };
  }

  /* ================================================================ LOGIN */
  function renderLogin() {
    if (CLOUD) { renderCloudLogin(); return; }
    const L = ui.login;
    const simulate = L.simulate || !loginActive();
    const w = WAITERS.find(x => x.id === L.selected);
    const dots = [0, 1, 2, 3].map(i => `<span class="dot ${i < L.pin.length ? 'on' : ''}"></span>`).join('');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];

    view.innerHTML = `
      <div class="login">
        ${simulate ? `<div class="sim-banner">${icon('lock')} <span>Modo simulação — o login está desativado e não bloqueia o sistema.</span>
          <button class="btn btn-sm btn-soft" data-action="login-exit">Sair</button></div>` : ''}
        ${!simulate && !LOGIN_ENABLED && state.settings.loginRequired ? `<div class="sim-banner">${icon('lock')} <span>Login de teste ligado neste aparelho (Ajustes).</span>
          <button class="btn btn-sm btn-soft" data-action="login-disable">Desligar</button></div>` : ''}
        <div class="login-brand">
          <div class="logo logo-lg" aria-hidden="true">${LOGO}</div>
          <h1>BORBA COMANDAS</h1>
          <p>Mesas, pedidos e cozinha</p>
        </div>
        ${!w ? `
          <h2 class="login-q">Quem está operando?</h2>
          ${!WAITERS.length ? `<p class="muted small center">Nenhum garçom cadastrado. Configure o Supabase ou adicione garçons em <code>js/config.js</code>.</p>` : ''}
          <div class="waiters">
            ${WAITERS.map(x => `<button class="waiter" data-action="login-pick" data-id="${x.id}"><span class="avatar">${esc(x.name.slice(0, 1))}</span>${esc(x.name)}</button>`).join('')}
          </div>
          <label class="field-label mt" for="login-id">Ou digite seu nome</label>
          <input id="login-id" class="input" autocomplete="off" placeholder="Identificação do garçom">
        ` : `
          <button class="waiter waiter-selected" data-action="login-unpick"><span class="avatar">${esc(w.name.slice(0, 1))}</span>
            <span>${esc(w.name)}<small>trocar</small></span></button>
          <h2 class="login-q">Digite seu PIN</h2>
          <div class="pin ${L.error ? 'shake' : ''}">${dots}</div>
          <p class="pin-err">${esc(L.error)}</p>
          <div class="keypad">
            ${keys.map(k => k === 'del' ? `<button class="key key-fn" data-action="pin-key" data-k="del" aria-label="Apagar">${icon('del')}</button>`
              : k === 'ok' ? `<button class="key key-ok" data-action="pin-key" data-k="ok" aria-label="Entrar" ${L.pin.length === 4 ? '' : 'disabled'}>${icon('check')}</button>`
              : `<button class="key" data-action="pin-key" data-k="${k}">${k}</button>`).join('')}
          </div>
          ${simulate ? `<p class="muted small center">Os garçons e PINs ficam em <code>js/config.js</code>.</p>` : ''}
        `}
      </div>`;

    const idInput = $('#login-id');
    if (idInput) idInput.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const v = norm(idInput.value.trim());
      const found = WAITERS.find(x => norm(x.name) === v || x.id === v);
      if (found) { L.selected = found.id; L.pin = ''; L.error = ''; renderLogin(); }
      else toast('Garçom não encontrado');
    });
  }

  /* Login real (Supabase Auth): e-mail e senha cadastrados no painel do Supabase */
  function renderCloudLogin() {
    if (Cloud.user()) { go('#/', true); return; }
    view.innerHTML = `
      <div class="login">
        <div class="login-brand">
          <div class="logo logo-lg" aria-hidden="true">${LOGO}</div>
          <h1>BORBA COMANDAS</h1>
          <p>Mesas, pedidos e cozinha</p>
        </div>
        <form id="cloud-login" class="login-form" novalidate autocomplete="off">
          <h2 class="login-q">Entrar na sua conta</h2>
          <label class="field-label" for="lg-email">Usuário ou e-mail</label>
          <input id="lg-email" name="usuario-comanda" class="input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required>
          <label class="field-label mt" for="lg-pass">Senha</label>
          <input id="lg-pass" name="senha-comanda" class="input" type="password" autocomplete="new-password" required>
          <p class="pin-err" id="lg-err" role="alert"></p>
          <button class="btn btn-primary btn-block btn-xl" type="submit" id="lg-btn">Entrar</button>
          <p class="muted small center mt">Não tem conta? Peça ao gerente para criar o seu acesso.</p>
        </form>
      </div>`;
    const form = $('#cloud-login');
    const email = $('#lg-email'), pass = $('#lg-pass'), err = $('#lg-err'), btn = $('#lg-btn');
    // Tela de entrada sempre limpa: não mostra o usuário nem a senha de quem entrou antes
    try { localStorage.removeItem('marcosLanches.lastEmail'); } catch (e) { /* ignora */ }
    email.value = ''; pass.value = '';
    // alguns navegadores preenchem sozinhos logo depois de abrir: limpa de novo
    let typed = false;
    form.addEventListener('keydown', () => { typed = true; });
    [150, 600].forEach(ms => setTimeout(() => { if (!typed) { email.value = ''; pass.value = ''; } }, ms));
    email.focus();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!email.value.trim() || !pass.value) { err.textContent = 'Preencha usuário e senha'; return; }
      btn.disabled = true; btn.textContent = 'Entrando…'; err.textContent = '';
      const { error } = await Cloud.signIn(email.value, pass.value);
      if (error) {
        btn.disabled = false; btn.textContent = 'Entrar'; err.textContent = error;
        pass.value = ''; pass.focus(); vibrate(60);
        return;
      }
      // onAuth (abaixo) leva para as mesas
    });
  }
  function syncLabel() {
    return { online: 'Sincronizado', syncing: 'Sincronizando…', error: 'Sem conexão — salvando no aparelho', offline: 'Desconectado' }[Cloud.status()] || '';
  }

  function pinKey(k) {
    const L = ui.login;
    if (k === 'del') { L.pin = L.pin.slice(0, -1); L.error = ''; }
    else if (k === 'ok') { checkPin(); return; }
    else if (L.pin.length < 4) { L.pin += k; L.error = ''; }
    renderLogin();
    if (L.pin.length === 4) setTimeout(checkPin, 120);
  }
  function checkPin() {
    const L = ui.login;
    const w = WAITERS.find(x => x.id === L.selected);
    if (!w || L.pin.length !== 4) return;
    if (w.pin === L.pin) {
      const wasSim = L.simulate || !loginActive();
      state.session.operatorId = w.id;
      save();
      ui.login = { simulate: false, selected: null, pin: '', error: '' };
      go('#/', true);
      toast(wasSim ? `Login OK (simulação): ${w.name}` : `Bem-vindo(a), ${w.name}!`);
    } else {
      L.pin = ''; L.error = 'PIN incorreto, tente de novo';
      vibrate(60);
      renderLogin();
    }
  }

  /* ============================================================= SETTINGS */
  function openSettings() {
    const s = state.settings;
    openSheet({
      title: 'Ajustes',
      body: `
        ${CLOUD ? `
        <div class="opt"><div class="opt-title">Conta</div>
          <div class="set-row"><span><b>${esc(operatorName() || '—')}</b><br><small class="muted">${esc(loginOf((Cloud.user() || {}).email))}</small></span>
            <button class="btn btn-soft btn-sm" data-sheet="switch-op">Sair</button></div>
          <button class="btn btn-soft btn-block" data-sheet="my-name">${icon('edit')} Alterar meu nome</button>
          <button class="btn btn-soft btn-block" data-sheet="my-pass">${icon('lock')} Alterar minha senha</button>
          <p class="muted small mt">Sincronização: <b id="sync-label">${syncLabel()}</b>. Comandas, histórico e nomes das mesas ficam iguais em todos os aparelhos.</p>
        </div>` : !loginActive() ? `
        <div class="opt">
          <label class="opt-title" for="set-waiter">Nome do garçom neste aparelho</label>
          <input id="set-waiter" class="input" maxlength="20" placeholder="Opcional — aparece nas comandas" value="${esc(s.waiterName)}">
        </div>` : `
        <div class="opt"><div class="opt-title">Operador</div>
          <div class="set-row"><span>${esc(operatorName() || '—')}</span><button class="btn btn-soft btn-sm" data-sheet="switch-op">Trocar operador</button></div></div>`}
        <div class="opt">
          <div class="opt-title">Número de mesas</div>
          <div class="set-row">
            <span>Mesas no salão</span>
            <div class="stepper">
              <button class="st-btn" data-sheet="tables" data-d="-1">${icon('minus')}</button>
              <span class="st-n" id="set-tables">${s.tableCount}</span>
              <button class="st-btn" data-sheet="tables" data-d="1">${icon('plus')}</button>
            </div>
          </div>
          <button class="btn btn-soft btn-block" data-sheet="table-names">${icon('edit')} Nomes das mesas</button>
        </div>
        <div class="opt">
          <div class="opt-title">Impressora da cozinha</div>
          <div class="seg seg-lg seg-wrap">
            ${[['browser', 'Navegador'], ['rawbt', 'RawBT'], ['webhook', 'Servidor'], ['none', 'Sem impressão']].map(([v, t]) => `<button class="${printMode() === v ? 'is-on' : ''}" data-sheet="print-mode" data-val="${v}">${t}</button>`).join('')}
          </div>
          <p class="muted small" id="print-help">${printHelp()}</p>
          <div class="set-row"><span>Largura da bobina</span>
            <div class="seg">${[58, 80].map(v => `<button class="${paperMm() === v ? 'is-on' : ''}" data-sheet="paper" data-val="${v}">${v}mm</button>`).join('')}</div>
          </div>
          <button class="btn btn-soft btn-block" data-sheet="print-test">${icon('printer')} Imprimir ticket de teste</button>
        </div>
        <div class="opt">
          <div class="opt-title">Tema</div>
          <div class="seg seg-lg">
            ${[['light', 'Claro'], ['dark', 'Escuro'], ['auto', 'Automático']].map(([v, t]) => `<button class="${s.theme === v ? 'is-on' : ''}" data-sheet="theme" data-val="${v}">${t}</button>`).join('')}
          </div>
        </div>
        ${CLOUD ? '' : `<div class="opt">
          <div class="opt-title">Tela de login</div>
          <p class="muted small">Está <b>${LOGIN_ENABLED ? 'ATIVADA' : 'DESATIVADA'}</b> no código (<code>LOGIN_ENABLED</code> em <code>js/config.js</code>).</p>
          <button class="btn btn-soft btn-block" data-sheet="sim-login">${icon('lock')} Simular tela de login</button>
          ${!LOGIN_ENABLED ? `<div class="set-row mt"><span>Exigir login neste aparelho (teste)</span>
            <label class="switch"><input type="checkbox" id="set-login" ${s.loginRequired ? 'checked' : ''}><span></span></label></div>` : ''}
        </div>`}
        <div class="opt">
          <div class="opt-title">Dados</div>
          <p class="muted small">${CLOUD ? 'Tudo é salvo automaticamente na nuvem e neste aparelho.' : 'Tudo é salvo automaticamente neste aparelho.'}</p>
          ${CLOUD && !isGerente() ? '<p class="muted small">Só o gerente pode apagar as comandas.</p>' : `<button class="btn btn-danger-soft btn-block" data-sheet="wipe">${icon('trash')} Apagar comandas e histórico</button>`}
        </div>`,
      onMount(root) {
        const w = $('#set-waiter', root);
        if (w) w.addEventListener('input', () => { s.waiterName = w.value.trim(); save(); });
        const lg = $('#set-login', root);
        if (lg) lg.addEventListener('change', () => {
          s.loginRequired = lg.checked; save();
          if (lg.checked) { state.session.operatorId = null; save(); closeSheet(); go('#/login'); }
          else { closeSheet(); render(); }
        });
      },
      onClick(el, root) {
        const a = el.dataset.sheet;
        if (a === 'tables') {
          const v = Math.min(80, Math.max(1, s.tableCount + +el.dataset.d));
          s.tableCount = v; save();
          $('#set-tables', root).textContent = v;
          if (parseRoute().name === 'mesas') renderMesas();
        }
        if (a === 'theme') {
          s.theme = el.dataset.val; save(); applyTheme();
          $$('[data-sheet="theme"]', root).forEach(b => b.classList.toggle('is-on', b.dataset.val === s.theme));
          if (parseRoute().name !== 'builder') rerenderKeepSheet();
        }
        if (a === 'table-names') { closeSheet(true); openTableNamesSheet(); return; }
        if (a === 'print-mode') {
          s.printMode = el.dataset.val === PRINT_MODE ? null : el.dataset.val; save();
          $$('[data-sheet="print-mode"]', root).forEach(b => b.classList.toggle('is-on', b.dataset.val === printMode()));
          $('#print-help', root).innerHTML = printHelp();
        }
        if (a === 'paper') {
          s.paperMm = +el.dataset.val === PRINT_PAPER_MM ? null : +el.dataset.val; save();
          $$('[data-sheet="paper"]', root).forEach(x => x.classList.toggle('is-on', +x.dataset.val === paperMm()));
        }
        if (a === 'print-test') {
          deliverTicket({ number: 0, table: 'TESTE DE IMPRESSÃO', waiter: operatorName(), at: now(), reprint: false,
            sections: [{ title: 'COZINHA', items: [{ qty: 1, name: 'X-Bacon', desc: [], notes: ['Sem cebola', 'Bem passado'] }] },
              { title: 'BAR / BEBIDAS', items: [{ qty: 2, name: 'Coca Cola Lata', desc: [], notes: [] }] }] })
            .then(ok => { if (ok) toast('Ticket de teste enviado'); });
        }
        if (a === 'sim-login') {
          ui.login = { simulate: true, selected: null, pin: '', error: '' };
          closeSheet(); go('#/login');
        }
        if (a === 'switch-op') { closeSheet(); switchOperator(); }
        if (a === 'my-name') { closeSheet(true); openMyNameSheet(); }
        if (a === 'my-pass') { closeSheet(true); openMyPassSheet(); }
        if (a === 'wipe') confirmSheet('Apagar tudo?', CLOUD ? 'Todas as comandas abertas serão apagadas em TODOS os aparelhos e um novo turno começa. As vendas já fechadas continuam nos relatórios do gerente. Não dá para desfazer.' : 'Todas as comandas abertas e o histórico do turno serão apagados deste aparelho. Não dá para desfazer.', 'Apagar tudo', () => {
          const keep = state.settings;
          state = defaultState(); state.settings = keep;
          save(); go('#/', true); render(); toast('Dados apagados');
        });
      },
    });
  }
  function printHelp() {
    return {
      browser: 'Abre a janela de impressão com o ticket em formato de bobina. Escolha a impressora térmica instalada.',
      rawbt: 'Android + Bluetooth: envia o ticket direto ao app RawBT, que imprime na térmica pareada. Instale o RawBT (Play Store) e pareie a impressora nele.',
      webhook: 'Envia o ticket (JSON) para <code>' + esc(PRINT_WEBHOOK_URL) + '</code>. Endereço em js/config.js.' +
        (location.protocol === 'https:' && PRINT_WEBHOOK_URL.startsWith('http:')
          ? ' <b>Atenção:</b> este site é https e o servidor é http; o navegador bloqueia esse envio. O servidor precisa ter https.' : ''),
      none: 'Não imprime: só marca os itens como enviados.',
    }[printMode()] + (state.settings.printMode ? ' <b>(escolhido neste aparelho)</b>' : ' <b>(padrão do config.js)</b>');
  }
  function rerenderKeepSheet() {
    // atualiza o ícone de tema do cabeçalho sem fechar a folha de ajustes
    const btn = $('[data-action="toggle-theme"]');
    if (btn) btn.innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon');
  }
  function openMyNameSheet() {
    const u = Cloud.user();
    if (!u) return;
    openSheet({
      title: 'Meu nome',
      subtitle: 'Aparece nas comandas e nos tickets',
      body: `<input id="my-name" class="input" maxlength="24" value="${esc(u.name)}">`,
      footer: `<button class="btn btn-primary btn-block" data-sheet="save">Salvar</button>`,
      onMount(root) { const i = $('#my-name', root); setTimeout(() => i.focus(), 150); },
      async onClick(el, root) {
        if (el.dataset.sheet !== 'save') return;
        const v = $('#my-name', root).value.trim();
        if (!v) { toast('Digite um nome'); return; }
        el.disabled = true;
        const ok = await Cloud.setName(v);
        closeSheet(); render();
        toast(ok ? 'Nome salvo' : 'Não foi possível salvar o nome');
      },
    });
  }
  function openMyPassSheet() {
    openSheet({
      title: 'Alterar minha senha',
      body: `<label class="field-label" for="mp-old">Senha atual</label>
        <input id="mp-old" class="input" type="password" autocomplete="off">
        <label class="field-label mt" for="mp-new">Nova senha (mínimo 6)</label>
        <input id="mp-new" class="input" type="password" autocomplete="new-password">
        <label class="field-label mt" for="mp-rep">Repita a nova senha</label>
        <input id="mp-rep" class="input" type="password" autocomplete="new-password">
        <p class="pin-err" id="mp-err" role="alert"></p>`,
      footer: '<button class="btn btn-primary btn-block" data-sheet="save">Salvar senha</button>',
      async onClick(el, root) {
        if (el.dataset.sheet !== 'save') return;
        const old = $('#mp-old', root).value, nova = $('#mp-new', root).value, err = $('#mp-err', root);
        if (!old) { err.textContent = 'Digite a senha atual'; return; }
        if (nova.length < 6) { err.textContent = 'A nova senha precisa de pelo menos 6 caracteres'; return; }
        if (nova !== $('#mp-rep', root).value) { err.textContent = 'As duas senhas novas não são iguais'; return; }
        el.disabled = true; err.textContent = '';
        const r = await Cloud.setPassword(old, nova);
        el.disabled = false;
        if (r.erro) { err.textContent = r.erro; return; }
        closeSheet(); toast('Senha alterada');
      },
    });
  }
  function switchOperator() {
    if (CLOUD) {
      confirmSheet('Sair da conta?', 'Outra pessoa poderá entrar com o e-mail e a senha dela neste aparelho.', 'Sair', async () => {
        await Cloud.signOut();
        go('#/login', true);
      });
      return;
    }
    state.session.operatorId = null; save();
    ui.login = { simulate: false, selected: null, pin: '', error: '' };
    go('#/login');
  }

  /* ================================================================ SHEET */
  let sheetEl = null;
  function openSheet({ title, subtitle = '', body = '', footer = '', onMount, onClick }) {
    closeSheet(true);
    const root = document.createElement('div');
    root.className = 'sheet-wrap';
    root.innerHTML = `
      <div class="sheet-backdrop" data-close></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-grip"></div>
        <div class="sheet-head">
          <div><h2>${esc(title)}</h2>${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</div>
          <button class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button>
        </div>
        <div class="sheet-body">${body}</div>
        ${footer ? `<div class="sheet-foot">${footer}</div>` : ''}
      </div>`;
    root.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) { closeSheet(); return; }
      const el = e.target.closest('[data-sheet]');
      if (el && onClick && !el.disabled) onClick(el, root);
    });
    document.body.appendChild(root);
    document.body.classList.add('no-scroll');
    sheetEl = root;
    void root.offsetHeight; // força o layout para a animação de entrada
    root.classList.add('open');
    if (onMount) onMount(root);
  }
  function closeSheet(immediate) {
    if (!sheetEl) return;
    const el = sheetEl; sheetEl = null;
    document.body.classList.remove('no-scroll');
    if (pendingRender) setTimeout(safeRender, 0);
    if (immediate) { el.remove(); return; }
    el.classList.remove('open');
    setTimeout(() => el.remove(), 220);
  }
  function confirmSheet(title, text, okText, onOk) {
    openSheet({
      title, body: `<p>${esc(text)}</p>`,
      footer: `<div class="sheet-foot-row"><button class="btn btn-soft grow" data-close>Cancelar</button><button class="btn btn-danger grow" data-sheet="ok">${esc(okText)}</button></div>`,
      onClick(el) { if (el.dataset.sheet === 'ok') { closeSheet(); onOk(); } },
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sheetEl) closeSheet();
    if (parseRoute().name === 'login' && ui.login.selected && !sheetEl && !e.target.matches('input')) {
      if (/^\d$/.test(e.key)) pinKey(e.key);
      if (e.key === 'Backspace') pinKey('del');
    }
  });

  /* ================================================================ TOAST */
  let toastTimer = null;
  function toast(msg, { undo } = {}) {
    const root = $('#toast-root');
    clearTimeout(toastTimer);
    root.innerHTML = `<div class="toast"><span>${esc(msg)}</span>${undo ? '<button class="toast-undo">Desfazer</button>' : ''}</div>`;
    const t = root.firstElementChild;
    if (undo) t.querySelector('.toast-undo').addEventListener('click', () => { undo(); root.innerHTML = ''; });
    void t.offsetHeight;
    t.classList.add('show');
    toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { if (t.parentNode) t.remove(); }, 250); }, undo ? 4500 : 2200);
  }

  /* ======================================================= CLICK ACTIONS */
  document.addEventListener('click', e => {
    const gEl = e.target.closest('[data-g]');
    if (gEl && !gEl.disabled && !gEl.closest('.sheet-wrap')) { gerenteAction(gEl); return; }
    const el = e.target.closest('[data-action]');
    if (!el || el.disabled || el.closest('.sheet-wrap')) return;
    const a = el.dataset.action;
    const c = state.comandas[currentCid];
    switch (a) {
      case 'nav': go(el.dataset.to); break;
      case 'toggle-theme': {
        const dark = document.documentElement.dataset.theme === 'dark';
        state.settings.theme = dark ? 'light' : 'dark'; save(); applyTheme(); render(); break;
      }
      case 'open-settings': openSettings(); break;
      case 'switch-operator': switchOperator(); break;
      case 'mesas-filter': ui.mesasFilter = el.dataset.f; renderMesas(); break;
      case 'open-mesa': {
        const n = +el.dataset.n;
        const cc = state.comandas['M' + n] || createComanda('mesa', n);
        ui.q = ''; go('#/c/' + cc.id); break;
      }
      case 'open-comanda': {
        const cc = state.comandas[el.dataset.cid];
        if (!cc) break;
        ui.q = '';
        go((cc.status === 'closing' ? '#/r/' : '#/c/') + cc.id); break;
      }
      case 'new-avulsa': openNewAvulsa(); break;

      // builder
      case 'cat': ui.cat = el.dataset.cat; ui.q = ''; { const q = $('#q'); if (q) q.value = ''; $('.search-clear').classList.add('hidden'); }
        renderCats(); renderProducts(c); window.scrollTo(0, 0); break;
      case 'clear-search': ui.q = ''; $('#q').value = ''; el.classList.add('hidden'); renderCats(); renderProducts(c); $('#q').focus(); break;
      case 'prod-inc': quickAdd(el.dataset.pid); break;
      case 'prod-dec': decProduct(el.dataset.pid); break;
      case 'prod-quick': quickAdd(el.dataset.pid, PRODUCT_BY_ID[el.dataset.pid].quick); break;
      case 'prod-open': openItemSheet(el.dataset.pid); break;

      // resumo
      case 'line-inc': case 'line-dec': {
        const l = c && c.items.find(x => x.uid === el.dataset.uid);
        if (!l) break;
        if (a === 'line-dec' && l.qty === 1) { removeLine(c, l.uid); break; }
        l.qty += a === 'line-inc' ? 1 : -1;
        if (a === 'line-inc') c.lastOrderAt = now();
        save(); vibrate(6); renderResumo(c); break;
      }
      case 'line-edit': {
        const l = c && c.items.find(x => x.uid === el.dataset.uid);
        if (l) openItemSheet(l.pid, l.uid); break;
      }
      case 'disc-type': c.discountType = el.dataset.val; save(); renderResumo(c); break;
      case 'people': c.people = Math.min(30, Math.max(1, (c.people || 1) + +el.dataset.d)); save(); resumoUpdate && resumoUpdate(); break;
      case 'pay': c.payment = c.payment === el.dataset.val ? null : el.dataset.val; save(); renderResumo(c);
        if (c.payment === 'dinheiro') { const ci = $('#cash'); ci && ci.scrollIntoView({ block: 'center' }); } break;
      case 'cash-quick': c.cashInput = (+el.dataset.val / 100).toFixed(2).replace('.', ','); save(); $('#cash').value = c.cashInput; resumoUpdate && resumoUpdate(); break;
      case 'toggle-closing': c.status = c.status === 'closing' ? 'open' : 'closing'; save(); renderResumo(c);
        toast(c.status === 'closing' ? 'Marcada como aguardando fechamento' : 'Comanda voltou para aberta'); break;
      case 'move-comanda': openMoveSheet(c); break;
      case 'rename': if (c) openRenameSheet(c); break;
      case 'send-kitchen': if (c) sendToKitchen(c); break;
      case 'reprint': if (c) reprintTicket(c, el.dataset.n); break;
      case 'copy-comanda': copyText(comandaText(c), 'Resumo copiado'); break;
      case 'close-comanda': closeComanda(c); break;
      case 'free-comanda': {
        if (!c || c.items.length) break;
        const copy = JSON.parse(JSON.stringify(c));
        delete state.comandas[c.id]; save(); currentCid = null; go('#/');
        toast(`${shortLabel(copy)} liberada`, { undo: () => { if (!state.comandas[copy.id]) { state.comandas[copy.id] = copy; save(); render(); } } });
        break;
      }

      // histórico
      case 'reopen': reopenFromHistory(el.dataset.hid); break;
      case 'shift-report': openReport(shiftReport()); break;
      case 'last-report': { const r = loadLastReport(); if (r) openReport(r, 'Último dia encerrado'); break; }
      case 'end-shift': confirmSheet('Encerrar o dia?', CLOUD ? `A lista de ${state.history.length} comanda(s) fechada(s) será zerada em todos os aparelhos e um novo turno começa agora. As vendas continuam guardadas nos relatórios do gerente. Comandas abertas continuam abertas. Em seguida você pode imprimir ou salvar o relatório.` : `O histórico de ${state.history.length} comanda(s) fechada(s) será zerado e um novo turno começa agora. Em seguida você pode imprimir ou salvar o relatório. Comandas abertas continuam abertas.`, 'Encerrar o dia', endShift); break;

      // login
      case 'login-pick': ui.login.selected = el.dataset.id; ui.login.pin = ''; ui.login.error = ''; renderLogin(); break;
      case 'login-unpick': ui.login.selected = null; ui.login.pin = ''; renderLogin(); break;
      case 'pin-key': pinKey(el.dataset.k); break;
      case 'login-disable': state.settings.loginRequired = false; save(); toast('Login de teste desligado'); // segue para 'login-exit'
      // falls through
      case 'login-exit': ui.login = { simulate: false, selected: null, pin: '', error: '' }; go('#/', true); break;
    }
  });

  // Atualiza os tempos ("há X min") na tela de mesas
  setInterval(() => { if (parseRoute().name === 'mesas' && !sheetEl) renderMesas(); }, 30000);

  /* ================================================================= BOOT */
  /* ---------------------------------------------------- nuvem (Supabase) */
  // Mudança vinda de outro aparelho: redesenha sem atrapalhar quem está digitando
  let pendingRender = false;
  function safeRender() {
    const a = document.activeElement;
    if (sheetEl || (a && a.matches && a.matches('input, textarea'))) { pendingRender = true; return; }
    pendingRender = false;
    const r = parseRoute();
    if (r.name === 'builder' && state.comandas[r.cid]) rerender(); else render();
  }
  document.addEventListener('focusout', () => setTimeout(() => { if (pendingRender) safeRender(); }, 60));
  // Troca o conteúdo mantendo o mesmo objeto (telas abertas guardam a referência)
  function assignInPlace(target, src) {
    Object.keys(target).forEach(k => { delete target[k]; });
    return Object.assign(target, src);
  }
  function applyLoja(d) {
    if (!d) return;
    if (d.tableNames) state.settings.tableNames = d.tableNames;
    if (d.tableCount) state.settings.tableCount = d.tableCount;
    if (d.avulsaSeq) state.avulsaSeq = d.avulsaSeq;
    if (d.ticketSeq) state.ticketSeq = d.ticketSeq;
    if (d.shiftStartedAt) state.shiftStartedAt = d.shiftStartedAt;
    // Turno novo: o que é de turnos anteriores sai da tela (continua nos relatórios do gerente)
    state.history = state.history.filter(h => (h.closedAt || 0) >= (state.shiftStartedAt || 0));
  }
  function persistLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignora */ }
  }
  const cloudHooks = {
    getState: () => state,
    replaceAll({ comandas, history, loja }) {
      const next = {};
      Object.entries(comandas).forEach(([id, c]) => {
        const cur = state.comandas[id];
        next[id] = cur && cur !== c ? assignInPlace(cur, c) : c;
      });
      state.comandas = next;
      state.history = history;
      applyLoja(loja);
      persistLocal();
      safeRender();
    },
    applyLoja,
    changed() { persistLocal(); safeRender(); },
    onAuth(u) {
      if (u) {
        const r = parseRoute();
        if (r.name === 'login') go('#/', true); else render();
        toast(`Bem-vindo(a), ${u.name}!`);
      } else {
        go('#/login', true);
      }
    },
    onStatus(st) {
      $$('.sync-dot').forEach(d => { d.dataset.s = st; d.title = syncLabel(); });
      const l = $('#sync-label'); if (l) l.textContent = syncLabel();
    },
  };

  applyTheme();
  if (CLOUD) {
    view.innerHTML = `<div class="boot"><div class="logo logo-lg" aria-hidden="true">${LOGO}</div><p class="muted">Carregando…</p></div>`;
    Cloud.init(cloudHooks).catch(e => console.warn('Falha ao iniciar a nuvem', e)).then(() => render());
  } else {
    render();
  }

  // Funcionamento offline (só no site publicado em https ou localhost; não roda abrindo o arquivo nem dentro de molduras)
  if ('serviceWorker' in navigator && !inFrame && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* sem offline */ }); });
  }
})();
