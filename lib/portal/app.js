/*
 * Portal da empresa: interface do portal (canais, pedidos de compras, políticas e administração).
 * Portado do artifact original. A camada de dados agora é o Supabase (Postgres + Auth + Storage + Realtime),
 * com as regras de acesso aplicadas no banco por políticas RLS (ver supabase/migrations).
 */
import { esc, IC, P, COLORS, SETORES, STATUS, CATS, PRIOR, SHELL } from './ui';

const arr = (a) => (Array.isArray(a) ? a : []);

const BUCKET = 'anexos';
const WEEK = 7 * 864e5;
const ms = (t) => (t ? Date.parse(t) : 0);

/* ---------- conversão linhas do banco -> objetos da interface ---------- */
const MAP = {
  channels: (r) => ({ id: r.id, name: r.name, desc: r.descr || '', icon: r.icon, color: r.color, postBy: r.post_by, order: r.sort_order, setores: arr(r.setores) }),
  posts: (r) => ({ id: r.id, ch: r.channel_id, title: r.title || '', body: r.body || '', files: r.files || [], author: r.author, authorLabel: r.author_label, at: ms(r.created_at), pinned: r.pinned }),
  pedidos: (r) => ({
    id: r.id, n: r.n, code: r.code, at: ms(r.created_at), author: r.author, solicitante: r.solicitante || '', setor: r.setor || '', cc: r.cc || '',
    prioridade: r.prioridade || 'Normal', prazo: r.prazo || '', fornecedor: r.fornecedor || '', obs: r.obs || '', itens: r.itens || [], files: r.files || [], status: r.status,
    hist: (r.pedido_historico || []).slice().sort((a, b) => a.id - b.id).map((h) => ({ s: h.status, by: h.by_user, at: ms(h.at) })),
  }),
  politicas: (r) => ({
    id: r.id, titulo: r.titulo, cat: r.cat, resumo: r.resumo || '', texto: r.texto || '', versao: r.versao, obrigatoria: r.obrigatoria, publicada: r.publicada,
    vigencia: r.vigencia || '', revisao: r.revisao || '', responsavel: r.responsavel || '', files: r.files || [], at: ms(r.created_at), updatedAt: ms(r.updated_at), by: r.updated_by, setores: arr(r.setores),
  }),
};

