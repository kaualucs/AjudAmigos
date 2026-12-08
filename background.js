// Atalho de teclado (Alt+Shift+A) -> avisa a aba ativa para marcar/desmarcar
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-helping') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: 'fhh-toggle' }).catch(() => {});
});
