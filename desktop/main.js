const { app, BrowserWindow, Menu, desktopCapturer, session, ipcMain, screen } = require('electron');
const path = require('path');
const { startServer } = require('./server');

const distDir = app.isPackaged
  ? path.join(process.resourcesPath, 'webapp')
  : path.join(__dirname, '..', 'dist', 'ocr-text-copier', 'browser');

let mainWindow = null;
let server = null;

// Full-screen snip overlay: the user drags a region directly on the screen,
// similar to the Windows Snipping Tool.
async function snipScreen() {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);

  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(display.size.width * display.scaleFactor),
      height: Math.round(display.size.height * display.scaleFactor),
    },
  });

  const source =
    sources.find((item) => String(item.display_id) === String(display.id)) ?? sources[0];
  if (!source) return null;

  const image = source.thumbnail;

  return new Promise((resolve) => {
    const overlay = new BrowserWindow({
      x: display.bounds.x,
      y: display.bounds.y,
      width: display.bounds.width,
      height: display.bounds.height,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      backgroundColor: '#020617',
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'overlay-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    overlay.setAlwaysOnTop(true, 'screen-saver');
    overlay.loadFile(path.join(__dirname, 'overlay.html'));

    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener('overlay:selected', onSelected);
      ipcMain.removeListener('overlay:cancelled', onCancel);
      if (!overlay.isDestroyed()) overlay.close();
      resolve(result);
    };

    const onSelected = (_event, rect) => {
      const size = image.getSize();
      const scaleX = size.width / display.bounds.width;
      const scaleY = size.height / display.bounds.height;

      const x = Math.max(0, Math.round(rect.x * scaleX));
      const y = Math.max(0, Math.round(rect.y * scaleY));
      const width = Math.max(1, Math.min(size.width - x, Math.round(rect.width * scaleX)));
      const height = Math.max(1, Math.min(size.height - y, Math.round(rect.height * scaleY)));

      finish(image.crop({ x, y, width, height }).toDataURL());
    };

    const onCancel = () => finish(null);

    ipcMain.on('overlay:selected', onSelected);
    ipcMain.on('overlay:cancelled', onCancel);
    overlay.on('closed', () => finish(null));

    overlay.webContents.once('did-finish-load', () => {
      overlay.webContents.send('overlay:image', image.toDataURL());
      setTimeout(() => {
        if (!overlay.isDestroyed()) overlay.show();
      }, 150);
    });
  });
}

ipcMain.handle('capture-screen', async () => {
  const window = BrowserWindow.getFocusedWindow() ?? mainWindow;
  const wasVisible = window?.isVisible() ?? false;

  if (wasVisible) {
    window.hide();
    await new Promise((resolve) => setTimeout(resolve, 300));
  }

  try {
    const dataUrl = await snipScreen();
    return dataUrl ? { dataUrl, rect: { x: 0, y: 0, width: 0, height: 0 } } : null;
  } finally {
    if (wasVisible && window && !window.isDestroyed()) {
      window.show();
      window.focus();
    }
  }
});

async function createWindow() {
  server = await startServer(distDir);
  const { port } = server.address();

  session.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
        callback({ video: sources[0] });
      });
    },
    { useSystemPicker: false }
  );

  mainWindow = new BrowserWindow({
    width: 560,
    height: 720,
    minWidth: 420,
    minHeight: 480,
    backgroundColor: '#020617',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);
  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (server) {
    server.close();
    server = null;
  }
  app.quit();
});
