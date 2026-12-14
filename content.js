// Freshchat - Estou Ajudando
// Guarda os atendimentos marcados em chrome.storage.local (persiste entre abas, reloads e reinícios).
(() => {
  const COLORS = { amarelo: '#f5b400', azul: '#2f80ed' };
  const REPLIED_COLOR = '#e5484d';
  const INK = { amarelo: '#3a2a00', azul: '#ffffff' };
  let marks = {};       // { convId: { id, url, name, at } }
  let names = {};        // { convId: nomeDoClienteNaLista } — aprendido quando você clica num item da lista
  let cfg = { agentName: 'Kauã', color: 'amarelo' };
  let lastClick = null;  // { name, at }
  let lastUrl = location.href;

  // ---------- utilidades ----------
  const convIdFromUrl = (u = location.href) => {
    const m = u.match(/conversations?\/([\w-]+)/i);
    return m ? m[1] : null;
  };

  // Sobe na árvore até achar o "cartão" de um atendimento na lista lateral
  function findListItem(el) {
    let found = null;
    for (let i = 0; el && el !== document.body && i < 14; i++, el = el.parentElement) {
      if (!(el instanceof HTMLElement)) continue;
      const r = el.getBoundingClientRect();
      // guarda o mais externo que ainda tem tamanho de cartão (o cartão inteiro, não a coluna de texto)
      if (r.left < 560 && r.width > 180 && r.width < 560 && r.height >= 50 && r.height <= 170) found = el;
      else if (found) break;
    }
    return found;
  }

  // Primeira linha "de verdade" do cartão = nome do cliente
  function itemName(item) {
    const lines = (item.innerText || '').split('\n').map(s => s.trim()).filter(Boolean);
    return lines.find(l =>
      l.length >= 3 &&
      !/^\d+\s*(min|h|s|d)\b/i.test(l) &&
      !l.startsWith('👁')
    ) || null;
  }

  const save = () => chrome.storage.local.set({ marks, names });

  // ---------- estado ----------
  chrome.storage.local.get(['marks', 'names', 'config'], (d) => {
    marks = d.marks || {};
    names = d.names || {};
    cfg = { ...cfg, ...(d.config || {}) };
    render();
  });

  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.marks) marks = ch.marks.newValue || {};
    if (ch.names) names = ch.names.newValue || {};
    if (ch.config) cfg = { ...cfg, ...(ch.config.newValue || {}) };
    render();
  });

  function toggleCurrent() {
    const id = convIdFromUrl();
    if (!id) return;
    if (marks[id]) delete marks[id];
    else marks[id] = { id, url: location.href, name: names[id] || null, at: Date.now() };
    save();
    render();
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'fhh-toggle') toggleCurrent();
  });

  // ---------- aprende "nome na lista" <-> "id da conversa" ----------
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('.fhh-btn, .fhh-badge')) return;
    const item = findListItem(e.target);
    if (item) lastClick = { name: itemName(item), at: Date.now() };
  }, true);

  setInterval(() => {
    if (location.href === lastUrl) return;
    lastUrl = location.href;
    const id = convIdFromUrl();
    if (id && lastClick?.name && Date.now() - lastClick.at < 4000) {
      names[id] = lastClick.name;
      if (marks[id] && marks[id].name !== lastClick.name) marks[id].name = lastClick.name;
      save();
    }
    render();
  }, 600);

  // ---------- botão no cabeçalho do atendimento ----------
  function ensureButton() {
    const id = convIdFromUrl();
    let btn = document.querySelector('.fhh-btn');
    if (!id) { btn?.remove(); return; }

    if (!btn) {
      btn = document.createElement('button');
      btn.className = 'fhh-btn';
      btn.type = 'button';
      btn.innerHTML =
        '<span class="fhh-dot"></span>' +
        '<svg class="fhh-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' +
        '<span class="fhh-label"></span>';
      btn.addEventListener('click', (e) => { e.stopPropagation(); toggleCurrent(); });
    }

    const on = !!marks[id];
    const label = on ? `${cfg.agentName} ajudando` : 'Estou ajudando';
    const labelEl = btn.querySelector('.fhh-label');
    if (labelEl.textContent !== label) labelEl.textContent = label;
    btn.classList.toggle('fhh-on', on);
    btn.style.setProperty('--fhh-color', COLORS[cfg.color] || COLORS.amarelo);
    btn.style.setProperty('--fhh-ink', INK[cfg.color] || INK.amarelo);
    btn.title = on ? 'Clique para parar de acompanhar (Alt+Shift+A)' : 'Marcar que estou ajudando (Alt+Shift+A)';

    // Coloca no cabeçalho do atendimento, logo depois do título / "Grupo / Agente"
    const header = findHeader();
    if (header) {
      btn.classList.remove('fhh-floating');
      if (getComputedStyle(header.el).position === 'static') header.el.style.position = 'relative';
      if (btn.parentElement !== header.el) header.el.appendChild(btn);
      const left = Math.round(textRightEdge(header) - header.el.getBoundingClientRect().left + 16) + 'px';
      if (btn.style.left !== left) btn.style.left = left;
    } else {
      btn.classList.add('fhh-floating');
      btn.style.left = '';
      if (btn.parentElement !== document.body) document.body.appendChild(btn);
    }
  }

  // Acha a barra do cabeçalho a partir do botão de status (Abrir / Resolver / Reabrir)
  function findHeader() {
    const anchor = [...document.querySelectorAll('button, [role="button"]')].filter(b => {
      if (b.closest('.fhh-btn')) return false;
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.left > 560 &&
        /^(abrir|resolver|reabrir|open|resolve|reopen)$/i.test((b.innerText || '').trim());
    }).pop();
    if (!anchor) return null;
    for (let el = anchor.parentElement, i = 0; el && el !== document.body && i < 10; el = el.parentElement, i++) {
      const r = el.getBoundingClientRect();
      if (r.height > 130) break;
      if (r.width > 500) return { el, anchor };
    }
    return null;
  }

  // Borda direita do texto que fica à esquerda dos botões de ação
  function textRightEdge({ el, anchor }) {
    const limit = anchor.getBoundingClientRect().left;
    let right = el.getBoundingClientRect().left;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (w.nextNode()) {
      const n = w.currentNode;
      if (!n.nodeValue.trim() || n.parentElement.closest('.fhh-btn')) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width > 0 && r.right < limit && r.right > right) right = r.right;
    }
    return right;
  }

  // ---------- selo na lista lateral ----------
  function findItemsForMark(m) {
    const found = new Set();
    document.querySelectorAll(`a[href*="${CSS.escape(m.id)}"]`).forEach(a => {
      const it = findListItem(a); if (it) found.add(it);
    });
    const name = m.name || names[m.id];
    if (name) {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: n => n.nodeValue.trim() === name ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
      });
      while (w.nextNode()) {
        const el = w.currentNode.parentElement;
        if (el.closest('.fhh-btn, .fhh-badge')) continue;
        const it = findListItem(el);
        if (it) found.add(it);
      }
    }
    return found;
  }

  // Barrinha colorida que o Freshchat põe abaixo do horário quando o cliente respondeu
  function hasWaitBar(it) {
    const cr = it.getBoundingClientRect();
    for (const el of it.querySelectorAll('*')) {
      if (el.closest('.fhh-badge')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.width > 80 || r.height < 2 || r.height > 8) continue;
      if (r.left < cr.left + cr.width / 2 || r.top > cr.top + cr.height * 0.6) continue;
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg)) return true;
    }
    return false;
  }

  function renderBadges() {
    const color = COLORS[cfg.color] || COLORS.amarelo;
    const wanted = new Set();
    Object.values(marks).forEach(m => findItemsForMark(m).forEach(it => wanted.add(it)));

    document.querySelectorAll('.fhh-marked').forEach(it => {
      if (!wanted.has(it)) { it.classList.remove('fhh-marked'); it.querySelector(':scope > .fhh-badge')?.remove(); }
    });
    wanted.forEach(it => {
      it.classList.add('fhh-marked');
      // Cliente respondeu (Freshchat mostra a barrinha de espera) -> vermelho
      const replied = hasWaitBar(it);
      it.classList.toggle('fhh-replied', replied);
      it.style.setProperty('--fhh-color', replied ? REPLIED_COLOR : color);
      let b = it.querySelector(':scope > .fhh-badge');
      if (!b) {
        b = document.createElement('span');
        b.className = 'fhh-badge';
        b.innerHTML =
          '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" ' +
          'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>' +
          '<span class="fhh-badge-name"></span>';
        it.appendChild(b);
      }
      const nameEl = b.querySelector('.fhh-badge-name');
      if (nameEl.textContent !== cfg.agentName) nameEl.textContent = cfg.agentName;
      b.title = `${cfg.agentName} está ajudando neste atendimento`;

      // Fica na linha do nome, logo à esquerda do horário
      const cr = it.getBoundingClientRect();
      const noTime = cr.right - 12;
      let timeLeft = noTime;
      const w = document.createTreeWalker(it, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      while (w.nextNode()) {
        const n = w.currentNode;
        if (!n.nodeValue.trim() || n.parentElement.closest('.fhh-badge')) continue;
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (r.width > 0 && r.top < cr.top + 34 && r.left > cr.left + cr.width / 2 && r.left < timeLeft) timeLeft = r.left;
      }
      // Sem horário (ex.: agente digitando): mantém onde estava, para o selo não pular de lugar
      const right = timeLeft < noTime
        ? Math.round(cr.right - timeLeft + 8) + 'px'
        : (b.style.right || '76px');
      if (b.style.right !== right) b.style.right = right;
    });
  }

  // ---------- loop de renderização ----------
  let scheduled = false;
  function render() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      obs.disconnect();
      try { ensureButton(); renderBadges(); } finally { observe(); }
    });
  }

  let t;
  const obs = new MutationObserver(() => { clearTimeout(t); t = setTimeout(render, 250); });
  const observe = () => obs.observe(document.body, { childList: true, subtree: true });
  observe();
  window.addEventListener('resize', render);
  setInterval(render, 2000); // a barrinha de "cliente respondeu" pode mudar sem alterar a estrutura da página
})();
