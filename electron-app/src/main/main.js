const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const storage = require('./storage');
const toolScanner = require('./toolScanner');
const llmClient = require('./llmClient');
const errorMemory = require('./errorMemory');

if (process.platform === 'win32') {
  app.setAppUserModelId('com.thetool.videostudio');
}

let mainWindow = null;

function resolveAppIcon() {
  const pngPath = path.join(__dirname, '..', '..', 'build', 'icon.png');
  if (fs.existsSync(pngPath)) return pngPath;
  const icoPath = path.join(__dirname, '..', '..', 'build', 'icon.ico');
  if (fs.existsSync(icoPath)) return icoPath;
  return undefined;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#f8fafc',
    title: 'الأداة — إنتاج الفيديو بالمسارات',
    icon: resolveAppIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.removeMenu();
  mainWindow.setMenuBarVisibility(false);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(String(url || ''))) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  storage.ensureInitialized();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  dataDir: storage.getDataDir(),
  skillsDir: storage.getSkillsDir(),
  platform: process.platform
}));

ipcMain.handle('app:open-external', async (_event, url) => {
  const safe = String(url || '').trim();
  if (/^https?:\/\//i.test(safe)) {
    await shell.openExternal(safe);
    return true;
  }
  return false;
});

ipcMain.handle('tracks:list', () => storage.getTracks());
ipcMain.handle('tracks:create', (_event, payload) => storage.createTrack(payload));
ipcMain.handle('tracks:update', (_event, { trackId, patch }) => storage.updateTrack(trackId, patch));
ipcMain.handle('tracks:add-video', (_event, { trackId, videoInput }) =>
  storage.addSampleOrRenderedVideo(trackId, videoInput)
);
ipcMain.handle('tracks:delete-video', (_event, { trackId, videoId }) =>
  storage.deleteTrackVideo(trackId, videoId)
);

ipcMain.handle('settings:get', () => storage.getSettings());
ipcMain.handle('settings:save', (_event, partial) => storage.saveSettings(partial));
ipcMain.handle('providers:test', (_event, provider) => llmClient.testProviderConnection(provider));

ipcMain.handle('tools:get', () => storage.getTools());
ipcMain.handle('tools:add', (_event, toolInput) => storage.addTool(toolInput));
ipcMain.handle('tools:toggle-enabled', (_event, { toolId, enabled }) =>
  storage.toggleToolEnabled(toolId, enabled)
);
ipcMain.handle('tools:scan', () => toolScanner.scanAllTools());
ipcMain.handle('tools:prepare-install', (_event, toolId) =>
  toolScanner.prepareInstallConfirmation(toolId)
);
ipcMain.handle('tools:install', async (event, toolId) => {
  return toolScanner.installTool(toolId, (chunk) => {
    event.sender.send('tools:install-log', { id: toolId, chunk });
  });
});
ipcMain.handle('tools:cancel-install', () => toolScanner.cancelActiveInstall());

ipcMain.handle('errors:list', (_event, trackId) => errorMemory.getErrors(trackId || null));
ipcMain.handle('errors:log', (_event, payload) => errorMemory.logError(payload));

ipcMain.handle('chat:send', (_event, payload) => llmClient.sendChatMessage(payload));
