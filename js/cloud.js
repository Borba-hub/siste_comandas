/* =====================================================================
 * BORBA COMANDAS — Nuvem (Supabase)
 * Login de verdade (Supabase Auth, e-mail + senha) e sincronização das
 * comandas, histórico e dados da loja entre todos os aparelhos, em tempo real.
 *
 * Como funciona: o app continua salvando tudo no localStorage (abre rápido e
 * aguenta Wi-Fi ruim). A cada alteração, este arquivo compara o estado com o
 * que já está no banco e envia só o que mudou. Mudanças feitas em outros
 * aparelhos chegam pelo Realtime e são aplicadas na tela.
 *
 * Se js/env.js não tiver URL/chave (ou a biblioteca não carregar), Cloud.enabled
 * fica false e o app funciona só no aparelho, como antes.
 * ===================================================================== */
'use strict';

window.Cloud = (function () {
  const env = window.APP_ENV || {};
  const lib = window.supabase;
  const enabled = !!(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY && lib && lib.createClient);
  if (!enabled) return { enabled: false };

  // O login vale só enquanto o app está aberto (sessionStorage): fechou e abriu, pede a senha de novo.
  // Apaga também o login que versões antigas deixavam guardado no aparelho.
  try { localStorage.removeItem('marcosLanches.auth'); } catch (e) { /* ignora */ }
  const sb = lib.createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'marcosLanches.auth', storage: window.sessionStorage },
  });

  const DOMINIO_GARCOM = 'marcoslanches.app'; // igual ao da função "equipe"
  let app = null;            // ganchos do app.js
  let user = null;           // { id, email, name }
  let channel = null;
  let ready = false;         // já baixou o estado do banco?
  let status = 'offline';    // offline | syncing | online | error
  let pushTimer = null, pushing = false, pushAgain = false, retryTimer = null;

  // Última versão confirmada no banco, para saber o que mudou (JSON canônico)
  // Fica salvo no aparelho: assim, alterações feitas sem internet não se perdem ao recarregar
  const SYNC_KEY = 'marcosLanches.sync.v1';
  const synced = { comandas: new Map(), historico: new Map(), loja: null, base: false };
  // Vale para qualquer usuário: os dados são da loja, e o que ficou pendente deve subir mesmo se outra pessoa entrar
  function loadSynced() {
    try {
      const o = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null');
      if (o && o.c && o.h) {
        synced.comandas = new Map(o.c); synced.historico = new Map(o.h); synced.loja = o.l; synced.base = true;
        return;
      }
    } catch (e) { /* ignora */ }
    clearSynced();
  }
  let saveSyncedTimer = null;
  function saveSynced() {
    clearTimeout(saveSyncedTimer);
    saveSyncedTimer = setTimeout(() => {
      if (!user || !synced.base) return;
      try { localStorage.setItem(SYNC_KEY, JSON.stringify({ c: [...synced.comandas], h: [...synced.historico], l: synced.loja })); } catch (e) { /* cheio */ }
    }, 300);
  }
  function clearSynced() {
    synced.comandas = new Map(); synced.historico = new Map(); synced.loja = null; synced.base = false;
    try { localStorage.removeItem(SYNC_KEY); } catch (e) { /* ignora */ }
  }

  // JSON com chaves ordenadas: o jsonb do Postgres muda a ordem das chaves
  function stable(v) {
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return JSON.stringify(v === undefined ? null : v);
  }
  const lojaOf = s => ({
    tableNames: s.settings.tableNames || {},
    tableCount: s.settings.tableCount,
    avulsaSeq: s.avulsaSeq,
    ticketSeq: s.ticketSeq,
    shiftStartedAt: s.shiftStartedAt,
  });

  function setStatus(s) { if (status !== s) { status = s; app && app.onStatus && app.onStatus(s); } }

  async function loadProfile(u) {
    const meta = u.user_metadata || {};
    let name = meta.nome || meta.name || '';
    let papel = 'garcom';
    try {
      const { data } = await sb.from('perfis').select('nome, papel').eq('id', u.id).maybeSingle();
      if (data && data.nome) name = data.nome;
      if (data && data.papel) papel = data.papel;
    } catch (e) { /* usa o metadata */ }
    return { id: u.id, email: u.email || '', papel, name: name || (u.email || '').split('@')[0] || 'Garçom' };
  }

  /* -------------------------------------------------------- baixar estado */
  async function pull() {
    setStatus('syncing');
    const [loja, com] = await Promise.all([
      sb.from('loja').select('dados').eq('id', 1).maybeSingle(),
      sb.from('comandas').select('id, dados'),
    ]);
    if (loja.error) throw loja.error;
    // O histórico fica guardado para sempre (relatórios); aqui só o do turno atual
    const turno = (loja.data && loja.data.dados.shiftStartedAt) || app.getState().shiftStartedAt;
    const his = await sb.from('historico').select('id, dados').gte('fechado_em', new Date(turno).toISOString())
      .order('fechado_em', { ascending: false });
    const err = loja.error || com.error || his.error;
    if (err) throw err;

    if (loja.data) {
      // O banco manda. Só o que foi mexido NESTE aparelho e ainda não subiu
      // (sem internet, por ex.) é mantido e enviado logo em seguida.
      const s = app.getState();
      const keep = synced.base; // sem base (aparelho novo / depois de Sair) → só o banco
      const remC = new Map(com.data.map(r => [r.id, r.dados]));
      const remH = new Map(his.data.map(r => [r.id, r.dados]));
      const comandas = {};
      if (keep) Object.values(s.comandas).forEach(c => { if (stable(c) !== synced.comandas.get(c.id)) comandas[c.id] = c; });
      remC.forEach((d, id) => {
        if (comandas[id]) return;
        // apagada aqui sem internet e ninguém mexeu nela depois → continua apagada
        if (keep && !s.comandas[id] && synced.comandas.get(id) === stable(d)) return;
        comandas[id] = d;
      });
      const history = [];
      if (keep) s.history.forEach(h => { if (!remH.has(h.hid) && !synced.historico.has(h.hid)) history.push(h); });
      remH.forEach((d, id) => {
        if (keep && synced.historico.has(id) && !s.history.some(h => h.hid === id) && synced.historico.get(id) === stable(d)) return;
        history.push(d);
      });
      history.sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));
      const lojaLocalPending = keep && stable(lojaOf(s)) !== synced.loja;

      synced.comandas = new Map([...remC].map(([id, d]) => [id, stable(d)]));
      synced.historico = new Map([...remH].map(([id, d]) => [id, stable(d)]));
      synced.loja = stable(loja.data.dados);
      app.replaceAll({ comandas, history, loja: lojaLocalPending ? null : loja.data.dados });
    }
    // Banco vazio (primeiro uso): o push() abaixo sobe o que já existe neste aparelho
    synced.base = true;
    saveSynced();
    ready = true;
    setStatus('online');
    schedulePush(0);
  }

  /* --------------------------------------------------------- enviar mudanças */
  function schedulePush(ms = 400) {
    if (!ready || !user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, ms);
  }
  async function push() {
    if (!ready || !user) return;
    if (pushing) { pushAgain = true; return; }
    pushing = true; pushAgain = false;
    const s = app.getState();
    const upC = [], upH = [], delC = [], delH = [], seenC = new Set(), seenH = new Set();
    const newC = new Map(), newH = new Map();

    Object.values(s.comandas).forEach(c => {
      seenC.add(c.id);
      const j = stable(c);
      if (synced.comandas.get(c.id) !== j) { upC.push({ id: c.id, dados: c, atualizado_em: new Date().toISOString() }); newC.set(c.id, j); }
    });
    synced.comandas.forEach((_, id) => { if (!seenC.has(id)) delC.push(id); });

    s.history.forEach(h => {
      seenH.add(h.hid);
      const j = stable(h);
      if (synced.historico.get(h.hid) !== j) { upH.push({ id: h.hid, dados: h, fechado_em: new Date(h.closedAt || Date.now()).toISOString() }); newH.set(h.hid, j); }
    });
    // Some do aparelho: se é do turno atual foi reaberta (apaga no banco);
    // se é de turno anterior, só saiu da tela e continua guardada para os relatórios
    const oldH = [];
    synced.historico.forEach((j, id) => {
      if (seenH.has(id)) return;
      let at = 0; try { at = JSON.parse(j).closedAt || 0; } catch (e) { /* ignora */ }
      if (at >= (s.shiftStartedAt || 0)) delH.push(id); else oldH.push(id);
    });
    if (oldH.length) { oldH.forEach(id => synced.historico.delete(id)); saveSynced(); }

    const loja = lojaOf(s), lojaJ = stable(loja);
    const lojaChanged = synced.loja !== lojaJ;

    if (!upC.length && !upH.length && !delC.length && !delH.length && !lojaChanged) { pushing = false; return; }
    setStatus('syncing');
    try {
      const ops = [];
      if (upC.length) ops.push(sb.from('comandas').upsert(upC));
      if (delC.length) ops.push(sb.from('comandas').delete().in('id', delC));
      if (upH.length) ops.push(sb.from('historico').upsert(upH));
      if (delH.length) ops.push(sb.from('historico').delete().in('id', delH));
      if (lojaChanged) ops.push(sb.from('loja').upsert({ id: 1, dados: loja, atualizado_em: new Date().toISOString() }));
      const res = await Promise.all(ops);
      const bad = res.find(r => r.error);
      if (bad) throw bad.error;
      newC.forEach((j, id) => synced.comandas.set(id, j));
      delC.forEach(id => synced.comandas.delete(id));
      newH.forEach((j, id) => synced.historico.set(id, j));
      delH.forEach(id => synced.historico.delete(id));
      if (lojaChanged) synced.loja = lojaJ;
      saveSynced();
      setStatus('online');
    } catch (e) {
      console.warn('Falha ao sincronizar', e);
      setStatus('error');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => schedulePush(0), 5000);
    } finally {
      pushing = false;
      if (pushAgain) schedulePush(0);
    }
  }

  /* ------------------------------------------- mudanças de outros aparelhos */
  // Só aplica se este aparelho não tem alteração própria pendente naquele item
  function onComanda(p) {
    const s = app.getState();
    if (p.eventType === 'DELETE') {
      const id = p.old && p.old.id;
      if (!id) return;
      const local = s.comandas[id];
      if (local && stable(local) !== synced.comandas.get(id)) return; // mexido aqui
      synced.comandas.delete(id); saveSynced();
      if (local) { delete s.comandas[id]; app.changed(id); }
      return;
    }
    const r = p.new; const j = stable(r.dados);
    const local = s.comandas[r.id];
    const localJ = local ? stable(local) : undefined;
    if (localJ === j) { synced.comandas.set(r.id, j); return; }
    if (local && localJ !== synced.comandas.get(r.id)) return;
    synced.comandas.set(r.id, j);
    if (local) { Object.keys(local).forEach(k => { delete local[k]; }); Object.assign(local, r.dados); } // mesma referência
    else s.comandas[r.id] = r.dados;
    saveSynced();
    app.changed(r.id);
  }
  function onHistorico(p) {
    const s = app.getState();
    if (p.eventType === 'DELETE') {
      const id = p.old && p.old.id;
      if (!id) return;
      synced.historico.delete(id); saveSynced();
      const i = s.history.findIndex(h => h.hid === id);
      if (i >= 0) { s.history.splice(i, 1); app.changed(); }
      return;
    }
    const r = p.new; const j = stable(r.dados);
    if ((r.dados.closedAt || 0) < (s.shiftStartedAt || 0)) return; // turno anterior
    synced.historico.set(r.id, j); saveSynced();
    const i = s.history.findIndex(h => h.hid === r.id);
    if (i >= 0) { if (stable(s.history[i]) === j) return; s.history[i] = r.dados; }
    else { s.history.push(r.dados); s.history.sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0)); }
    app.changed();
  }
  function onLoja(p) {
    if (p.eventType === 'DELETE' || !p.new) return;
    const s = app.getState();
    const j = stable(p.new.dados);
    if (stable(lojaOf(s)) !== synced.loja) return; // alteração local pendente
    synced.loja = j; saveSynced();
    if (stable(lojaOf(s)) === j) return;
    app.applyLoja(p.new.dados);
    app.changed();
  }

  function subscribe() {
    unsubscribe();
    let first = true;
    channel = sb.channel('comandas-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comandas' }, onComanda)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'historico' }, onHistorico)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'loja' }, onLoja)
      .subscribe(st => {
        // Ao reconectar, baixa tudo de novo para não perder nada que mudou no meio
        if (st === 'SUBSCRIBED') { if (!first && ready) pull().catch(() => setStatus('error')); first = false; }
        if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setStatus('error');
      });
  }
  function unsubscribe() { if (channel) { sb.removeChannel(channel); channel = null; } }

  async function startSync() {
    ready = false;
    try { await pull(); } catch (e) { console.warn('Falha ao baixar dados', e); setStatus('error'); setTimeout(() => user && startSync(), 5000); return; }
    subscribe();
  }

  /* -------------------------------------------------------------- público */
  async function init(hooks) {
    app = hooks;
    const { data } = await sb.auth.getSession();
    if (data.session) { user = await loadProfile(data.session.user); loadSynced(); startSync(); }
    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        if (user) { user = null; ready = false; unsubscribe(); clearSynced(); setStatus('offline'); app.onAuth(null); }
        return;
      }
      if (event === 'SIGNED_IN' && (!user || user.id !== session.user.id)) {
        // fora do callback para não travar o cliente de auth
        setTimeout(async () => { user = await loadProfile(session.user); loadSynced(); app.onAuth(user); startSync(); }, 0);
      }
    });
    window.addEventListener('online', () => schedulePush(0));
    window.addEventListener('pagehide', () => { if (pushTimer) { clearTimeout(pushTimer); push(); } });
    return user;
  }

  async function signIn(email, password) {
    // Garçons entram só com o usuário (ex.: "joao"), que vira joao@marcoslanches.app
    let login = email.trim().toLowerCase();
    if (login && !login.includes('@')) login += '@' + DOMINIO_GARCOM;
    const { error } = await sb.auth.signInWithPassword({ email: login, password });
    if (error) {
      const msg = /invalid login/i.test(error.message) ? 'Usuário ou senha incorretos'
        : /email not confirmed/i.test(error.message) ? 'E-mail ainda não confirmado'
        : /fetch|network/i.test(error.message) ? 'Sem conexão com o servidor'
        : error.message;
      return { error: msg };
    }
    return { error: null };
  }
  async function signOut() {
    clearTimeout(pushTimer);
    await push().catch(() => {});
    await sb.auth.signOut();
  }
  async function setName(nome) {
    if (!user) return;
    const { error } = await sb.from('perfis').update({ nome }).eq('id', user.id);
    if (!error) user.name = nome;
    return !error;
  }

  async function setPassword(atual, nova) {
    if (!user) return { erro: 'Faça login novamente' };
    // confere a senha atual antes de trocar
    const { error: e1 } = await signIn(user.email, atual);
    if (e1) return { erro: /incorretos/.test(e1) ? 'Senha atual incorreta' : e1 };
    const { error } = await sb.auth.updateUser({ password: nova });
    if (!error) return {};
    return { erro: error.code === 'same_password' ? 'A nova senha é igual à atual'
      : error.code === 'weak_password' ? 'Senha fraca: escolha outra' : 'Não foi possível trocar a senha' };
  }

  /* -------------------------------------------------------------- gerente */
  // Contas de garçom: passa pela função "equipe" no servidor, que confere se é o gerente
  async function equipe(acao, dados) {
    const { data, error } = await sb.functions.invoke('equipe', { body: { acao, ...dados } });
    if (error) {
      let msg = 'Não foi possível concluir (sem conexão?)';
      try { const b = await error.context.json(); if (b && b.erro) msg = b.erro; } catch (e) { /* ignora */ }
      return { erro: msg };
    }
    return data || {};
  }
  async function listarEquipe() {
    const { data, error } = await sb.from('perfis').select('id, nome, email, papel, criado_em').order('nome');
    return error ? { erro: error.message } : { lista: data };
  }
  // Comandas fechadas entre duas datas (para os relatórios)
  async function vendas(desde, ate) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('historico').select('id, dados, fechado_em')
        .gte('fechado_em', desde.toISOString()).lt('fechado_em', ate.toISOString())
        .order('fechado_em', { ascending: true }).range(from, from + 999);
      if (error) return { erro: error.message };
      out.push(...data.map(r => r.dados));
      if (data.length < 1000) break;
    }
    return { lista: out };
  }
  async function custos() {
    const { data, error } = await sb.from('custos').select('produto_id, custo');
    if (error) return { erro: error.message };
    return { mapa: Object.fromEntries(data.map(r => [r.produto_id, r.custo])) };
  }
  async function salvarCusto(pid, centavos) {
    const { error } = await sb.from('custos').upsert({ produto_id: pid, custo: centavos, atualizado_em: new Date().toISOString() });
    return !error;
  }

  return {
    enabled: true,
    equipe, listarEquipe, vendas, custos, salvarCusto,
    dominio: DOMINIO_GARCOM,
    client: sb,
    init, signIn, signOut, setName, setPassword,
    push: () => schedulePush(),
    user: () => user,
    status: () => status,
  };
})();