export function startPortal({ supabase: sb, session, root }) {
  const ac = new AbortController();
  const on = (type, fn) => document.addEventListener(type, fn, { signal: ac.signal });
  root.innerHTML = SHELL;
  const $ = (s) => root.ownerDocument.querySelector(s);
  const sleep = (t) => new Promise((r) => setTimeout(r, t));

  const S = {
    user: session.user, id: session.user.id, owner: false, admins: [], site: {}, channels: [], posts: [], pedidos: [], members: {}, people: {},
    ready: {}, view: 'inicio', q: '', canWrite: true, drafts: {}, pdraft: null, pfilter: 'Abertos', atab: 'membros', uploading: 0, offline: false,
    seen: {}, seenLoaded: false, pols: [], acks: {}, entry: {}, nav: 'side', assets: true,
    replies: [], setores: [...SETORES], openThreads: {}, rdrafts: {},
  };
  S.myName = session.user.user_metadata?.name || (session.user.email || '').split('@')[0];
  try { S.nav = localStorage.getItem('portal-nav') || 'side'; } catch {}
  try { const d = JSON.parse(sessionStorage.getItem('portal-drafts') || 'null'); if (d) { S.drafts = d.drafts || {}; S.pdraft = d.pdraft || null; } } catch {}

  /* ---------- helpers ---------- */
  const isAdmin = () => S.owner || (S.id && S.admins.includes(S.id));
  const myMember = () => (S.id ? S.members[S.id] : null);
  const mySetores = () => myMember()?.setores || [];
  const canPedido = () => isAdmin() || mySetores().includes('Almoxarifado');
  const setoresTxt = (a) => (a?.length ? a.join(', ') : 'Toda a empresa');
  const repliesOf = (id) => S.replies.filter((r) => r.post === id);
  const setorChecks = (name, sel, hint) => `<div class="setchk" id="${name}">${S.setores.map((s) => `<label class="chip-chk${sel.includes(s) ? ' on' : ''}"><input type="checkbox" value="${esc(s)}"${sel.includes(s) ? ' checked' : ''}>${esc(s)}</label>`).join('')}</div>${hint ? `<p class="note" style="margin:6px 0 0">${hint}</p>` : ''}`;
  const readChecks = (name) => [...document.querySelectorAll('#' + name + ' input:checked')].map((i) => i.value);
  const nameOf = (id) => S.people[id]?.name || '';
  const initials = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  const colorOf = (id) => { let h = 0; for (const c of String(id || 'x')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
  const avatar = (id, label) => `<div class="av" style="background:${colorOf(id || label)}">${esc(initials(label))}</div>`;
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
  function ago(t) { const s = (t - Date.now()) / 1000, a = Math.abs(s); if (a < 60) return 'agora'; if (a < 3600) return rtf.format(Math.round(s / 60), 'minute'); if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour'); if (a < 604800) return rtf.format(Math.round(s / 86400), 'day'); return new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }); }
  const dt = (t) => new Date(t).toLocaleDateString('pt-BR');
  const size = (b) => (b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const pnum = (p) => p.code || 'PC-' + new Date(p.at).getFullYear() + '-' + String(p.n || 0).padStart(4, '0');
  const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'canal';
  function toast(m) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.append(d); setTimeout(() => d.remove(), 3200); }
  function fail(e) {
    console.warn(e);
    const denied = e?.code === '42501' || /row-level security|permission denied/i.test(e?.message || '');
    toast(denied ? 'Você não tem permissão para salvar aqui.' : /exceeded|too large|payload/i.test(e?.message || '') ? 'Arquivo grande demais ou espaço cheio.' : 'Não foi possível salvar. Tente de novo.');
  }
  const chk = ({ data, error }) => { if (error) throw error; return data; };
  const chById = (id) => S.channels.find((c) => c.id === id);
  function download(filename, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  async function authedFetch(url, body, method = 'POST') {
    const { data } = await sb.auth.getSession();
    const r = await fetch(url, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Falha'), { status: r.status });
    return j;
  }

  /* ---------- anexos (Supabase Storage, bucket privado com links assinados) ---------- */
  const urlCache = new Map();
  const cached = (path) => { const c = urlCache.get(path); return c && c.exp > Date.now() ? c.url : null; };
  function fileHtml(f) {
    const u = cached(f.id) || '#';
    if (/^image\//.test(f.type)) return `<a href="${esc(u)}" data-path="${esc(f.id)}" target="_blank" rel="noopener" title="${esc(f.name)}"><img class="thumb" ${u !== '#' ? `src="${esc(u)}"` : ''} data-path="${esc(f.id)}" alt="${esc(f.name)}" loading="lazy"></a>`;
    return `<a class="file" href="${esc(u)}" data-path="${esc(f.id)}" data-name="${esc(f.name)}" target="_blank" rel="noopener">${IC.doc}<span>${esc(f.name)}<small>${esc(size(f.size || 0))}</small></span></a>`;
  }
  const filesHtml = (a) => (a?.length ? `<div class="files">${a.map(fileHtml).join('')}</div>` : '');
  let signing = false;
  async function hydrateFiles() {
    if (signing) return;
    const els = [...document.querySelectorAll('[data-path]')].filter((e) => !cached(e.dataset.path));
    const paths = [...new Set(els.map((e) => e.dataset.path))];
    if (!paths.length) { fillFiles(); return; }
    signing = true;
    try {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (error) throw error;
      for (const r of data || []) if (r.signedUrl) urlCache.set(r.path, { url: r.signedUrl, exp: Date.now() + 3500e3 });
    } catch (e) { console.warn('anexos', e); }
    signing = false;
    fillFiles();
  }
  function fillFiles() {
    document.querySelectorAll('[data-path]').forEach((e) => {
      const u = cached(e.dataset.path); if (!u) return;
      if (e.tagName === 'IMG') { if (e.getAttribute('src') !== u) e.src = u; } else if (e.getAttribute('href') !== u) e.href = u;
    });
  }
  const safeName = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\-]+/g, '_').slice(-80) || 'arquivo';
  async function uploadFiles(list, target, after) {
    for (const f of list) {
      if (f.size > 32 * 1048576) { toast(`${f.name}: limite de 32 MB`); continue; }
      S.uploading++; after();
      try {
        const path = `${S.id}/${crypto.randomUUID()}/${safeName(f.name)}`;
        chk(await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false }));
        target.push({ id: path, name: f.name, size: f.size, type: f.type || 'application/octet-stream' });
      } catch (e) { console.warn(e); toast(`Falha ao enviar ${f.name}`); }
      S.uploading--; after();
    }
  }
  async function removeFiles(files) {
    const paths = (files || []).map((f) => f.id).filter(Boolean);
    if (paths.length) await sb.storage.from(BUCKET).remove(paths).catch(() => {});
  }
  const chipsHtml = (arr, kind) => arr.map((f, i) => `<span class="chip">${IC.clip.replace('<svg', '<svg width="14" height="14"')}<span>${esc(f.name)}</span><button data-rm="${kind}:${i}" aria-label="Remover anexo">${IC.x.replace('<svg', '<svg width="14" height="14"')}</button></span>`).join('') + (S.uploading ? `<span class="note">Enviando ${S.uploading} arquivo(s)…</span>` : '');

  /* ---------- não lidas ---------- */
  const seenOf = (k) => S.seen[k] ?? (S.seenBase || Date.now() - WEEK);
  const thr = (k) => S.entry[k] ?? seenOf(k);
  const isNewPost = (p) => !!S.id && p.author !== S.id && p.at > thr(p.ch);
  const lastAct = (p) => { const h = p.hist || []; const l = h[h.length - 1]; return l ? { at: Math.max(l.at, p.at), by: l.by } : { at: p.at, by: p.author }; };
  const isNewPed = (p) => { if (!S.id) return false; const a = lastAct(p); return a.by !== S.id && a.at > thr('pedidos'); };
  const postById = (id) => S.posts.find((p) => p.id === id);
  const newReplies = (p, lim) => repliesOf(p.id).filter((r) => r.author !== S.id && r.at > lim).length;
  const unreadCh = (id) => S.posts.filter((p) => p.ch === id && p.author !== S.id && p.at > seenOf(id)).length
    + S.replies.filter((r) => r.author !== S.id && r.at > seenOf(id) && postById(r.post)?.ch === id).length;
  const unreadPed = () => S.pedidos.filter((p) => { const a = lastAct(p); return a.by !== S.id && a.at > seenOf('pedidos'); }).length;
  const viewKey = () => (S.view === 'pedidos' ? 'pedidos' : S.view.startsWith('c-') ? S.view.slice(2) : null);
  let wq = Promise.resolve(), wt = 0;
  function saveState() {
    if (!S.id || !S.seenLoaded) return;
    clearTimeout(wt);
    wt = setTimeout(() => { wq = wq.then(async () => chk(await sb.from('user_state').upsert({ user_id: S.id, seen: S.seen, nav: S.nav, base: S.seenBase || null }))).catch((e) => console.warn('state', e)); }, 800);
  }
  function markSeen(k) { if (!k || !S.seenLoaded) return; S.seen[k] = Date.now(); saveState(); }
  function enterView() { S.entry = {}; const k = viewKey(); if (k && S.seenLoaded) { S.entry[k] = seenOf(k); markSeen(k); } }
  function markAll() { const now = Date.now(); S.channels.forEach((c) => (S.seen[c.id] = now)); S.seen.pedidos = now; S.entry = {}; saveState(); render(); toast('Tudo marcado como lido'); }
  function applyNav() {
    document.body.classList.toggle('navtop', S.nav === 'top');
    const b = $('#navPos');
    if (b) { b.innerHTML = S.nav === 'top' ? P('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>') : P('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'); b.title = b.ariaLabel = S.nav === 'top' ? 'Colocar menu na lateral' : 'Colocar menu no topo'; }
  }

  /* ---------- menu ---------- */
  function navBtn(route, label, icon, color, count, unread) { return `<button class="nav${S.view === route && !S.q ? ' on' : ''}${unread ? ' unread' : ''}" data-go="${route}"><span class="ic" style="background:${color}">${IC[icon] || IC.chat}</span><span class="lbl">${esc(label)}</span>${unread ? `<span class="badge" aria-label="${unread} não lidas">${unread}</span>` : count ? `<span class="n">${count}</span>` : ''}</button>`; }
  function renderSide() {
    const open = S.pedidos.filter((p) => !['Recebido', 'Recusado'].includes(p.status)).length;
    $('#side').innerHTML = navBtn('inicio', 'Início', 'casa', '#1d1d1f') +
      `<h4>Canais</h4>` + S.channels.map((c) => navBtn('c-' + c.id, c.name, c.icon, c.color, S.posts.filter((p) => p.ch === c.id).length, S.view === 'c-' + c.id && !S.q ? 0 : unreadCh(c.id))).join('') +
      `<h4>Operações</h4>` + navBtn('pedidos', 'Pedidos de compras', 'carrinho', '#ff375f', open, S.view === 'pedidos' && !S.q ? 0 : unreadPed()) + navBtn('politicas', 'Políticas e diretrizes', 'livro', '#5e5ce6', visPols().length, pendPols().length) +
      (isAdmin() ? `<h4>Gestão</h4>` + navBtn('admin', 'Administração', 'escudo', '#8e8e93') : '');
  }
  function renderMe() {
    const m = myMember(); const n = m?.name || S.myName || 'Visitante';
    $('#me').innerHTML = `<span>${esc(n)}${isAdmin() ? ' · Admin' : ''}</span>` + avatar(S.id, n);
    const site = S.site.nome || 'Portal da empresa'; $('#brandName').textContent = site; $('#mark').textContent = initials(site).slice(0, 1);
    document.title = site;
  }

  /* ---------- telas ---------- */
  function render() {
    renderSide(); renderMe();
    const m = $('#main'); const focus = document.activeElement?.id;
    if (S.q) m.innerHTML = viewSearch();
    else if (S.view === 'pedidos') m.innerHTML = viewPedidos();
    else if (S.view === 'politicas') m.innerHTML = viewPoliticas();
    else if (S.view === 'admin' && isAdmin()) m.innerHTML = viewAdmin();
    else if (S.view.startsWith('c-') && chById(S.view.slice(2))) m.innerHTML = viewChannel(chById(S.view.slice(2)));
    else m.innerHTML = viewHome();
    if (S.offline) m.insertAdjacentHTML('afterbegin', '<div class="banner">Não foi possível conectar ao portal ainda. O conteúdo pode estar desatualizado.</div>');
    if (focus && $('#' + focus) && focus !== 'q') { const e = $('#' + focus); e.focus(); if (e.setSelectionRange && e.value) e.setSelectionRange(e.value.length, e.value.length); }
    hydrateFiles();
  }
  function postCard(p, showCh) {
    const ch = chById(p.ch); const who = nameOf(p.author) || p.authorLabel || 'Alguém'; const setor = S.people[p.author]?.setor;
    const mine = S.id && p.author === S.id;
    const reps = repliesOf(p.id); const nr = S.id ? newReplies(p, thr(p.ch)) : 0; const isNew = isNewPost(p);
    const open = !!S.openThreads[p.id];
    return `<article class="card post${isNew || nr ? ' unread' : ''}" id="p-${esc(p.id)}"><header>${avatar(p.author || who, who)}<div><div class="who">${esc(who)}</div><div class="meta">${setor ? esc(setor) + ' · ' : ''}${esc(ago(p.at))}${showCh && ch ? ' · <a href="#c-' + esc(ch.id) + '">' + esc(ch.name) + '</a>' : ''}</div></div>
 <div class="acts">${isNew ? '<span class="tag new">Nova</span>' : ''}${p.pinned ? `<span class="tag pin">${IC.alfinete.replace('<svg', '<svg width="12" height="12"')}Fixado</span>` : ''}
 ${isAdmin() ? `<button class="icon-btn${p.pinned ? ' on' : ''}" data-pin="${esc(p.id)}" aria-label="${p.pinned ? 'Desafixar' : 'Fixar'}" title="${p.pinned ? 'Desafixar' : 'Fixar'}">${IC.alfinete}</button>` : ''}
 ${isAdmin() || mine ? `<button class="icon-btn" data-delpost="${esc(p.id)}" aria-label="Excluir" title="Excluir">${IC.lixo}</button>` : ''}</div></header>
 ${p.title ? `<h3>${esc(p.title)}</h3>` : ''}<div class="body">${esc(p.body)}</div>${filesHtml(p.files)}
 <div class="rbar"><button class="btn ghost sm" data-thread="${esc(p.id)}" aria-expanded="${open}">${IC.chat}${open ? 'Ocultar respostas' : reps.length ? `Responder · ${reps.length} ${reps.length > 1 ? 'respostas' : 'resposta'}` : 'Responder'}</button>${nr ? `<span class="tag new">${nr} ${nr > 1 ? 'novas respostas' : 'nova resposta'}</span>` : ''}</div>
 ${open ? threadHtml(p, reps) : ''}</article>`;
  }
  function threadHtml(p, reps) {
    const lim = thr(p.ch);
    return `<div class="thread">${reps.map((r) => { const w = nameOf(r.author) || 'Alguém'; const nw = r.author !== S.id && r.at > lim; return `<div class="reply${nw ? ' unread' : ''}">${avatar(r.author, w)}<div class="rb"><div class="rh"><b>${esc(w)}</b><span class="meta">${esc(S.people[r.author]?.setor || '')}${S.people[r.author]?.setor ? ' · ' : ''}${esc(ago(r.at))}</span>${isAdmin() || r.author === S.id ? `<button class="icon-btn" data-delreply="${esc(r.id)}" aria-label="Excluir resposta" title="Excluir resposta">${IC.lixo}</button>` : ''}</div><div class="body">${esc(r.body)}</div></div></div>`; }).join('')}
 ${myMember() ? `<div class="rform"><textarea id="r-${esc(p.id)}" data-reply="${esc(p.id)}" rows="2" placeholder="Escreva uma resposta…" aria-label="Resposta">${esc(S.rdrafts[p.id] || '')}</textarea><button class="btn sm" data-sendreply="${esc(p.id)}">Responder</button></div>` : '<p class="note">Complete seu perfil para responder.</p>'}</div>`;
  }
  function viewHome() {
    const m = myMember(); const h = new Date().getHours(); const greet = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const first = (m?.name || S.myName || '').split(' ')[0];
    const week = Date.now() - WEEK;
    const open = S.pedidos.filter((p) => !['Recebido', 'Recusado'].includes(p.status));
    const urg = open.filter((p) => p.prioridade === 'Urgente' || p.prioridade === 'Alta').length;
    const nFiles = S.posts.reduce((a, p) => a + (p.files?.length || 0), 0) + S.pedidos.reduce((a, p) => a + (p.files?.length || 0), 0);
    const pinned = S.posts.filter((p) => p.pinned); const recent = S.posts.filter((p) => !p.pinned).slice(0, 8);
    const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<section class="hero"><div><h1>${greet}${first ? ', ' + esc(first) : ''}.</h1><p>${esc(today.charAt(0).toUpperCase() + today.slice(1))}. Veja o que mudou na empresa.</p></div>
 ${canPedido() ? `<button class="btn" data-newped>${IC.mais}Novo pedido de compra</button>` : ''}</section>
 ${pendPols().length ? `<div class="ackbox" style="margin:0 0 22px;cursor:pointer" data-go="politicas"><span class="ic" style="background:#5e5ce6">${IC.livro}</span><p><b>${pendPols().length} ${pendPols().length > 1 ? 'políticas aguardam' : 'política aguarda'} sua ciência.</b> Leia e confirme para ficar em dia.</p><span class="btn sm">Ver políticas</span></div>` : ''}
 ${isAdmin() && revAlerts().length ? `<div class="banner" style="cursor:pointer" data-go="politicas">${revAlerts().length} ${revAlerts().length > 1 ? 'políticas com revisão vencida ou próxima' : 'política com revisão vencida ou próxima'}.</div>` : ''}
 <div class="kpis">
  <div class="card kpi"><b>${S.posts.filter((p) => p.at > week).length}</b><span>publicações nos últimos 7 dias</span></div>
  <div class="card kpi${urg ? ' hot' : ''}"><b>${open.length}</b><span>pedidos de compra em aberto${urg ? ` · ${urg} com prioridade alta` : ''}</span></div>
  <div class="card kpi"><b>${S.channels.length}</b><span>canais ativos</span></div>
  <div class="card kpi"><b>${nFiles}</b><span>arquivos anexados</span></div>
 </div>
 <div class="two"><div>
  ${pinned.length ? `<div class="sec"><h2>Fixados</h2></div><div class="feed">${pinned.map((p) => postCard(p, true)).join('')}</div>` : ''}
  <div class="sec"><h2>Recentes</h2>${S.channels.some((c) => unreadCh(c.id)) || unreadPed() ? '<button class="btn ghost sm" data-markall>Marcar tudo como lido</button>' : ''}</div>
  <div class="feed">${recent.length ? recent.map((p) => postCard(p, true)).join('') : emptyBox('Nada publicado ainda', 'Escolha um canal ao lado para fazer a primeira publicação.')}</div>
 </div><div>
  <div class="sec"><h2>Pedidos em aberto</h2><a href="#pedidos">Ver todos</a></div>
  <div class="card">${open.length ? open.slice(0, 6).map((p) => `<div class="mini${isNewPed(p) ? ' unread' : ''}" data-openped="${esc(p.id)}"><span class="ic" style="background:${STATUS[p.status] || '#8e8e93'}">${IC.carrinho}</span><div><strong>${esc(pnum(p))} · ${esc(p.itens?.length || 0)} ${p.itens?.length === 1 ? 'item' : 'itens'}</strong><small>${esc(p.status)} · ${esc(p.prioridade || 'Normal')} · ${esc(ago(p.at))}</small></div></div>`).join('') : '<p class="note" style="margin:0">Nenhum pedido em aberto.</p>'}</div>
  <div class="sec"><h2>Canais</h2></div>
  <div class="card">${S.channels.map((c) => { const last = S.posts.find((p) => p.ch === c.id); const u = unreadCh(c.id); return `<div class="mini${u ? ' unread' : ''}" data-go="c-${esc(c.id)}"><span class="ic" style="background:${esc(c.color)}">${IC[c.icon] || IC.chat}</span><div><strong>${esc(c.name)}${u ? ` · ${u} ${u > 1 ? 'novas' : 'nova'}` : ''}</strong><small>${last ? esc((last.title || last.body).slice(0, 60)) + ' · ' + esc(ago(last.at)) : 'Sem publicações'}</small></div></div>`; }).join('') || '<p class="note" style="margin:0">Nenhum canal criado.</p>'}</div>
 </div></div>`;
  }
  const emptyBox = (t, s) => `<div class="card empty"><b>${esc(t)}</b>${esc(s)}</div>`;
  function canPost(c) { if (!S.id || !S.canWrite || !myMember()) return false; return c.postBy === 'admins' ? isAdmin() : true; }
  function viewChannel(c) {
    const d = S.drafts[c.id] || (S.drafts[c.id] = { t: '', b: '', files: [] });
    const posts = S.posts.filter((p) => p.ch === c.id).sort((a, b) => (b.pinned | 0) - (a.pinned | 0) || b.at - a.at);
    return `<section class="hero"><div><div class="ic" style="background:${esc(c.color)}">${IC[c.icon] || IC.chat}</div><h1>${esc(c.name)}</h1><p>${esc(c.desc || '')}</p></div>
 <div class="tags" style="margin:0">${c.setores.length ? `<span class="tag">${esc(c.setores.join(', '))}</span>` : ''}<span class="tag">${c.postBy === 'admins' ? 'Somente administradores publicam' : 'Todos podem publicar'}</span></div></section>
 ${canPost(c) ? `<form class="card compose" id="composer" data-ch="${esc(c.id)}">
  <input id="ct" placeholder="Título" value="${esc(d.t)}" autocomplete="off" aria-label="Título">
  <textarea id="cb" placeholder="Escreva para o canal ${esc(c.name)}…" aria-label="Mensagem">${esc(d.b)}</textarea>
  <div class="bar"><label class="btn ghost sm">${IC.clip}Anexar<input type="file" id="cf" multiple hidden></label>
  <span id="cchips" style="display:contents">${chipsHtml(d.files, 'post')}</span>
  <button class="btn sm" style="margin-left:auto" id="cpub">Publicar</button></div></form>` :
      (!myMember() && S.id ? `<div class="banner">Complete seu perfil para publicar. <a href="#" data-profile>Completar agora</a></div>` : '')}
 <div class="feed">${posts.length ? posts.map((p) => postCard(p)).join('') : emptyBox('Nenhuma publicação', 'Este canal ainda está vazio.')}</div>`;
  }
  function viewSearch() {
    const q = S.q.toLowerCase();
    const ps = S.posts.filter((p) => (p.title + ' ' + p.body + ' ' + (p.files || []).map((f) => f.name).join(' ')).toLowerCase().includes(q));
    const pl = visPols().filter((x) => (x.titulo + ' ' + x.cat + ' ' + x.resumo + ' ' + x.texto).toLowerCase().includes(q));
    const pd = S.pedidos.filter((p) => (pnum(p) + ' ' + (p.obs || '') + ' ' + (p.itens || []).map((i) => i.desc + ' ' + i.cod).join(' ')).toLowerCase().includes(q));
    return `<section class="hero"><div><h1>Resultados</h1><p>${ps.length + pd.length + pl.length} resultado(s) para “${esc(S.q)}”.</p></div></section>
 ${pl.length ? `<div class="sec"><h2>Políticas</h2></div><div class="polgrid">${pl.map(polCard).join('')}</div>` : ''}
 ${pd.length ? `<div class="sec"><h2>Pedidos de compras</h2></div>${pedTable(pd)}` : ''}
 ${ps.length ? `<div class="sec"><h2>Publicações</h2></div><div class="feed">${ps.map((p) => postCard(p, true)).join('')}</div>` : ''}
 ${!ps.length && !pd.length && !pl.length ? emptyBox('Nada encontrado', 'Tente outra palavra.') : ''}`;
  }

  /* ---------- pedidos ---------- */
  const stHtml = (s) => `<span class="st"><i style="background:${STATUS[s] || '#8e8e93'}"></i>${esc(s)}</span>`;
  function pedTable(list) {
    return `<div class="card" style="padding:8px 12px"><table class="stack"><thead><tr><th>Número</th><th>Data</th><th>Solicitante</th><th>Itens</th><th>Prioridade</th><th>Status</th></tr></thead><tbody>
 ${list.map((p) => `<tr class="click${isNewPed(p) ? ' unread' : ''}" data-openped="${esc(p.id)}"><td><b>${esc(pnum(p))}</b></td><td>${esc(dt(p.at))}</td><td>${esc(p.solicitante || nameOf(p.author) || '—')}</td><td>${esc(p.itens?.length || 0)}</td><td><span class="st"><i style="background:${PRIOR[p.prioridade] || '#8e8e93'}"></i>${esc(p.prioridade || 'Normal')}</span></td><td>${stHtml(p.status)}</td></tr>`).join('')}
 </tbody></table></div>`;
  }
  function viewPedidos() {
    const F = { Abertos: (p) => !['Recebido', 'Recusado'].includes(p.status), Todos: () => true }; Object.keys(STATUS).forEach((s) => (F[s] = (p) => p.status === s));
    const list = S.pedidos.filter(F[S.pfilter] || F.Todos);
    return `<section class="hero"><div><div class="ic" style="background:#ff375f">${IC.carrinho}</div><h1>Pedidos de compras</h1><p>O almoxarifado registra os itens em falta e gera a solicitação numerada. Administradores acompanham cotação, aprovação e recebimento.</p></div>
 ${canPedido() ? `<button class="btn" data-newped>${IC.mais}Novo pedido</button>` : ''}</section>
 <div class="seg" role="tablist" style="margin-bottom:16px">${Object.keys(F).map((k) => `<button role="tab" class="${S.pfilter === k ? 'on' : ''}" data-pf="${esc(k)}">${esc(k)} <span class="note">${S.pedidos.filter(F[k]).length}</span></button>`).join('')}</div>
 ${list.length ? pedTable(list) : emptyBox('Nenhum pedido aqui', canPedido() ? 'Clique em “Novo pedido” para registrar itens em falta.' : 'Os pedidos do almoxarifado aparecem aqui.')}
 ${!canPedido() && S.id ? '<p class="note" style="margin-top:14px">Apenas o setor Almoxarifado e administradores criam pedidos.</p>' : ''}`;
  }
  const blankItem = () => ({ cod: '', desc: '', un: 'un', estoque: '', minimo: '', qtd: '', just: '' });
  function pedForm() {
    const d = S.pdraft || (S.pdraft = { setor: mySetores()[0] || 'Almoxarifado', solicitante: myMember()?.name || '', cc: '', prioridade: 'Normal', prazo: '', fornecedor: '', obs: '', itens: [blankItem()], files: [] });
    return `<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="pft"><div class="mhead"><div><h2 id="pft">Novo pedido de compra</h2><p class="sub">Liste os itens em falta. A quantidade é sugerida pelo estoque mínimo quando você deixa em branco.</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 <div class="row">
  <div class="field"><label for="pf-solicitante">Solicitante</label><input id="pf-solicitante" data-pk="solicitante" value="${esc(d.solicitante)}"></div>
  <div class="field"><label for="pf-setor">Setor</label><select id="pf-setor" data-pk="setor">${[...new Set([...S.setores, d.setor])].map((s) => `<option${s === d.setor ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
  <div class="field"><label for="pf-cc">Centro de custo</label><input id="pf-cc" data-pk="cc" value="${esc(d.cc)}" placeholder="Ex.: 3.01 Manutenção"></div>
 </div><div class="row">
  <div class="field"><label for="pf-prioridade">Prioridade</label><select id="pf-prioridade" data-pk="prioridade">${Object.keys(PRIOR).map((s) => `<option${s === d.prioridade ? ' selected' : ''}>${s}</option>`).join('')}</select></div>
  <div class="field"><label for="pf-prazo">Necessário até</label><input id="pf-prazo" type="date" data-pk="prazo" value="${esc(d.prazo)}"></div>
  <div class="field"><label for="pf-fornecedor">Fornecedor sugerido</label><input id="pf-fornecedor" data-pk="fornecedor" value="${esc(d.fornecedor)}" placeholder="Opcional"></div>
 </div>
 <div class="field"><label>Itens</label></div>
 <div class="scroll"><table class="items" style="min-width:860px"><thead><tr><th style="width:90px">Código</th><th>Descrição</th><th style="width:70px">Un.</th><th style="width:90px">Estoque atual</th><th style="width:90px">Estoque mín.</th><th style="width:90px">Qtd.</th><th style="width:180px">Justificativa</th><th style="width:44px"></th></tr></thead>
 <tbody id="pitems">${d.itens.map(itemRow).join('')}</tbody></table></div>
 <button class="btn ghost sm" data-additem style="margin-top:8px">${IC.mais}Adicionar item</button>
 <div class="field" style="margin-top:16px"><label for="pf-obs">Observações</label><textarea id="pf-obs" data-pk="obs" rows="3">${esc(d.obs)}</textarea></div>
 <div class="compose" style="margin:12px 0 0"><div class="bar" style="border:0;padding:0"><label class="btn ghost sm">${IC.clip}Anexar orçamento ou foto<input type="file" id="pff" multiple hidden></label><span id="pchips" style="display:contents">${chipsHtml(d.files, 'ped')}</span></div></div>
 <div class="foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="pgen">${IC.doc}Gerar pedido</button></div></div>`;
  }
  function itemRow(it, i) {
    const low = it.estoque !== '' && it.minimo !== '' && +it.estoque < +it.minimo;
    const sug = low ? String(+it.minimo - +it.estoque) : '';
    return `<tr class="${low ? 'low' : ''}" data-i="${i}">
 <td><input id="pi-cod-${i}" data-ik="cod" value="${esc(it.cod)}" aria-label="Código"></td>
 <td><input id="pi-desc-${i}" data-ik="desc" value="${esc(it.desc)}" placeholder="Ex.: Luva nitrílica M" aria-label="Descrição"></td>
 <td><input id="pi-un-${i}" data-ik="un" value="${esc(it.un)}" aria-label="Unidade"></td>
 <td><input id="pi-estoque-${i}" data-ik="estoque" type="number" min="0" inputmode="decimal" value="${esc(it.estoque)}" aria-label="Estoque atual"></td>
 <td><input id="pi-minimo-${i}" data-ik="minimo" type="number" min="0" inputmode="decimal" value="${esc(it.minimo)}" aria-label="Estoque mínimo"></td>
 <td><input class="q" id="pi-qtd-${i}" data-ik="qtd" type="number" min="0" inputmode="decimal" value="${esc(it.qtd)}" placeholder="${esc(sug)}" aria-label="Quantidade"></td>
 <td><input id="pi-just-${i}" data-ik="just" value="${esc(it.just)}" aria-label="Justificativa"></td>
 <td><button class="icon-btn" data-rmitem="${i}" aria-label="Remover item">${IC.x}</button></td></tr>`;
  }
  const prazoStr = (p) => (p.prazo ? new Date(p.prazo + 'T12:00').toLocaleDateString('pt-BR') : '');
  function pedDoc(p) {
    const site = S.site.nome || 'Empresa';
    return `<div class="paper" id="paper"><div class="ph"><div><div style="font-size:13px;color:#6e6e73">${esc(site)}</div><h3>Solicitação de compra</h3></div>
 <div style="text-align:right"><div style="font-size:22px;font-weight:700;letter-spacing:-.02em">${esc(pnum(p))}</div><div style="color:#6e6e73">Emitido em ${esc(dt(p.at))}</div></div></div>
 <div class="kv"><div><small>Solicitante</small>${esc(p.solicitante || '—')}</div><div><small>Setor</small>${esc(p.setor || '—')}</div><div><small>Centro de custo</small>${esc(p.cc || '—')}</div>
 <div><small>Prioridade</small>${esc(p.prioridade || 'Normal')}</div><div><small>Necessário até</small>${esc(prazoStr(p) || '—')}</div><div><small>Fornecedor sugerido</small>${esc(p.fornecedor || '—')}</div><div><small>Status</small>${esc(p.status)}</div></div>
 <div class="scroll"><table><thead><tr><th>#</th><th>Código</th><th>Descrição</th><th>Un.</th><th>Estoque</th><th>Mín.</th><th>Qtd.</th><th>Justificativa</th></tr></thead><tbody>
 ${(p.itens || []).map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.cod || '—')}</td><td><b>${esc(it.desc)}</b></td><td>${esc(it.un)}</td><td>${esc(it.estoque)}</td><td>${esc(it.minimo)}</td><td><b>${esc(it.qtd)}</b></td><td>${esc(it.just)}</td></tr>`).join('')}
 </tbody></table></div>
 ${p.obs ? `<p style="margin:18px 0 0;white-space:pre-wrap"><b>Observações:</b> ${esc(p.obs)}</p>` : ''}
 <div class="sign"><div>Solicitante (almoxarifado)</div><div>Aprovação</div><div>Compras</div></div></div>`;
  }
  function pedView(p) {
    const hist = (p.hist || []).slice().reverse();
    return `<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="pvt"><div class="mhead"><div><h2 id="pvt">${esc(pnum(p))}</h2><p class="sub">${stHtml(p.status)} · ${esc(p.itens?.length || 0)} itens · criado ${esc(ago(p.at))}</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 <div class="foot" style="justify-content:flex-start;margin:0 0 18px">
  <button class="btn sm" data-pdf="${esc(p.id)}">${IC.baixar}Baixar PDF</button>
  <button class="btn ghost sm" data-copyped="${esc(p.id)}">${IC.copiar}Copiar texto</button>
  ${isAdmin() ? `<label class="field" style="display:flex;align-items:center;gap:8px;margin-left:auto"><span class="note">Status</span><select id="pst" data-setst="${esc(p.id)}" style="width:auto;padding:7px 12px">${Object.keys(STATUS).map((s) => `<option${s === p.status ? ' selected' : ''}>${s}</option>`).join('')}</select></label>` : ''}
 </div>
 ${pedDoc(p)}
 ${p.files?.length ? `<div class="sec" style="margin-top:22px"><h2 style="font-size:19px">Anexos</h2></div>${filesHtml(p.files)}` : ''}
 <div class="sec" style="margin-top:22px"><h2 style="font-size:19px">Histórico</h2></div>
 <ul class="hist">${hist.map((h) => `<li><b>${esc(h.s)}</b> · ${esc(nameOf(h.by) || 'Alguém')} · ${esc(new Date(h.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}</li>`).join('')}</ul>
 ${isAdmin() || (S.id && p.author === S.id && p.status === 'Aberto') ? `<div class="foot"><button class="btn danger sm" data-delped="${esc(p.id)}">${IC.lixo}Excluir pedido</button></div>` : ''}
 </div>`;
  }
  function pedText(p) {
    return [`SOLICITAÇÃO DE COMPRA ${pnum(p)}`, `${S.site.nome || 'Empresa'} · Emitido em ${dt(p.at)}`, `Solicitante: ${p.solicitante || '—'} (${p.setor || '—'})`, `Centro de custo: ${p.cc || '—'} · Prioridade: ${p.prioridade} · Necessário até: ${prazoStr(p) || '—'}`, `Status: ${p.status}`, '',
      ...(p.itens || []).map((it, i) => `${i + 1}. ${it.desc} — ${it.qtd} ${it.un}${it.cod ? ' (cód. ' + it.cod + ')' : ''}${it.just ? ' · ' + it.just : ''}`), p.obs ? '\nObservações: ' + p.obs : ''].join('\n');
  }
  async function pdf(p) {
    const [{ jsPDF: J }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const d = new J({ unit: 'mm', format: 'a4' }); const W = 210;
    d.setFont('helvetica', 'normal'); d.setFontSize(10); d.setTextColor(110); d.text(S.site.nome || 'Empresa', 15, 18);
    d.setTextColor(29); d.setFontSize(18); d.setFont('helvetica', 'bold'); d.text('Solicitação de compra', 15, 27);
    d.text(pnum(p), W - 15, 27, { align: 'right' }); d.setFontSize(10); d.setFont('helvetica', 'normal'); d.setTextColor(110); d.text('Emitido em ' + dt(p.at), W - 15, 18, { align: 'right' });
    d.setDrawColor(29); d.setLineWidth(0.6); d.line(15, 31, W - 15, 31);
    const kv = [['Solicitante', p.solicitante], ['Setor', p.setor], ['Centro de custo', p.cc], ['Prioridade', p.prioridade], ['Necessário até', prazoStr(p)], ['Fornecedor sugerido', p.fornecedor], ['Status', p.status]];
    kv.forEach(([k, v], i) => { const x = 15 + (i % 3) * 62, y = 40 + Math.floor(i / 3) * 12; d.setFontSize(8); d.setTextColor(110); d.text(k, x, y); d.setFontSize(10); d.setTextColor(29); d.text(String(v || '—').slice(0, 34), x, y + 5); });
    autoTable(d, {
      startY: 72, head: [['#', 'Código', 'Descrição', 'Un.', 'Estoque', 'Mín.', 'Qtd.', 'Justificativa']], body: (p.itens || []).map((it, i) => [i + 1, it.cod || '—', it.desc, it.un, it.estoque, it.minimo, it.qtd, it.just]),
      styles: { fontSize: 9, cellPadding: 2.4, textColor: 29 }, headStyles: { fillColor: [245, 245, 247], textColor: 90, fontStyle: 'bold' }, columnStyles: { 2: { cellWidth: 52 }, 6: { fontStyle: 'bold' } }, margin: { left: 15, right: 15 }, theme: 'grid',
    });
    let y = d.lastAutoTable.finalY + 10;
    if (p.obs) { d.setFontSize(10); const lines = d.splitTextToSize('Observações: ' + p.obs, W - 30); d.text(lines, 15, y); y += lines.length * 5 + 4; }
    y = Math.max(y + 24, 250); if (y > 280) { d.addPage(); y = 40; }
    ['Solicitante (almoxarifado)', 'Aprovação', 'Compras'].forEach((t, i) => { const x = 15 + i * 62; d.setLineWidth(0.3); d.line(x, y, x + 54, y); d.setFontSize(8); d.setTextColor(110); d.text(t, x + 27, y + 4, { align: 'center' }); });
    download(pnum(p) + '.pdf', d.output('blob'));
    toast('PDF salvo');
  }
  async function genPedido(btn) {
    const d = S.pdraft; const itens = d.itens.filter((i) => i.desc.trim()).map((i) => ({ ...i, desc: i.desc.trim(), qtd: i.qtd !== '' ? i.qtd : i.estoque !== '' && i.minimo !== '' && +i.estoque < +i.minimo ? String(+i.minimo - +i.estoque) : '' }));
    if (!itens.length) { toast('Adicione ao menos um item com descrição.'); return; }
    if (itens.some((i) => !i.qtd || +i.qtd <= 0)) { toast('Informe a quantidade de todos os itens.'); return; }
    if (S.uploading) { toast('Aguarde o envio dos anexos.'); return; }
    btn.disabled = true; btn.textContent = 'Gerando…';
    try {
      // O número (PC-AAAA-NNNN) é gerado no banco por uma sequência, sem risco de repetir.
      const row = chk(await sb.from('pedidos').insert({ solicitante: d.solicitante.trim(), setor: d.setor, cc: d.cc.trim(), prioridade: d.prioridade, prazo: d.prazo || null, fornecedor: d.fornecedor.trim(), obs: d.obs.trim(), itens, files: d.files }).select('*, pedido_historico(*)').single());
      const p = MAP.pedidos(row);
      S.pdraft = null; snap(); closeModal(); toast(p.code + ' gerado');
      S.pedidos = [p, ...S.pedidos.filter((x) => x.id !== p.id)]; openPed(p.id); reload('pedidos');
    } catch (e) { fail(e); btn.disabled = false; btn.textContent = 'Gerar pedido'; }
  }

  /* ---------- administração ---------- */
  function viewAdmin() {
    const mem = Object.entries(S.members).sort((a, b) => (a[1].name || '').localeCompare(b[1].name || ''));
    return `<section class="hero"><div><div class="ic" style="background:#8e8e93">${IC.escudo}</div><h1>Administração</h1><p>Gerencie as pessoas e seus setores, quem administra o portal, os canais e o nome da empresa.</p></div></section>
 <div class="seg" style="margin-bottom:18px">${[['membros', 'Pessoas e administradores'], ['setores', 'Setores'], ['canais', 'Canais'], ['empresa', 'Empresa']].map(([k, l]) => `<button class="${S.atab === k ? 'on' : ''}" data-at="${k}">${l}</button>`).join('')}</div>
 ${S.atab === 'membros' ? `<div class="card mlist">${mem.length ? mem.map(([id, m]) => { const adm = S.admins.includes(id); const own = id === S.ownerId; return `<div class="m">${avatar(id, m.name)}<div><b>${esc(m.name)}</b><small>entrou ${esc(ago(m.at || Date.now()))}${id === S.id ? ' · você' : ''}${own ? ' · dono do portal' : ''}</small><div class="tags" style="margin-top:6px">${m.setores.length ? m.setores.map((x) => `<span class="tag">${esc(x)}</span>`).join('') : '<span class="tag warn">Sem setor</span>'}</div></div>
  <button class="btn ghost sm" data-editsetores="${esc(id)}">${IC.lapis}Setores</button>
  ${adm || own ? '<span class="tag" style="color:var(--blue)">Administrador</span>' : ''}
  ${own ? '' : `<button class="switch${adm ? ' on' : ''}" data-admin="${esc(id)}" role="switch" aria-checked="${adm}" aria-label="Administrador: ${esc(m.name)}" ${S.owner ? '' : 'disabled'}></button>`}
  ${S.owner && id !== S.id ? `<button class="icon-btn" data-rmmember="${esc(id)}" aria-label="Remover ${esc(m.name)}" title="Remover acesso">${IC.lixo}</button>` : ''}</div>`; }).join('') : '<p class="note">Ninguém entrou ainda.</p>'}
  <p class="note" style="margin:16px 0 0">${S.owner ? 'Você é o dono do portal e sempre tem acesso total. ' : 'Só o dono do portal altera administradores e remove pessoas. '}As pessoas aparecem aqui depois de aceitar o convite e completar o perfil. Defina os setores de cada uma: eles decidem quais canais, pedidos e políticas ela vê.</p>
  <form class="invite" id="inviteform"><input id="invemail" type="email" placeholder="email@empresa.com.br" aria-label="E-mail para convidar" required><button class="btn sm">${IC.mais}Convidar por e-mail</button></form></div>` : ''}
 ${S.atab === 'canais' ? `<div class="foot" style="margin:0 0 14px;justify-content:flex-start"><button class="btn" data-editch="">${IC.mais}Novo canal</button></div>
  <div class="card mlist">${S.channels.map((c) => `<div class="m"><span class="ic" style="background:${esc(c.color)}">${IC[c.icon] || IC.chat}</span><div><b>${esc(c.name)}</b><small>${esc(c.desc || '')} · ${c.postBy === 'admins' ? 'só administradores publicam' : 'todos publicam'} · visível para: ${esc(setoresTxt(c.setores))}</small></div><button class="btn ghost sm" data-editch="${esc(c.id)}">${IC.lapis}Editar</button></div>`).join('')}</div>` : ''}
 ${S.atab === 'setores' ? viewSetores() : ''}
 ${S.atab === 'empresa' ? `<form class="card" id="siteform"><div class="field"><label for="sitename">Nome da empresa (aparece no topo e nos pedidos em PDF)</label><input id="sitename" value="${esc(S.site.nome || '')}" placeholder="Ex.: Metalúrgica Silva Ltda." ${S.owner ? '' : 'disabled'}></div>
  <div class="foot">${S.owner ? '<button class="btn">Salvar</button>' : '<span class="note">Só o dono do portal altera.</span>'}</div></form>` : ''}`;
  }
  function viewSetores() {
    const count = (n) => Object.values(S.members).filter((m) => m.setores.includes(n)).length;
    return `<div class="card mlist">${S.setores.map((n) => `<div class="m"><span class="ic" style="background:${colorOf(n)}">${IC.pessoas}</span><div><b>${esc(n)}</b><small>${count(n)} ${count(n) === 1 ? 'pessoa' : 'pessoas'} · ${S.channels.filter((c) => c.setores.includes(n)).length} canal(is) exclusivo(s)</small></div><button class="icon-btn" data-delsetor="${esc(n)}" aria-label="Excluir setor ${esc(n)}" title="Excluir setor">${IC.lixo}</button></div>`).join('')}
  <form class="invite" id="setorform"><input id="novosetor" maxlength="60" placeholder="Novo setor, ex.: Qualidade" aria-label="Nome do novo setor" required><button class="btn sm">${IC.mais}Adicionar setor</button></form>
  <p class="note" style="margin:14px 0 0">Excluir um setor tira ele das pessoas, dos canais e das políticas. Canais e políticas sem setor ficam visíveis para toda a empresa.</p></div>`;
  }
  function setoresForm(id) {
    const m = S.members[id]; S.editSetoresId = id;
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="sft"><div class="mhead"><div><h2 id="sft">Setores de ${esc(m.name)}</h2><p class="sub">Marque um ou mais. A pessoa vê os canais desses setores, os canais da empresa toda, os pedidos dos seus setores e as políticas que valem para ela.</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 ${setorChecks('pset', m.setores, 'Almoxarifado cria pedidos de compras. Almoxarifado e Compras veem todos os pedidos.')}
 <div class="foot"><button class="btn ghost" data-close>Cancelar</button><button class="btn" id="psetsave">Salvar</button></div></div>`;
  }
  function chForm(c) {
    const d = c ? { ...c } : { id: '', name: '', desc: '', icon: 'chat', color: COLORS[0], postBy: 'all', setores: [] }; S.chEdit = d;
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cft"><div class="mhead"><div><h2 id="cft">${c ? 'Editar canal' : 'Novo canal'}</h2><p class="sub">Canais organizam os comunicados por área.</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 <div class="row"><div class="field"><label for="chn">Nome</label><input id="chn" value="${esc(d.name)}" placeholder="Ex.: Recursos humanos"></div>
 <div class="field"><label for="chp">Quem publica</label><select id="chp"><option value="all"${d.postBy === 'all' ? ' selected' : ''}>Todos os membros</option><option value="admins"${d.postBy === 'admins' ? ' selected' : ''}>Somente administradores</option></select></div></div>
 <div class="field" style="margin-bottom:14px"><label for="chd">Descrição</label><input id="chd" value="${esc(d.desc)}"></div>
 <div class="field" style="margin-bottom:14px"><label>Ícone</label><div class="icons" id="chi">${['megafone', 'caixa', 'grafico', 'moeda', 'carrinho', 'pessoas', 'pasta', 'chat', 'caminhao', 'engrenagem'].map((k) => `<button type="button" class="${d.icon === k ? 'on' : ''}" data-ci="${k}" aria-label="${k}">${IC[k]}</button>`).join('')}</div></div>
 <div class="field" style="margin-bottom:14px"><label>Quem vê este canal</label>${setorChecks('chs', d.setores, 'Nenhum marcado = toda a empresa. Administradores sempre veem.')}</div>
 <div class="field"><label>Cor</label><div class="swatches" id="chc">${COLORS.map((k) => `<button type="button" class="${d.color === k ? 'on' : ''}" style="background:${k}" data-cc="${k}" aria-label="Cor ${k}"></button>`).join('')}</div></div>
 <div class="foot">${c ? `<button class="btn danger" data-delch="${esc(c.id)}" style="margin-right:auto">Excluir canal</button>` : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="chsave">Salvar</button></div></div>`;
  }
  function profileForm() {
    const m = myMember() || { name: S.myName || '', setores: [] }; const first = !myMember();
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="pft2"><h2 id="pft2">${first ? 'Bem-vindo ao portal' : 'Minha conta'}</h2><p class="sub">${first ? 'Diga quem você é para que os colegas reconheçam suas publicações.' : esc(S.user.email || '')}</p>
 <div class="row"><div class="field"><label for="mn">Seu nome</label><input id="mn" value="${esc(m.name)}" autocomplete="name"></div>
 <div class="field"><label>Seus setores</label><div class="tags" style="margin-top:4px">${m.setores.length ? m.setores.map((x) => `<span class="tag">${esc(x)}</span>`).join('') : '<span class="note">Ainda não definidos</span>'}</div></div></div>
 <p class="note" style="margin:0 0 14px">Os setores são definidos por um administrador e decidem quais canais, pedidos e políticas você vê.</p>
 <div class="field"><label for="mpw">${first ? 'Crie uma senha (opcional)' : 'Nova senha (deixe em branco para manter)'}</label><input id="mpw" type="password" autocomplete="new-password" minlength="8" placeholder="Mínimo de 8 caracteres"></div>
 <p class="note" style="margin:8px 0 0">Com senha, você entra direto pelo e-mail e senha. Sem ela, entra sempre por um link enviado ao seu e-mail.</p>
 <div class="foot">${first ? '' : '<button class="btn danger" data-logout style="margin-right:auto">Sair</button><button class="btn ghost" data-close>Cancelar</button>'}<button class="btn" id="msave">${first ? 'Entrar' : 'Salvar'}</button></div></div>`;
  }

  /* ---------- políticas ---------- */
  const todayStr = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dstr = (s) => (s ? new Date(s + 'T12:00').toLocaleDateString('pt-BR') : '—');
  const daysTo = (s) => Math.round((new Date(s + 'T12:00') - new Date(todayStr() + 'T12:00')) / 864e5);
  const visPols = () => S.pols.filter((x) => x.publicada || isAdmin());
  const ackOf = (uid, x) => S.acks[uid]?.[x.id];
  const acked = (uid, x) => (ackOf(uid, x)?.v | 0) >= (x.versao | 0);
  const pendPols = () => (S.id && S.pols.length ? S.pols.filter((x) => x.publicada && x.obrigatoria && !acked(S.id, x)) : []);
  const revAlerts = () => S.pols.filter((x) => x.publicada && x.revisao && daysTo(x.revisao) <= 30);
  function revTag(x) { if (!x.revisao) return ''; const d = daysTo(x.revisao); if (d < 0) return `<span class="tag bad">Revisão vencida há ${-d} dia(s)</span>`; if (d <= 30) return `<span class="tag warn">Revisão em ${d} dia(s)</span>`; return ''; }
  const alvo = (x) => Object.keys(S.members).filter((id) => !x.setores?.length || S.members[id].setores.some((st) => x.setores.includes(st)));
  function adesao(x) { const ids = alvo(x); const ok = ids.filter((id) => acked(id, x)).length; return { ok, tot: ids.length, pct: ids.length ? Math.round((ok * 100) / ids.length) : 0 }; }
  function polCard(x) {
    const [ic, co] = CATS[x.cat] || CATS.Outras; const me = S.id && acked(S.id, x); const pend = x.publicada && x.obrigatoria && S.id && !me;
    const a = adesao(x);
    return `<article class="card pol${pend ? ' pend' : ''}" data-openpol="${esc(x.id)}" tabindex="0"><span class="ic" style="background:${co}">${IC[ic]}</span><div><h3>${esc(x.titulo)}</h3><p>${esc(x.resumo || '')}</p>
 <div class="tags">${!x.publicada ? '<span class="tag warn">Rascunho (só administradores veem)</span>' : pend ? '<span class="tag new">Pendente de ciência</span>' : me ? `<span class="tag ok">${IC.check.replace('<svg', '<svg width="12" height="12"')}Ciente</span>` : ''}
 <span class="tag">Versão ${esc(x.versao || 1)}</span>${isAdmin() && x.setores?.length ? `<span class="tag">${esc(x.setores.join(', '))}</span>` : ''}${x.obrigatoria ? '' : '<span class="tag">Informativa</span>'}${isAdmin() ? revTag(x) + (x.publicada && x.obrigatoria ? `<span class="tag">${a.ok}/${a.tot} cientes</span>` : '') : ''}</div></div></article>`;
  }
  function viewPoliticas() {
    const list = visPols(); const cats = Object.keys(CATS).filter((c) => list.some((x) => (CATS[x.cat] ? x.cat : 'Outras') === c));
    const pend = pendPols().length;
    const obr = S.pols.filter((x) => x.publicada && x.obrigatoria); const tot = obr.reduce((n, x) => n + alvo(x).length, 0); const ok = obr.reduce((s, x) => s + adesao(x).ok, 0);
    return `<section class="hero"><div><div class="ic" style="background:#5e5ce6">${IC.livro}</div><h1>Políticas e diretrizes</h1><p>As regras de segurança e conduta da empresa, sempre na versão vigente. Leia cada política e confirme sua ciência.</p></div>
 ${isAdmin() ? `<button class="btn" data-editpol="">${IC.mais}Nova política</button>` : ''}</section>
 <div class="kpis">
  <div class="card kpi${pend ? ' hot' : ''}"><b>${pend}</b><span>${pend === 1 ? 'política aguarda' : 'políticas aguardam'} sua ciência</span></div>
  <div class="card kpi"><b>${S.pols.filter((x) => x.publicada).length}</b><span>políticas vigentes</span></div>
  ${isAdmin() ? `<div class="card kpi"><b>${tot ? Math.round((ok * 100) / tot) : 0}%</b><span>adesão geral às políticas obrigatórias</span></div>
  <div class="card kpi${revAlerts().length ? ' hot' : ''}"><b>${revAlerts().length}</b><span>com revisão vencida ou em 30 dias</span></div>` : ''}
 </div>
 ${cats.length ? cats.map((c) => `<div class="sec"><h2>${esc(c)}</h2></div><div class="polgrid">${list.filter((x) => (CATS[x.cat] ? x.cat : 'Outras') === c).map(polCard).join('')}</div>`).join('') : emptyBox('Nenhuma política publicada', isAdmin() ? 'Clique em “Nova política” para começar.' : 'As políticas da empresa aparecem aqui.')}`;
  }
  function polView(x) {
    const [ic, co] = CATS[x.cat] || CATS.Outras; const my = S.id ? ackOf(S.id, x) : null; const me = S.id && acked(S.id, x);
    const tab = S.poltab || 'texto';
    let body = '';
    if (tab === 'texto') {
      body = `<div class="ptext">${esc(x.texto || '')}</div>${filesHtml(x.files)}
  ${x.publicada && S.id ? (me ? `<div class="ackbox done"><span class="ic" style="background:#34c759">${IC.check}</span><p>Você deu ciência da versão ${esc(my.v)} em ${esc(new Date(my.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))}.</p></div>` :
        `<div class="ackbox"><p>${my ? `Você deu ciência da versão ${esc(my.v)}. Esta política foi revisada e precisa de nova confirmação.` : 'Declaro que li, compreendi e vou cumprir esta política.'}</p><button class="btn" data-ack="${esc(x.id)}" ${S.ackBusy ? 'disabled' : ''}>${IC.check}Li e estou de acordo</button></div>`) : ''}
  ${!x.publicada ? '<p class="note" style="margin-top:14px">Rascunho: os colaboradores ainda não veem esta política.</p>' : ''}`;
    } else {
      const ids = alvo(x); const a = adesao(x);
      const setores = [...new Set(ids.flatMap((id) => (S.members[id].setores.length ? S.members[id].setores : ['Sem setor'])))].sort();
      const rows = ids.map((id) => ({ id, m: S.members[id], ak: ackOf(id, x), ok: acked(id, x) })).sort((p, q) => p.ok - q.ok || (p.m.name || '').localeCompare(q.m.name || ''));
      body = `<div class="row" style="align-items:end"><div><div class="big">${a.pct}%</div><span class="note">${a.ok} de ${a.tot} pessoas deram ciência da versão ${esc(x.versao || 1)}</span></div>
  <div style="text-align:right"><button class="btn ghost sm" data-csv="${esc(x.id)}">${IC.baixar}Exportar CSV</button></div></div>
  <div class="bars">${setores.map((s) => { const g = ids.filter((id) => (S.members[id].setores.length ? S.members[id].setores : ['Sem setor']).includes(s)); const k = g.filter((id) => acked(id, x)).length; const pc = Math.round((k * 100) / g.length); return `<div class="b"><span>${esc(s)}</span><span class="t"><i style="width:${pc}%"></i></span><span class="note">${k}/${g.length}</span></div>`; }).join('')}</div>
  <div class="scroll" style="margin-top:16px"><table class="stack"><thead><tr><th>Pessoa</th><th>Setor</th><th>Situação</th><th>Data</th></tr></thead><tbody>
  ${rows.map((r) => `<tr><td><b>${esc(r.m.name)}</b></td><td>${esc(r.m.setor || '')}</td><td>${r.ok ? '<span class="tag ok">Ciente</span>' : r.ak ? `<span class="tag warn">Ciente da v${esc(r.ak.v)}</span>` : '<span class="tag bad">Pendente</span>'}</td><td>${r.ak ? esc(new Date(r.ak.at).toLocaleDateString('pt-BR')) : '—'}</td></tr>`).join('')}</tbody></table></div>`;
    }
    return `<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="pot"><div class="mhead"><span class="ic" style="background:${co};width:44px;height:44px;border-radius:12px">${IC[ic]}</span><div><h2 id="pot">${esc(x.titulo)}</h2><p class="sub">${esc(x.cat)} · versão ${esc(x.versao || 1)} · vigente desde ${esc(dstr(x.vigencia))} · próxima revisão ${esc(dstr(x.revisao))} · responsável: ${esc(x.responsavel || '—')} · vale para: ${esc(setoresTxt(x.setores))}</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 ${isAdmin() ? `<div class="foot" style="justify-content:space-between;margin:0 0 16px"><div class="seg"><button class="${tab === 'texto' ? 'on' : ''}" data-poltab="texto">Política</button><button class="${tab === 'adesao' ? 'on' : ''}" data-poltab="adesao">Painel de adesão</button></div><div style="display:flex;gap:6px;flex-wrap:wrap">${revTag(x)}<button class="btn ghost sm" data-editpol="${esc(x.id)}">${IC.lapis}Editar</button></div></div>` : ''}
 ${body}</div>`;
  }
  function polForm(x) {
    const d = (S.poledit = x ? { ...x, files: [...(x.files || [])] } : { id: '', titulo: '', cat: 'Segurança da informação', resumo: '', texto: '', responsavel: '', vigencia: todayStr(), revisao: '', versao: 1, obrigatoria: true, publicada: false, files: [], setores: [] });
    return `<div class="modal wide" role="dialog" aria-modal="true" aria-labelledby="pet"><div class="mhead"><div><h2 id="pet">${x ? 'Editar política' : 'Nova política'}</h2><p class="sub">${x ? `Versão atual: ${esc(x.versao || 1)}.` : 'Comece como rascunho e publique quando estiver revisada.'}</p></div><button class="icon-btn" data-close aria-label="Fechar">${IC.x}</button></div>
 <div class="row"><div class="field"><label for="po-titulo">Título</label><input id="po-titulo" value="${esc(d.titulo)}"></div>
 <div class="field"><label for="po-cat">Categoria</label><select id="po-cat">${Object.keys(CATS).map((c) => `<option${c === d.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
 <div class="field" style="margin-bottom:14px"><label for="po-resumo">Resumo (uma frase)</label><input id="po-resumo" value="${esc(d.resumo)}"></div>
 <div class="row"><div class="field"><label for="po-resp">Responsável</label><input id="po-resp" value="${esc(d.responsavel)}" placeholder="Ex.: TI, RH, SESMT"></div>
 <div class="field"><label for="po-vig">Vigente desde</label><input id="po-vig" type="date" value="${esc(d.vigencia)}"></div>
 <div class="field"><label for="po-rev">Próxima revisão</label><input id="po-rev" type="date" value="${esc(d.revisao)}"></div></div>
 <div class="field" style="margin-bottom:14px"><label>Vale para</label>${setorChecks('pos', d.setores || [], 'Nenhum marcado = toda a empresa. Só quem é desses setores vê a política e precisa dar ciência.')}</div>
 <div class="field"><label for="po-texto">Texto da política</label><textarea id="po-texto" rows="12">${esc(d.texto)}</textarea></div>
 <div class="compose" style="margin:12px 0 0"><div class="bar" style="border:0;padding:0"><label class="btn ghost sm">${IC.clip}Anexar PDF oficial<input type="file" id="pof" multiple hidden></label><span id="pochips" style="display:contents">${chipsHtml(d.files, 'pol')}</span></div></div>
 <label class="chk"><input type="checkbox" id="po-obr"${d.obrigatoria ? ' checked' : ''}><span><b>Exige ciência</b><br><span class="note">Cada pessoa precisa clicar em “Li e estou de acordo”.</span></span></label>
 <label class="chk"><input type="checkbox" id="po-pub"${d.publicada ? ' checked' : ''}><span><b>Publicada</b><br><span class="note">Desmarcada, fica como rascunho visível só para administradores.</span></span></label>
 ${x ? `<label class="chk"><input type="checkbox" id="po-nova"><span><b>Publicar como nova versão (${(x.versao | 0) + 1})</b><br><span class="note">Use em mudanças de conteúdo: todos voltam a ficar pendentes. Para corrigir um erro de digitação, deixe desmarcado.</span></span></label>` : ''}
 <div class="foot">${x ? `<button class="btn danger" data-delpol="${esc(x.id)}" style="margin-right:auto">Excluir</button>` : ''}<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="posave">Salvar</button></div></div>`;
  }
  async function savePol(btn) {
    const d = S.poledit; const v = (i) => $('#' + i).value.trim();
    const doc = { titulo: v('po-titulo'), cat: $('#po-cat').value, resumo: v('po-resumo'), texto: $('#po-texto').value, responsavel: v('po-resp'), vigencia: $('#po-vig').value || null, revisao: $('#po-rev').value || null, obrigatoria: $('#po-obr').checked, publicada: $('#po-pub').checked, files: d.files, setores: readChecks('pos') };
    if (!doc.titulo || !doc.texto.trim()) { toast('Preencha título e texto.'); return; }
    if (S.uploading) { toast('Aguarde o envio dos anexos.'); return; }
    const nova = $('#po-nova')?.checked; doc.versao = d.id ? ((d.versao | 0) || 1) + (nova ? 1 : 0) : 1;
    if (nova) doc.vigencia = !doc.vigencia || todayStr() > doc.vigencia ? todayStr() : doc.vigencia;
    btn.disabled = true;
    try {
      if (d.id) chk(await sb.from('politicas').update(doc).eq('id', d.id));
      else chk(await sb.from('politicas').insert({ ...doc, id: slug(doc.titulo) + '-' + Date.now().toString(36).slice(-4) }));
      closeModal(); toast(nova ? `Versão ${doc.versao} publicada` : 'Política salva'); reload('politicas');
    } catch (e) { fail(e); btn.disabled = false; }
  }
  async function ack(id, btn) {
    const x = S.pols.find((p) => p.id === id); if (!x || !S.id) return;
    S.ackBusy = true; btn.disabled = true;
    try {
      // A versão e a data são gravadas pelo banco (gatilho), e só a própria pessoa pode registrar a ciência.
      chk(await sb.from('ciencias').upsert({ user_id: S.id, politica_id: id, versao: x.versao | 0 || 1 }, { onConflict: 'user_id,politica_id' }));
      toast('Ciência registrada'); await reload('ciencias');
    } catch (e) { fail(e); }
    S.ackBusy = false; btn.disabled = false;
  }
  function csvOf(x) {
    const q = (s) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    const rows = [['Política', 'Versão', 'Pessoa', 'Setor', 'Situação', 'Versão confirmada', 'Data da ciência']];
    alvo(x).forEach((id) => { const m = S.members[id], a = ackOf(id, x); rows.push([x.titulo, x.versao || 1, m.name, m.setor || '', acked(id, x) ? 'Ciente' : a ? 'Versão anterior' : 'Pendente', a?.v || '', a ? new Date(a.at).toLocaleString('pt-BR') : '']); });
    return '\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n');
  }
  function openPol(id) { const x = S.pols.find((p) => p.id === id); if (!x) return; S.openPolId = id; S.poltab = 'texto'; openModal(polView(x), 'pol'); }

  /* ---------- janelas ---------- */
  let modalKind = null;
  function openModal(html, kind) { modalKind = kind; $('#layer').innerHTML = `<div class="overlay" id="ov">${html}</div>`; document.body.style.overflow = 'hidden'; const f = $('#ov input,#ov select,#ov button'); f?.focus(); hydrateFiles(); }
  function closeModal() { $('#layer').innerHTML = ''; modalKind = null; S.openPed = null; S.openPolId = null; document.body.style.overflow = ''; }
  function openPed(id) { const p = S.pedidos.find((x) => x.id === id); if (!p) return; S.openPed = id; openModal(pedView(p), 'ped'); }
  function refreshPedItems() { const tb = $('#pitems'); if (tb) tb.innerHTML = S.pdraft.itens.map(itemRow).join(''); }
  function confirmTwice(t, label) { if (t.dataset.sure === '1') return true; t.dataset.sure = '1'; if (label) t.textContent = label; else { t.classList.add('on'); t.style.color = 'var(--red)'; toast('Clique de novo para confirmar'); } return false; }

  /* ---------- eventos ---------- */
  on('click', async (e) => {
    if (e.target.id === 'scrim') { document.body.classList.remove('drawer'); return; }
    const t = e.target.closest('button,a,[data-go],[data-openped],[data-openpol],.overlay'); if (!t) return;
    const D = t.dataset;
    if (t.tagName === 'A' && D.path && t.getAttribute('href') === '#') { e.preventDefault(); toast('Preparando o arquivo…'); await hydrateFiles(); const u = cached(D.path); if (u) window.open(u, '_blank', 'noopener'); return; }
    if (t.id === 'ov' && e.target === t) { if (modalKind !== 'profile') closeModal(); return; }
    if (D.go !== undefined) { document.body.classList.remove('drawer'); if (location.hash.slice(1) === D.go) { route(); return; } location.hash = D.go; return; }
    if (D.markall !== undefined) { markAll(); return; }
    if (D.thread) { S.openThreads[D.thread] = !S.openThreads[D.thread]; const p = postById(D.thread); if (p && S.openThreads[D.thread]) markSeen(p.ch); render(); if (S.openThreads[D.thread]) $('#r-' + D.thread)?.focus(); return; }
    if (D.sendreply) return sendReply(D.sendreply, t);
    if (D.delreply) { if (!confirmTwice(t)) return; try { chk(await sb.from('post_replies').delete().eq('id', D.delreply)); toast('Resposta excluída'); reload('replies'); } catch (err) { fail(err); } return; }
    if (t.id === 'menuBtn') { document.body.classList.toggle('drawer'); return; }
    if (t.id === 'me') { openModal(profileForm(), myMember() ? 'account' : 'profile'); return; }
    if (D.logout !== undefined) { await sb.auth.signOut(); return; }
    if (t.id === 'navPos') { S.nav = S.nav === 'top' ? 'side' : 'top'; try { localStorage.setItem('portal-nav', S.nav); } catch {} document.body.classList.remove('drawer'); applyNav(); saveState(); toast(S.nav === 'top' ? 'Menu no topo' : 'Menu na lateral'); return; }
    if (D.close !== undefined) { closeModal(); return; }
    if (D.openped) { openPed(D.openped); return; }
    if (D.newped !== undefined) { openModal(pedForm(), 'pform'); return; }
    if (D.profile !== undefined) { e.preventDefault(); openModal(profileForm(), 'profile'); return; }
    if (D.pf) { S.pfilter = D.pf; render(); return; }
    if (D.openpol) { openPol(D.openpol); return; }
    if (D.poltab) { S.poltab = D.poltab; const x = S.pols.find((p) => p.id === S.openPolId); if (x) $('#ov').innerHTML = polView(x); hydrateFiles(); return; }
    if (D.editpol !== undefined) { if (!isAdmin()) return; openModal(polForm(S.pols.find((p) => p.id === D.editpol)), 'poledit'); return; }
    if (D.ack) return ack(D.ack, t);
    if (D.csv) { const x = S.pols.find((p) => p.id === D.csv); download('adesao-' + slug(x.titulo) + '.csv', csvOf(x), 'text/csv;charset=utf-8'); toast('CSV salvo'); return; }
    if (D.delpol) { if (!confirmTwice(t, 'Confirmar exclusão')) return; try { const x = S.pols.find((p) => p.id === D.delpol); chk(await sb.from('politicas').delete().eq('id', D.delpol)); removeFiles(x?.files); closeModal(); toast('Política excluída'); reload('politicas'); } catch (err) { fail(err); } return; }
    if (D.at) { S.atab = D.at; render(); return; }
    if (D.additem !== undefined) { S.pdraft.itens.push(blankItem()); refreshPedItems(); $('#pi-desc-' + (S.pdraft.itens.length - 1))?.focus(); return; }
    if (D.rmitem) { S.pdraft.itens.splice(+D.rmitem, 1); if (!S.pdraft.itens.length) S.pdraft.itens.push(blankItem()); refreshPedItems(); return; }
    if (D.rm) {
      e.preventDefault(); const [k, i] = D.rm.split(':'); let arr;
      if (k === 'pol') { arr = S.poledit.files; } else if (k === 'post') { arr = S.drafts[$('#composer').dataset.ch].files; } else { arr = S.pdraft.files; }
      const [f] = arr.splice(+i, 1); removeFiles([f]);
      const box = { pol: '#pochips', post: '#cchips', ped: '#pchips' }[k]; $(box).innerHTML = chipsHtml(arr, k); snap(); return;
    }
    if (t.id === 'cpub') { e.preventDefault(); return publish(t); }
    if (t.id === 'pgen') return genPedido(t);
    if (t.id === 'msave') return saveProfile(t);
    if (t.id === 'chsave') return saveChannel(t);
    if (t.id === 'posave') return savePol(t);
    if (D.ci) { S.chEdit.icon = D.ci; document.querySelectorAll('#chi button').forEach((b) => b.classList.toggle('on', b === t)); return; }
    if (D.cc) { S.chEdit.color = D.cc; document.querySelectorAll('#chc button').forEach((b) => b.classList.toggle('on', b === t)); return; }
    if (D.editsetores) { openModal(setoresForm(D.editsetores), 'setores'); return; }
    if (t.id === 'psetsave') { t.disabled = true; try { chk(await sb.from('profiles').update({ setores: readChecks('pset') }).eq('id', S.editSetoresId)); closeModal(); toast('Setores salvos'); reload('members'); } catch (err) { fail(err); t.disabled = false; } return; }
    if (D.delsetor) { if (!confirmTwice(t)) return; try { chk(await sb.from('setores').delete().eq('nome', D.delsetor)); toast('Setor excluído'); ['setores', 'members', 'channels', 'politicas'].forEach(reload); } catch (err) { fail(err); } return; }
    if (D.editch !== undefined) { openModal(chForm(chById(D.editch)), 'ch'); return; }
    if (D.delch) { if (!confirmTwice(t, 'Confirmar exclusão')) return; try { chk(await sb.from('channels').delete().eq('id', D.delch)); closeModal(); toast('Canal excluído'); reload('channels'); reload('posts'); } catch (err) { fail(err); } return; }
    if (D.pin) { const p = S.posts.find((x) => x.id === D.pin); try { chk(await sb.from('posts').update({ pinned: !p.pinned }).eq('id', p.id)); reload('posts'); } catch (err) { fail(err); } return; }
    if (D.delpost) { if (!confirmTwice(t)) return; try { const p = S.posts.find((x) => x.id === D.delpost); chk(await sb.from('posts').delete().eq('id', D.delpost)); removeFiles(p?.files); toast('Publicação excluída'); reload('posts'); } catch (err) { fail(err); } return; }
    if (D.delped) { if (!confirmTwice(t, 'Confirmar exclusão')) return; try { const p = S.pedidos.find((x) => x.id === D.delped); chk(await sb.from('pedidos').delete().eq('id', D.delped)); removeFiles(p?.files); closeModal(); toast('Pedido excluído'); reload('pedidos'); } catch (err) { fail(err); } return; }
    if (D.pdf) { const p = S.pedidos.find((x) => x.id === D.pdf); if (p) pdf(p).catch((err) => { console.warn(err); toast('Não foi possível gerar o PDF.'); }); return; }
    if (D.copyped) { const p = S.pedidos.find((x) => x.id === D.copyped); try { await navigator.clipboard.writeText(pedText(p)); toast('Texto copiado'); } catch { toast('Não foi possível copiar'); } return; }
    if (D.admin) {
      if (!S.owner) return; const id = D.admin;
      try { if (S.admins.includes(id)) chk(await sb.from('admins').delete().eq('user_id', id)); else chk(await sb.from('admins').insert({ user_id: id })); reload('config'); } catch (err) { fail(err); }
      return;
    }
    if (D.rmmember) {
      if (!confirmTwice(t)) return;
      try { await authedFetch('/api/membros', { id: D.rmmember }, 'DELETE'); toast('Acesso removido'); reload('members'); reload('config'); }
      catch (err) { toast(err.status === 501 ? 'Configure SUPABASE_SERVICE_ROLE_KEY na Vercel para remover pessoas.' : err.message); }
      return;
    }
  });
  on('submit', async (e) => {
    e.preventDefault();
    if (e.target.id === 'siteform' && S.owner) { try { chk(await sb.from('settings').update({ company_name: $('#sitename').value.trim() }).eq('id', 1)); toast('Salvo'); reload('config'); } catch (err) { fail(err); } }
    if (e.target.id === 'setorform') {
      const nome = $('#novosetor').value.trim().replace(/\s+/g, ' '); if (!nome) return;
      if (S.setores.some((x) => x.toLowerCase() === nome.toLowerCase())) { toast('Esse setor já existe.'); return; }
      try { chk(await sb.from('setores').insert({ nome, ordem: S.setores.length + 1 })); toast('Setor adicionado'); $('#novosetor').value = ''; reload('setores'); } catch (err) { fail(err); }
    }
    if (e.target.id === 'inviteform') {
      const email = $('#invemail').value.trim(); const b = e.target.querySelector('button'); b.disabled = true;
      try { await authedFetch('/api/convites', { email }); toast('Convite enviado para ' + email); $('#invemail').value = ''; }
      catch (err) { toast(err.status === 501 ? 'Configure SUPABASE_SERVICE_ROLE_KEY na Vercel para enviar convites.' : err.message); }
      b.disabled = false;
    }
  });
  on('input', (e) => {
    const t = e.target;
    if (t.id === 'q') { S.q = t.value.trim(); render(); return; }
    if (t.dataset.reply) { S.rdrafts[t.dataset.reply] = t.value; return; }
    if (t.id === 'ct' || t.id === 'cb') { const d = S.drafts[$('#composer').dataset.ch]; d[t.id === 'ct' ? 't' : 'b'] = t.value; snap(); return; }
    if (t.dataset.pk) { S.pdraft[t.dataset.pk] = t.value; snap(); return; }
    if (t.dataset.ik) {
      const i = +t.closest('tr').dataset.i; const it = S.pdraft.itens[i]; it[t.dataset.ik] = t.value;
      if (t.dataset.ik === 'estoque' || t.dataset.ik === 'minimo') { const tr = t.closest('tr'); const low = it.estoque !== '' && it.minimo !== '' && +it.estoque < +it.minimo; tr.classList.toggle('low', low); $('#pi-qtd-' + i).placeholder = low ? String(+it.minimo - +it.estoque) : ''; }
      snap();
    }
  });
  on('change', async (e) => {
    const t = e.target;
    if (t.closest?.('.chip-chk')) t.closest('.chip-chk').classList.toggle('on', t.checked);
    if (t.id === 'cf') { const ch = $('#composer').dataset.ch; const d = S.drafts[ch]; const fl = [...t.files]; t.value = ''; await uploadFiles(fl, d.files, () => { const c = $('#cchips'); if (c) c.innerHTML = chipsHtml(d.files, 'post'); }); snap(); }
    if (t.id === 'pof') { const fl = [...t.files]; t.value = ''; await uploadFiles(fl, S.poledit.files, () => { const c = $('#pochips'); if (c) c.innerHTML = chipsHtml(S.poledit.files, 'pol'); }); }
    if (t.id === 'pff') { const fl = [...t.files]; t.value = ''; await uploadFiles(fl, S.pdraft.files, () => { const c = $('#pchips'); if (c) c.innerHTML = chipsHtml(S.pdraft.files, 'ped'); }); snap(); }
    if (t.dataset.setst) {
      const p = S.pedidos.find((x) => x.id === t.dataset.setst); const s = t.value; if (p.status === s) return;
      // O histórico é registrado pelo banco a cada mudança de status.
      try { chk(await sb.from('pedidos').update({ status: s }).eq('id', p.id)); toast('Status: ' + s); reload('pedidos'); } catch (err) { fail(err); t.value = p.status; }
    }
  });
  on('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.dataset?.reply) { e.preventDefault(); sendReply(e.target.dataset.reply, root.querySelector(`[data-sendreply="${e.target.dataset.reply}"]`)); return; } if (e.key === 'Enter' && e.target.dataset?.openpol) { openPol(e.target.dataset.openpol); return; } if (e.key === 'Escape' && modalKind && modalKind !== 'profile') closeModal(); });

  async function sendReply(postId, btn) {
    const body = (S.rdrafts[postId] || '').trim();
    if (!body) { toast('Escreva a resposta.'); return; }
    if (btn) btn.disabled = true;
    try {
      chk(await sb.from('post_replies').insert({ post_id: postId, body }));
      S.rdrafts[postId] = ''; const p = postById(postId); if (p) markSeen(p.ch);
      await reload('replies'); document.activeElement?.blur(); render(); toast('Resposta enviada');
    } catch (err) { fail(err); if (btn) btn.disabled = false; }
  }
  async function publish(btn) {
    const f = $('#composer'); const ch = f.dataset.ch; const d = S.drafts[ch];
    if (!d.t.trim() && !d.b.trim() && !d.files.length) { toast('Escreva algo ou anexe um arquivo.'); return; }
    if (S.uploading) { toast('Aguarde o envio dos anexos.'); return; }
    btn.disabled = true;
    try { chk(await sb.from('posts').insert({ channel_id: ch, title: d.t.trim(), body: d.b.trim(), files: d.files })); S.drafts[ch] = { t: '', b: '', files: [] }; snap(); await reload('posts'); render(); toast('Publicado'); }
    catch (err) { fail(err); btn.disabled = false; }
  }
  async function saveProfile(btn) {
    const name = $('#mn').value.trim(), pw = $('#mpw').value;
    if (!name) { toast('Preencha seu nome.'); return; }
    if (pw && pw.length < 8) { toast('A senha precisa ter ao menos 8 caracteres.'); return; }
    btn.disabled = true;
    try {
      if (myMember()) chk(await sb.from('profiles').update({ name }).eq('id', S.id));
      else chk(await sb.from('profiles').insert({ id: S.id, name }));
      if (pw) { const { error } = await sb.auth.updateUser({ password: pw, data: { name } }); if (error) throw error; }
      const wasNew = !myMember(); closeModal(); toast(pw ? 'Perfil e senha salvos' : 'Perfil salvo');
      // Quem acabou de entrar passa a ver canais, pedidos e políticas: recarrega tudo.
      await Promise.all((wasNew ? Object.keys(LOADERS) : ['members', 'config']).map(reload));
    } catch (err) { if (err?.name === 'AuthApiError' || err?.status) toast('Senha não aceita: ' + err.message); else fail(err); btn.disabled = false; }
  }
  async function saveChannel(btn) {
    const d = S.chEdit; d.name = $('#chn').value.trim(); d.desc = $('#chd').value.trim(); d.postBy = $('#chp').value;
    if (!d.name) { toast('Dê um nome ao canal.'); return; }
    let id = d.id; if (!id) { id = slug(d.name); let k = 2; while (chById(id)) id = slug(d.name) + '-' + k++; }
    btn.disabled = true;
    try {
      chk(await sb.from('channels').upsert({ id, setores: readChecks('chs'), name: d.name, descr: d.desc, icon: d.icon, color: d.color, post_by: d.postBy, sort_order: chById(id)?.order ?? S.channels.reduce((a, c) => Math.max(a, c.order | 0), 0) + 1 }));
      closeModal(); toast('Canal salvo'); reload('channels');
    } catch (err) { fail(err); btn.disabled = false; }
  }

  /* ---------- rotas ---------- */
  function route() { const h = location.hash.slice(1); S.view = h || 'inicio'; S.q = ''; $('#q').value = ''; document.body.classList.remove('drawer'); enterView(); render(); window.scrollTo(0, 0); }
  addEventListener('hashchange', route, { signal: ac.signal });

  /* ---------- rascunhos (sobrevivem a um recarregamento da aba) ---------- */
  function snap() { try { sessionStorage.setItem('portal-drafts', JSON.stringify({ drafts: S.drafts, pdraft: S.pdraft })); } catch {} }

  /* ---------- dados ---------- */
  const LOADERS = {
    channels: async () => { S.channels = chk(await sb.from('channels').select('*').order('sort_order')).map(MAP.channels); },
    posts: async () => { S.posts = chk(await sb.from('posts').select('*').order('created_at', { ascending: false }).limit(600)).map(MAP.posts); },
    politicas: async () => { S.pols = chk(await sb.from('politicas').select('*')).map(MAP.politicas).sort((a, b) => a.titulo.localeCompare(b.titulo)); },
    ciencias: async () => { const m = {}; for (const r of chk(await sb.from('ciencias').select('*'))) (m[r.user_id] ||= {})[r.politica_id] = { v: r.versao, at: ms(r.at) }; S.acks = m; },
    pedidos: async () => { S.pedidos = chk(await sb.from('pedidos').select('*, pedido_historico(*)').order('created_at', { ascending: false }).limit(600)).map(MAP.pedidos); },
    replies: async () => { S.replies = chk(await sb.from('post_replies').select('*').order('created_at').limit(3000)).map((r) => ({ id: r.id, post: r.post_id, body: r.body, author: r.author, at: ms(r.created_at) })); },
    setores: async () => { const rows = chk(await sb.from('setores').select('*').order('ordem').order('nome')); if (rows.length) S.setores = rows.map((r) => r.nome); },
    members: async () => {
      const rows = chk(await sb.from('profiles').select('*')); const all = {}, act = {};
      for (const r of rows) { const st = arr(r.setores); const m = { name: r.name, setores: st, setor: st.join(', '), at: ms(r.created_at) }; all[r.id] = m; if (r.ativo) act[r.id] = m; }
      S.people = all; S.members = act;
    },
    config: async () => {
      const [st, ad] = await Promise.all([sb.from('settings').select('*').eq('id', 1).maybeSingle(), sb.from('admins').select('user_id')]);
      const s = chk(st) || {}; S.site = { nome: s.company_name || '' }; S.ownerId = s.owner_id; S.owner = !!S.id && s.owner_id === S.id;
      S.admins = chk(ad).map((r) => r.user_id);
    },
  };
  const TABLE_KEY = { channels: 'channels', posts: 'posts', politicas: 'politicas', ciencias: 'ciencias', pedidos: 'pedidos', pedido_historico: 'pedidos', profiles: 'members', admins: 'config', settings: 'config', post_replies: 'replies', setores: 'setores' };
  const timers = {};
  async function reload(key) {
    try { await LOADERS[key](); S.ready[key] = true; } catch (e) { console.warn(key, e); S.ready[key] = true; if (!navigator.onLine) S.offline = true; }
    scheduleRender();
  }
  const reloadSoon = (key) => { clearTimeout(timers[key]); timers[key] = setTimeout(() => reload(key), 250); };

  let rq = 0;
  function scheduleRender() {
    if (rq) return;
    rq = requestAnimationFrame(() => {
      rq = 0;
      if (ac.signal.aborted) return;
      if (['pform', 'ch', 'profile', 'account', 'poledit', 'setores'].includes(modalKind)) { renderSide(); renderMe(); const m = $('#main'); if (!m.contains(document.activeElement)) render(); }
      else { const a = document.activeElement; if (a && (a.id === 'ct' || a.id === 'cb' || a.dataset?.reply || a.id === 'invemail' || a.id === 'novosetor')) { renderSide(); renderMe(); } else render(); }
      if (modalKind === 'ped' && S.openPed) { const p = S.pedidos.find((x) => x.id === S.openPed); if (p && document.activeElement?.id !== 'pst') { const sc = $('#ov').scrollTop; $('#ov').innerHTML = pedView(p); $('#ov').scrollTop = sc; hydrateFiles(); } else if (!p && S.ready.pedidos) closeModal(); }
      if (modalKind === 'pol' && S.openPolId) { const x = S.pols.find((p) => p.id === S.openPolId); if (x) { const sc = $('#ov').scrollTop; $('#ov').innerHTML = polView(x); $('#ov').scrollTop = sc; hydrateFiles(); } }
      const k = viewKey(); if (k && S.seenLoaded && !S.q) { const n = k === 'pedidos' ? unreadPed() : unreadCh(k); if (n) markSeen(k); }
      checkProfile();
    });
  }
  function checkProfile() { if (S.id && S.ready.members && !myMember() && !modalKind && !S.askedProfile) { S.askedProfile = true; openModal(profileForm(), 'profile'); } }

  // Rótulos de coluna para as tabelas empilhadas no celular.
  const mo = new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } });
  mo.observe(document.body, { childList: true, subtree: true });

  async function loadState() {
    try {
      const d = chk(await sb.from('user_state').select('*').eq('user_id', S.id).maybeSingle());
      S.seen = { ...(d?.seen || {}) }; S.seenBase = d?.base || Date.now() - WEEK;
      if (d?.nav && d.nav !== S.nav) { S.nav = d.nav; try { localStorage.setItem('portal-nav', S.nav); } catch {} applyNav(); }
      S.seenLoaded = true; if (!d) saveState(); enterView(); scheduleRender();
    } catch (e) { console.warn('state', e); }
  }

  // Início
  applyNav(); route();
  const offlineTimer = setTimeout(() => { if (Object.keys(S.ready).length < Object.keys(LOADERS).length) { S.offline = true; render(); } }, 10000);
  Promise.all(Object.keys(LOADERS).map(reload)).then(() => { clearTimeout(offlineTimer); if (S.offline) { S.offline = false; scheduleRender(); } });
  loadState();

  // Tempo real: cada mudança no banco recarrega a lista afetada (já filtrada pelas regras RLS).
  let rt = sb.channel('portal');
  for (const table of Object.keys(TABLE_KEY)) rt = rt.on('postgres_changes', { event: '*', schema: 'public', table }, (ev) => {
    const k = TABLE_KEY[table]; reloadSoon(k);
    // Mudou a visibilidade (setores de um canal ou os meus setores): recarrega o que depende dela.
    if (k === 'channels') ['posts', 'replies'].forEach(reloadSoon);
    if (k === 'politicas') reloadSoon('ciencias');
    if (k === 'members' && (ev.new?.id === S.id || ev.old?.id === S.id)) Object.keys(LOADERS).forEach(reloadSoon);
  });
  rt.subscribe();
  const onVisible = () => { if (document.visibilityState === 'visible') Object.keys(LOADERS).forEach(reloadSoon); };
  document.addEventListener('visibilitychange', onVisible, { signal: ac.signal });

  return () => {
    ac.abort(); mo.disconnect(); clearTimeout(offlineTimer); clearTimeout(wt);
    Object.values(timers).forEach(clearTimeout);
    sb.removeChannel(rt); closeModal(); document.body.className = ''; root.innerHTML = '';
  };
}
