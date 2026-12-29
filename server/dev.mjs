// Local stand-in for Vercel: serves public/ and the API from one process.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { nodeHandler } from './app.js'

process.env.PGLITE_DIR ||= '.data'

const root = fileURLToPath(new URL('../public', import.meta.url))
const port = Number(process.env.PORT) || 3000
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream' }

createServer(async (req, res) => {
  if (req.url.startsWith('/api/')) return nodeHandler(req, res)
  let path = ''
  try { path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\]|\.\.)+/, '') } catch { /* index */ }
  const file = join(root, extname(path) ? path : 'index.html')
  try {
    const data = await readFile(file)
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
    res.end(data)
  } catch {
    res.statusCode = 404
    res.end('Not found')
  }
}).listen(port, () => console.log(`Cinematic Showcase on http://localhost:${port}`))
