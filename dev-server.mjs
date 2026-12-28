// Local stand-in for Vercel: serves the static files and api/movies.js.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import handler from './api/movies.js'

const FILES = { '/': 'index.html', '/index.html': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css', '/lib/logic.js': 'lib/logic.js', '/lib/catalog.js': 'lib/catalog.js', '/reel.js': 'reel.js' }
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css' }
const port = process.env.PORT || 3000

createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/api/movies') return handler(req, res)
  const file = FILES[path]
  if (!file) return res.writeHead(404).end('Not found')
  res.writeHead(200, { 'Content-Type': `${TYPES[file.split('.').pop()]}; charset=utf-8` })
  res.end(await readFile(new URL(file, import.meta.url)))
}).listen(port, () => console.log(`http://localhost:${port}`))
