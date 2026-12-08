const $ = (s) => document.querySelector(s);
let config = { agentName: 'Kauã', color: 'amarelo' };

function since(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}

function draw(marks, names) {
  const list = $('#list');
  list.innerHTML = '';
  const items = Object.values(marks).sort((a, b) => b.at - a.at);
  if (!items.length) { list.innerHTML = '<li class="empty">Nenhum atendimento marcado.</li>'; return; }
  for (const m of items) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.textContent = m.name || names[m.id] || `Conversa ${m.id.slice(0, 8)}…`;
    a.title = 'Abrir este atendimento';
    a.onclick = async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      chrome.tabs.update(tab.id, { url: m.url });
      window.close();
    };
    const t = document.createElement('small');
    t.textContent = since(m.at);
    const x = document.createElement('button');
    x.textContent = '✕';
    x.title = 'Parar de acompanhar';
    x.onclick = () => { delete marks[m.id]; chrome.storage.local.set({ marks }); draw(marks, names); };
    li.append(a, t, x);
    list.appendChild(li);
  }
}

chrome.storage.local.get(['marks', 'names', 'config'], (d) => {
  config = { ...config, ...(d.config || {}) };
  $('#name').value = config.agentName;
  $('#color').value = config.color;
  draw(d.marks || {}, d.names || {});
});

$('#name').addEventListener('input', (e) => {
  config.agentName = e.target.value.trim() || 'Eu';
  chrome.storage.local.set({ config });
});
$('#color').addEventListener('change', (e) => {
  config.color = e.target.value;
  chrome.storage.local.set({ config });
});
$('#clear').addEventListener('click', () => {
  chrome.storage.local.set({ marks: {} });
  draw({}, {});
});
