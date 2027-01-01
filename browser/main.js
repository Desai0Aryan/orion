const { app, BrowserWindow, session, ipcMain, shell, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const HOME = process.env.ORION_URL || 'http://localhost:5173';
let win;

function chromeBookmarks() {
  const home = os.homedir();
  const root = process.platform === 'win32' ? path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/User Data')
    : process.platform === 'darwin' ? path.join(home, 'Library/Application Support/Google/Chrome')
    : path.join(home, '.config/google-chrome');
  const out = [];
  const walk = (n) => {
    if (n.type === 'url' && /^https?:/.test(n.url)) out.push({ title: n.name || n.url, url: n.url });
    (n.children || []).forEach(walk);
  };
  try {
    for (const dir of fs.readdirSync(root).filter((d) => /^(Default|Profile \d+)$/.test(d))) {
      const file = path.join(root, dir, 'Bookmarks');
      if (fs.existsSync(file)) Object.values(JSON.parse(fs.readFileSync(file, 'utf8')).roots).forEach(walk);
    }
  } catch { /* Chrome not installed, or unreadable */ }
  return out;
}
ipcMain.handle('bookmarks', chromeBookmarks);
ipcMain.on('external', (_e, url) => { if (/^https?:/.test(url)) shell.openExternal(url); });

app.whenReady().then(() => {
  if (process.platform === 'darwin') systemPreferences.askForMediaAccess('microphone');
  // Websites get no camera, mic, location or notifications.
  session.fromPartition('persist:web').setPermissionRequestHandler((_wc, _p, done) => done(false));
  win = new BrowserWindow({
    width: 1500, height: 900, title: 'Orion', backgroundColor: '#02070d', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), webviewTag: true },
  });
  // The Orion window itself never leaves Orion.
  win.webContents.on('will-navigate', (e, url) => {
    if (new URL(url).origin !== new URL(HOME).origin) e.preventDefault();
  });
  win.webContents.on('will-attach-webview', (_e, prefs) => {
    delete prefs.preload;
    Object.assign(prefs, { nodeIntegration: false, contextIsolation: true, sandbox: true });
  });
  win.loadURL(HOME);
});

// Links that want a new window open as Orion tabs.
app.on('web-contents-created', (_e, contents) => {
  contents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && (input.control || input.meta) && 'twlfrd=+-0'.includes(input.key.toLowerCase())) {
      e.preventDefault();
      win.webContents.send('shortcut', input.key.toLowerCase());
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) win.webContents.send('open-tab', url);
    return { action: 'deny' };
  });
});
app.on('window-all-closed', () => app.quit());
