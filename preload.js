const { contextBridge, ipcRenderer } = require('electron');

// ── Lokal database (JSON-filer) ───────────────────────────────────────────────
contextBridge.exposeInMainWorld('db', {
  getAll: (collection) => ipcRenderer.invoke('db-get-all', collection),
  add: (collection, item) => ipcRenderer.invoke('db-add', collection, item),
  update: (collection, id, updates) => ipcRenderer.invoke('db-update', collection, id, updates),
  delete: (collection, id) => ipcRenderer.invoke('db-delete', collection, id),
  getById: (collection, id) => ipcRenderer.invoke('db-get-by-id', collection, id),
  exportData: (collection) => ipcRenderer.invoke('export-data', collection),
});

// ── Lokal auth ────────────────────────────────────────────────────────────────
contextBridge.exposeInMainWorld('auth', {
  checkSetup: () => ipcRenderer.invoke('auth-check-setup'),
  setup: (pw) => ipcRenderer.invoke('auth-setup', pw),
  loginAdmin: (pw) => ipcRenderer.invoke('auth-login-admin', pw),
  changePassword: (oldPw, newPw) => ipcRenderer.invoke('auth-change-password', oldPw, newPw),
  setBeboerPin: (id, pin) => ipcRenderer.invoke('auth-set-beboer-pin', id, pin),
  loginBeboer: (id, pin) => ipcRenderer.invoke('auth-login-beboer', id, pin),
  hasBeboerPin: (id) => ipcRenderer.invoke('auth-has-beboer-pin', id),
});

// ── Lokal dokumenthåndtering (fallback når Supabase ikke er konfigureret) ─────
contextBridge.exposeInMainWorld('dok', {
  upload: () => ipcRenderer.invoke('dok-upload'),
  open: (name) => ipcRenderer.invoke('dok-open', name),
  deleteFile: (name) => ipcRenderer.invoke('dok-delete-file', name),
});

// ── Supabase konfiguration ────────────────────────────────────────────────────
contextBridge.exposeInMainWorld('supabaseConfig', {
  get: () => ipcRenderer.invoke('supabase-get-config'),
  set: (config) => ipcRenderer.invoke('supabase-set-config', config),
  clear: () => ipcRenderer.invoke('supabase-clear-config'),
});

// ── Fil-læsning til Supabase Storage upload ───────────────────────────────────
contextBridge.exposeInMainWorld('fileUtils', {
  pickAndRead: () => ipcRenderer.invoke('file-pick-and-read'),
});
