/** Connectivity banner and service-worker registration (static files only; see /sw.js). */
export function initNetwork() {
  const bar = document.createElement('div');
  bar.className = 'netbar'; bar.setAttribute('role', 'status');
  document.body.prepend(bar);
  const paint = () => { bar.textContent = navigator.onLine ? '' : 'You’re offline. New content and actions need a connection.'; };
  addEventListener('online', paint); addEventListener('offline', paint); paint();
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
}
