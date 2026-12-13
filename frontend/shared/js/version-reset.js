(function () {
  'use strict';

  const CURRENT_APP_VERSION = '2.1.0';
  const VERSION_KEY = 'taller-tech-app-version';
  const RESET_MARKER = 'taller-tech-reset-complete';

  async function clearCookies() {
    const cookies = document.cookie ? document.cookie.split(';') : [];
    for (const cookie of cookies) {
      const name = cookie.split('=')[0].trim();
      if (!name) continue;
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
    }
  }

  async function clearIndexedDatabases() {
    try {
      if (indexedDB.databases) {
        const databases = await indexedDB.databases();
        await Promise.all(databases.map((database) => new Promise((resolve) => {
          if (!database.name) return resolve();
          const request = indexedDB.deleteDatabase(database.name);
          request.onsuccess = () => resolve();
          request.onerror = () => resolve();
          request.onblocked = () => resolve();
        })));
        return;
      }
    } catch (_) {}

    await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase('taller-tech-offline');
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    });
  }

  async function performGeneralCleanup() {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache', Accept: 'application/json' }
      });
    } catch (_) {}

    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((registration) => registration.unregister()));
      } catch (_) {}
    }

    if ('caches' in window) {
      try {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      } catch (_) {}
    }

    await clearIndexedDatabases();
    await clearCookies();

    try { sessionStorage.clear(); } catch (_) {}
    try { localStorage.clear(); } catch (_) {}

    try { localStorage.setItem(VERSION_KEY, CURRENT_APP_VERSION); } catch (_) {}
    try { sessionStorage.setItem(RESET_MARKER, CURRENT_APP_VERSION); } catch (_) {}

    window.location.reload();
  }

  async function ensureCurrentVersion() {
    let storedVersion = null;

    try { storedVersion = localStorage.getItem(VERSION_KEY); } catch (_) {}

    if (storedVersion !== CURRENT_APP_VERSION) {
      await performGeneralCleanup();
      return;
    }

    window.__APP_VERSION_RESET_READY__ = true;
  }

  window.__APP_VERSION_RESET_READY__ = false;
  ensureCurrentVersion();
})();
