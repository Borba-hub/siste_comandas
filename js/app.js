/* =====================================================================
 * MARCOS LANCHES — SISTEMA DE COMANDAS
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
    printer: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
  };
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
        <div class="logo" aria-hidden="true">ML</div>
        <div class="brand-text"><strong>MARCOS LANCHES</strong><small>Comandas</small></div>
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
    const out = [`MARCOS LANCHES — ${shortLabel(c)}`, `Aberta ${hhmm(c.createdAt)}${c.waiter ? ' · ' + c.waiter : ''}`, ''];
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
    const out = [center('MARCOS LANCHES'), center(`PEDIDO #${t.number}${t.reprint ? ' (REIMPRESSAO)' : ''}`), hr,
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
    align(1); bold(true); size(0x11); txt('MARCOS LANCHES'); size(0);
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
        <div class="tk-head"><strong>MARCOS LANCHES</strong><span>PEDIDO #${t.number}${t.reprint ? ' · REIMPRESSÃO' : ''}</span></div>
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
  async function deliverTicket(t) {
    const text = ticketText(t);
    switch (printMode()) {
      case 'none':
        return true;
      case 'webhook':
        try {
          const r = await fetch(PRINT_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticket: t, text, escposBase64: toBase64(ticketEscPos(t)), copies: PRINT_COPIES, paperMm: paperMm() }),
          });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return true;
        } catch (e) {
          toast('Impressora não respondeu (' + e.message + '). Nada foi marcado como enviado.');
          return false;
        }
      case 'rawbt': {
        /* Android + app RawBT (Play Store), que fala com a impressora Bluetooth.
         * Se o RawBT não estiver instalado, o Android abre a página dele na loja. */
        const one = ticketEscPos(t);
        const copies = Math.max(1, PRINT_COPIES);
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
        root.innerHTML = ticketHtml(t);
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
        <button class="btn btn-soft" data-action="copy-report" ${H.length ? '' : 'disabled'}>${icon('copy')} Copiar relatório</button>
        <button class="btn btn-danger-soft" data-action="end-shift">Encerrar turno</button>
      </div>
      ${tabbar('historico')}`;
  }

  function shiftReport() {
    const H = state.history;
    const total = H.reduce((s, h) => s + h.totals.total, 0);
    const out = [`MARCOS LANCHES — Relatório do turno`, `${new Date(state.shiftStartedAt).toLocaleDateString('pt-BR')} ${hhmm(state.shiftStartedAt)} → ${hhmm(now())}`, '',
      `Comandas fechadas: ${H.length}`, `Faturado: ${money(total)}`];
    PAYMENTS.forEach(p => {
      const v = H.filter(h => h.payment === p.id).reduce((s, h) => s + h.totals.total, 0);
      if (v) out.push(`  ${p.name}: ${money(v)}`);
    });
    const qty = {};
    H.forEach(h => h.items.forEach(l => { qty[l.name] = (qty[l.name] || 0) + l.qty; }));
    out.push('', 'Itens vendidos:');
    Object.entries(qty).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => out.push(`  ${v}x ${k}`));
    return out.join('\n');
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
          <div class="logo logo-lg" aria-hidden="true">ML</div>
          <h1>MARCOS LANCHES</h1>
          <p>Sistema de Comandas</p>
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
          <div class="logo logo-lg" aria-hidden="true">ML</div>
          <h1>MARCOS LANCHES</h1>
          <p>Sistema de Comandas</p>
        </div>
        <form id="cloud-login" class="login-form" novalidate>
          <h2 class="login-q">Entrar na sua conta</h2>
          <label class="field-label" for="lg-email">E-mail</label>
          <input id="lg-email" class="input" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required>
          <label class="field-label mt" for="lg-pass">Senha</label>
          <input id="lg-pass" class="input" type="password" autocomplete="current-password" required>
          <p class="pin-err" id="lg-err" role="alert"></p>
          <button class="btn btn-primary btn-block btn-xl" type="submit" id="lg-btn">Entrar</button>
          <p class="muted small center mt">As contas da equipe são criadas pelo gerente no painel do Supabase (Authentication → Users).</p>
        </form>
      </div>`;
    const form = $('#cloud-login');
    const email = $('#lg-email'), pass = $('#lg-pass'), err = $('#lg-err'), btn = $('#lg-btn');
    try { email.value = localStorage.getItem('marcosLanches.lastEmail') || ''; } catch (e) { /* ignora */ }
    (email.value ? pass : email).focus();
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (!email.value.trim() || !pass.value) { err.textContent = 'Preencha e-mail e senha'; return; }
      btn.disabled = true; btn.textContent = 'Entrando…'; err.textContent = '';
      const { error } = await Cloud.signIn(email.value, pass.value);
      if (error) {
        btn.disabled = false; btn.textContent = 'Entrar'; err.textContent = error;
        pass.value = ''; pass.focus(); vibrate(60);
        return;
      }
      try { localStorage.setItem('marcosLanches.lastEmail', email.value.trim()); } catch (e2) { /* ignora */ }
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
          <div class="set-row"><span><b>${esc(operatorName() || '—')}</b><br><small class="muted">${esc((Cloud.user() || {}).email || '')}</small></span>
            <button class="btn btn-soft btn-sm" data-sheet="switch-op">Sair</button></div>
          <button class="btn btn-soft btn-block" data-sheet="my-name">${icon('edit')} Alterar meu nome</button>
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
          <button class="btn btn-danger-soft btn-block" data-sheet="wipe">${icon('trash')} Apagar comandas e histórico</button>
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
        if (a === 'wipe') confirmSheet('Apagar tudo?', CLOUD ? 'Todas as comandas abertas e o histórico do turno serão apagados em TODOS os aparelhos. Não dá para desfazer.' : 'Todas as comandas abertas e o histórico do turno serão apagados deste aparelho. Não dá para desfazer.', 'Apagar tudo', () => {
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
      case 'copy-report': copyText(shiftReport(), 'Relatório copiado'); break;
      case 'end-shift': confirmSheet('Encerrar turno?', `O histórico de ${state.history.length} comanda(s) fechada(s) será zerado e um novo turno começa agora. Copie o relatório antes, se precisar. Comandas abertas continuam abertas.`, 'Encerrar turno', () => {
        state.history = []; state.shiftStartedAt = now(); save(); render(); toast('Novo turno iniciado');
      }); break;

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
    view.innerHTML = '<div class="boot"><div class="logo logo-lg" aria-hidden="true">ML</div><p class="muted">Carregando…</p></div>';
    Cloud.init(cloudHooks).catch(e => console.warn('Falha ao iniciar a nuvem', e)).then(() => render());
  } else {
    render();
  }

  // Funcionamento offline (só no site publicado em https ou localhost; não roda abrindo o arquivo nem dentro de molduras)
  if ('serviceWorker' in navigator && !inFrame && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* sem offline */ }); });
  }
})();
