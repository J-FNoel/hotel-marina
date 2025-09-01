// main.js
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const Store = require('./store');

// Enforce single instance
if (!app.requestSingleInstanceLock()) app.quit();

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 1024,
    minHeight: 700,
    title: "Hôtel & Marina — Réservations & Facturation",
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  Store.init(app);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC — Datastore
ipcMain.handle('db:getAll', (_, collection) => Store.getAll(collection));
ipcMain.handle('db:insert', (_, collection, item) => Store.insert(collection, item));
ipcMain.handle('db:update', (_, collection, id, updates) => Store.update(collection, id, updates));
ipcMain.handle('db:remove', (_, collection, id) => Store.remove(collection, id));
ipcMain.handle('db:reset', () => Store.reset());

// IPC — File save (export JSON backup)
ipcMain.handle('file:export', async () => {
  const file = await dialog.showSaveDialog({
    title: 'Exporter une sauvegarde JSON',
    defaultPath: 'hotel-marina-backup.json',
    filters: [{ name: 'JSON', extensions: ['json'] }]
  });
  if (file.canceled) return { canceled: true };
  const data = Store._getRaw();
  const fs = require('fs');
  fs.writeFileSync(file.filePath, JSON.stringify(data, null, 2), 'utf-8');
  return { canceled: false, path: file.filePath };
});

// IPC — Print current window (for Invoice)
ipcMain.handle('print:current', async () => {
  const win = BrowserWindow.getFocusedWindow();
  if (!win) return { ok: false };
  await win.webContents.print({ silent: false, printBackground: true });
  return { ok: true };
});
