const { app, BrowserWindow, shell } = require('electron')
const fs = require('fs')
const http = require('http')
const path = require('path')

const DIST_DIR = path.join(__dirname, '..', 'dist')

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function getMimeType(filePath) {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
}

function resolveRequestFile(rootDir, requestPath) {
  const normalized = decodeURIComponent(requestPath.split('?')[0] || '/')
  const relativePath = normalized === '/' ? 'index.html' : normalized.replace(/^\/+/, '')
  const candidate = path.resolve(rootDir, relativePath)

  if (!candidate.startsWith(rootDir)) {
    return null
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate
  }

  return path.join(rootDir, 'index.html')
}

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      const filePath = resolveRequestFile(rootDir, request.url || '/')

      if (!filePath) {
        response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
        response.end('Forbidden')
        return
      }

      fs.readFile(filePath, (error, data) => {
        if (error) {
          response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
          response.end('Not found')
          return
        }

        response.writeHead(200, {
          'Content-Type': getMimeType(filePath),
          'Cache-Control': 'no-store',
        })
        response.end(data)
      })
    })

    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()

      if (!address || typeof address === 'string') {
        reject(new Error('Could not start local desktop server.'))
        return
      }

      resolve({
        port: address.port,
        server,
      })
    })
  })
}

let staticServer = null
let mainWindow = null

async function createMainWindow() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist folder is missing. Run "npm run build:web" first.')
  }

  if (!staticServer) {
    staticServer = await startStaticServer(DIST_DIR)
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1180,
    minHeight: 760,
    autoHideMenuBar: true,
    backgroundColor: '#f4efe2',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  await mainWindow.loadURL(`http://127.0.0.1:${staticServer.port}/index.html`)
}

app.whenReady().then(async () => {
  await createMainWindow()

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  if (staticServer) {
    staticServer.server.close()
    staticServer = null
  }
})
