import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

function localApiPlugin() {
  const routes = {
    '/api/health': 'api/health.js',
    '/api/queue': 'api/queue.js',
    '/api/leave': 'api/leave.js',
    '/api/match': 'api/match.js',
    '/api/move': 'api/move.js',
    '/api/forfeit': 'api/forfeit.js',
  }

  return {
    name: 'local-ttt-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url || '/', 'http://localhost')
        const file = routes[url.pathname]
        if (!file) {
          next()
          return
        }

        req.query = Object.fromEntries(url.searchParams.entries())
        const moduleUrl = pathToFileURL(path.resolve(server.config.root, file)).href
        const mod = await import(`${moduleUrl}?t=${Date.now()}`)
        await mod.default(req, res)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
})
