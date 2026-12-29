let box;
export function toast(message) {
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.append(box); }
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = message; box.append(t);
  setTimeout(() => t.remove(), 2800);
}
