const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// Data- og dokumentmapper
const DATA_DIR = path.join(app.getPath('userData'), 'data');
const DOCS_DIR = path.join(app.getPath('userData'), 'dokumenter');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DOCS_DIR)) fs.mkdirSync(DOCS_DIR, { recursive: true });
}

// ── Auth helpers ──────────────────────────────────────────────────────────────
const AUTH_FILE = path.join(app.getPath('userData'), 'auth.json');

function hashPassword(pw) {
  return crypto.createHash('sha256').update(pw + 'adm-salt-2024').digest('hex');
}

function readAuth() {
  if (!fs.existsSync(AUTH_FILE)) return null;
  try { return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')); } catch { return null; }
}

function writeAuth(data) {
  fs.writeFileSync(AUTH_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

function getDataPath(collection) {
  return path.join(DATA_DIR, `${collection}.json`);
}

function readCollection(collection) {
  const filePath = getDataPath(collection);
  if (!fs.existsSync(filePath)) return [];
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  } catch {
    return [];
  }
}

function writeCollection(collection, data) {
  const filePath = getDataPath(collection);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// IPC-handlere
ipcMain.handle('db-get-all', (_, collection) => {
  return readCollection(collection);
});

ipcMain.handle('db-add', (_, collection, item) => {
  const data = readCollection(collection);
  const newItem = { ...item, id: generateId(), createdAt: new Date().toISOString() };
  data.push(newItem);
  writeCollection(collection, data);
  return newItem;
});

ipcMain.handle('db-update', (_, collection, id, updates) => {
  const data = readCollection(collection);
  const idx = data.findIndex(x => x.id === id);
  if (idx === -1) return null;
  data[idx] = { ...data[idx], ...updates, updatedAt: new Date().toISOString() };
  writeCollection(collection, data);
  return data[idx];
});

ipcMain.handle('db-delete', (_, collection, id) => {
  const data = readCollection(collection);
  const filtered = data.filter(x => x.id !== id);
  writeCollection(collection, filtered);
  return true;
});

ipcMain.handle('db-get-by-id', (_, collection, id) => {
  const data = readCollection(collection);
  return data.find(x => x.id === id) || null;
});

// ── Auth IPC ──────────────────────────────────────────────────────────────────
ipcMain.handle('auth-check-setup', () => {
  const auth = readAuth();
  return { isSetup: !!auth?.adminHash };
});

ipcMain.handle('auth-setup', (_, adminPassword) => {
  writeAuth({ adminHash: hashPassword(adminPassword) });
  return true;
});

ipcMain.handle('auth-login-admin', (_, password) => {
  const auth = readAuth();
  if (!auth) return false;
  return hashPassword(password) === auth.adminHash;
});

ipcMain.handle('auth-change-password', (_, oldPw, newPw) => {
  const auth = readAuth();
  if (!auth || hashPassword(oldPw) !== auth.adminHash) return false;
  writeAuth({ ...auth, adminHash: hashPassword(newPw) });
  return true;
});

// Beboer-PIN styring
ipcMain.handle('auth-set-beboer-pin', (_, beboerId, pin) => {
  const auth = readAuth() || {};
  if (!auth.beboerPins) auth.beboerPins = {};
  auth.beboerPins[beboerId] = hashPassword(pin);
  writeAuth(auth);
  return true;
});

ipcMain.handle('auth-login-beboer', (_, beboerId, pin) => {
  const auth = readAuth();
  if (!auth?.beboerPins?.[beboerId]) return false;
  return hashPassword(pin) === auth.beboerPins[beboerId];
});

ipcMain.handle('auth-has-beboer-pin', (_, beboerId) => {
  const auth = readAuth();
  return !!(auth?.beboerPins?.[beboerId]);
});

// ── Dokument IPC ──────────────────────────────────────────────────────────────
ipcMain.handle('dok-upload', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog({
    title: 'Vælg fil til upload',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Dokumenter', extensions: ['pdf','docx','doc','xlsx','xls','pptx','ppt','txt','png','jpg','jpeg'] },
      { name: 'Alle filer', extensions: ['*'] }
    ]
  });
  if (canceled || !filePaths.length) return [];
  const results = [];
  for (const src of filePaths) {
    const fileName = path.basename(src);
    const ext = path.extname(fileName).toLowerCase();
    const safeName = Date.now() + '_' + fileName.replace(/[^a-zA-Z0-9æøåÆØÅ._-]/g, '_');
    const dest = path.join(DOCS_DIR, safeName);
    fs.copyFileSync(src, dest);
    results.push({ originalName: fileName, storedName: safeName, ext, size: fs.statSync(dest).size });
  }
  return results;
});

ipcMain.handle('dok-open', (_, storedName) => {
  const filePath = path.join(DOCS_DIR, storedName);
  shell.openPath(filePath);
  return true;
});

ipcMain.handle('dok-delete-file', (_, storedName) => {
  const filePath = path.join(DOCS_DIR, storedName);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  return true;
});

// ── Supabase config IPC ───────────────────────────────────────────────────────
const SUPABASE_CONFIG_FILE = path.join(app.getPath('userData'), 'supabase-config.json');

ipcMain.handle('supabase-get-config', () => {
  if (!fs.existsSync(SUPABASE_CONFIG_FILE)) return null;
  try { return JSON.parse(fs.readFileSync(SUPABASE_CONFIG_FILE, 'utf-8')); } catch { return null; }
});

ipcMain.handle('supabase-set-config', (_, config) => {
  fs.writeFileSync(SUPABASE_CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  return true;
});

ipcMain.handle('supabase-clear-config', () => {
  if (fs.existsSync(SUPABASE_CONFIG_FILE)) fs.unlinkSync(SUPABASE_CONFIG_FILE);
  return true;
});

// ── Fil-pick og læsning til Supabase upload ───────────────────────────────────
// Returnerer filindhold som bytes-array (serialiserbart via contextBridge)
ipcMain.handle('file-pick-and-read', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog({
    title: 'Vælg filer til upload',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Dokumenter', extensions: ['pdf','docx','doc','xlsx','xls','pptx','ppt','txt','png','jpg','jpeg'] },
      { name: 'Alle filer', extensions: ['*'] }
    ]
  });
  if (canceled || !filePaths.length) return [];
  return filePaths.map(src => {
    const fileName = path.basename(src);
    const ext = path.extname(fileName).toLowerCase();
    const bytes = Array.from(fs.readFileSync(src)); // Array<number> – serialiserbart
    return { originalName: fileName, ext, size: fs.statSync(src).size, bytes };
  });
});

// Eksport til JSON-fil
ipcMain.handle('export-data', async (_, collection) => {
  const data = readCollection(collection);
  const { filePath, canceled } = await dialog.showSaveDialog({
    defaultPath: `${collection}-export-${new Date().toISOString().split('T')[0]}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (canceled || !filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  return true;
});

function createWindow() {
  ensureDataDir();

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    backgroundColor: '#F5F5F0',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
    title: 'Administrationsfirma'
  });

  // Tillad fetch-kald til Supabase fra renderer-processen
  win.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self'; " +
          "script-src 'self' 'unsafe-inline'; " +
          "style-src 'self' 'unsafe-inline'; " +
          "connect-src 'self' https://*.supabase.co https://*.supabase.in; " +
          "img-src 'self' data: https://*.supabase.co; " +
          "font-src 'self' data:;"
        ]
      }
    });
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
