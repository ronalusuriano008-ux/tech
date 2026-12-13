(function () {
  let hideTimer;
  function render(state = navigator.onLine ? 'synced' : 'offline', count = 0) {
    let el = document.getElementById('offlineStatus');
    if (!el) {
      el = document.createElement('div');
      el.id = 'offlineStatus';
      el.className = 'offline-status';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-label', 'Estado de sincronización');
      document.body.appendChild(el);
    }
    const labels = { offline: 'Sin conexión', syncing: 'Sincronizando…', pending: `${count || ''} operación${count === 1 ? '' : 'es'} pendiente${count === 1 ? '' : 's'}`, synced: 'Todo sincronizado' };
    el.dataset.state = state;
    el.textContent = labels[state] || 'Estado disponible';
    el.removeAttribute('onclick');
    window.clearTimeout(hideTimer);

    if (state === 'synced') {
      el.hidden = true;
      return;
    }

    el.hidden = false;
  }
  async function refresh() { const items = await window.OfflineStore?.getOperations() || []; render(navigator.onLine ? (items.length ? 'pending' : 'synced') : 'offline', items.length); }
  document.addEventListener('DOMContentLoaded', refresh);
  window.addEventListener('online', refresh); window.addEventListener('offline', refresh);
  window.addEventListener('offline-operation-queued', refresh);
  window.addEventListener('offline-sync-state', (e) => render(e.detail.state, e.detail.count));
})();
