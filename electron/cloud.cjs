// Desktop window for the hosted platform: the same site as the browser, with no local server or database.
// The old all-in-one mode (local SQLite server) is still in main.cjs: `npm run start:local`.
const { app, BrowserWindow, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULT_URL = 'https://duha.shams.com.ly/';

// A folder of its own: the old mode keeps its settings and can stay open at the same time.
app.setPath('userData', path.join(app.getPath('appData'), 'Duha Cloud'));

/** Another address can be set with DUHA_URL or {"url": "..."} in config.json in the folder above. */
function resolveAppUrl() {
  let configured = process.env.DUHA_URL;
  if (!configured) {
    try {
      configured = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'config.json'), 'utf8')).url;
    } catch {
      // No config file: use the default address.
    }
  }
  try {
    const url = new URL(configured || DEFAULT_URL);
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:' || (isLocal && url.protocol === 'http:')) return url;
  } catch {
    // Fall through to the default address.
  }
  console.warn('[desktop] Ignoring an invalid address; https is required.');
  return new URL(DEFAULT_URL);
}

const appUrl = resolveAppUrl();
const offlinePage = path.join(__dirname, 'offline.html');
const webPreferences = { nodeIntegration: false, contextIsolation: true, sandbox: true };

function isAppUrl(target) {
  try {
    return new URL(target).origin === appUrl.origin;
  } catch {
    return false;
  }
}

function openOutside(target) {
  if (/^(https?|mailto|tel):/i.test(target)) void shell.openExternal(target);
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    icon: path.join(__dirname, 'tray-icon.png'),
    backgroundColor: '#faf9f5',
    autoHideMenuBar: true,
    webPreferences,
  });
  mainWindow.maximize();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
    // -3 is a navigation the app itself cancelled, not a connection failure.
    if (!isMainFrame || code === -3) return;
    console.warn(`[desktop] Could not open the platform: ${description}`);
    void mainWindow?.loadFile(offlinePage, { query: { url: appUrl.href } });
  });
  void mainWindow.loadURL(appUrl.href).catch(() => undefined);
}

// Only the platform opens inside the app; every other link goes to the user's browser.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => {
    if (isAppUrl(event.url) || event.url.startsWith('blob:')) return;
    event.preventDefault();
    openOutside(event.url);
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences } };
    }
    openOutside(url);
    return { action: 'deny' };
  });
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    // Copy buttons are the only browser permission the platform uses.
    const allowed = new Set(['clipboard-sanitized-write', 'fullscreen']);
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback) =>
      callback(allowed.has(permission) && isAppUrl(contents.getURL()))
    );
    createWindow();
  });
}
