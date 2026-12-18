#!/usr/bin/env node
/**
 * Optional PocketAgents External Plugin v1.1 HTTP server for TapNow Studio.
 *
 * Implements the standard protocol defined in PocketAgents EXTERNAL_PLUGIN_PROTOCOL.md:
 *   - GET  /health
 *   - POST /api/panel  (and /panel)
 *   - POST /api/action (and /action)
 *   - POST /api/events/user-spoke (and /events/user-spoke)
 *
 * Zero third-party dependencies. Listens on 127.0.0.1 by default.
 */

import { timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig, saveConfig } from '../lib/config.mjs'
import {
  buildHealthPayload,
  buildPanelResponse,
  handlePanelAction,
} from '../lib/panel-logic.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const MAX_BODY_BYTES = 1024 * 1024 // 1 MiB

function readVersion() {
  try {
    return JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')).version || '0.1.0'
  } catch {
    return '0.1.0'
  }
}

function checkBearerAuth(req, expectedToken = '') {
  if (!expectedToken) return true
  const auth = String(req.headers.authorization || '')
  if (!auth.startsWith('Bearer ')) return false
  const got = Buffer.from(auth.slice(7))
  const want = Buffer.from(expectedToken)
  if (got.length !== want.length) return false
  return timingSafeEqual(got, want)
}

async function readJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > MAX_BODY_BYTES) {
      throw new Error('Payload too large')
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  return JSON.parse(raw)
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(body)
}

export function createPanelHttpServer({
  token = '',
  env = process.env,
  version = readVersion(),
} = {}) {
  return createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = urlObj.pathname.replace(/\/+$/, '') || '/'

      if (!checkBearerAuth(req, token)) {
        return sendJson(res, 401, { ok: false, error: 'Unauthorized' })
      }

      if (req.method === 'GET' && pathname === '/health') {
        const cfg = loadConfig({ env })
        return sendJson(res, 200, buildHealthPayload(cfg, version))
      }

      if (req.method === 'POST' && (pathname === '/api/panel' || pathname === '/panel')) {
        const body = await readJsonBody(req)
        const cfg = loadConfig({ env })
        return sendJson(res, 200, buildPanelResponse(body, cfg))
      }

      if (req.method === 'POST' && (pathname === '/api/action' || pathname === '/action')) {
        const body = await readJsonBody(req)
        const cfg = loadConfig({ env })
        const result = handlePanelAction(body, cfg, next => saveConfig(next, { env }).config)
        return sendJson(res, result.ok ? 200 : 400, result)
      }

      if (
        req.method === 'POST'
        && (pathname === '/api/events/user-spoke' || pathname === '/events/user-spoke')
      ) {
        await readJsonBody(req).catch(() => ({}))
        return sendJson(res, 200, { ok: true })
      }

      return sendJson(res, 404, { ok: false, error: 'Not Found' })
    } catch (err) {
      const code = err?.message === 'Payload too large' ? 413 : 400
      return sendJson(res, code, { ok: false, error: err?.message || 'Bad Request' })
    }
  })
}

export async function startPanelServer({
  host = '127.0.0.1',
  port = 8791,
  token = '',
  env = process.env,
} = {}) {
  const server = createPanelHttpServer({ token, env })
  await new Promise((resolvePromise, rejectPromise) => {
    server.once('error', rejectPromise)
    server.listen(port, host, () => resolvePromise())
  })
  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port
  console.log(`🎬 TapNow Studio PocketAgents panel listening on http://${host}:${actualPort}`)
  if (token) {
    console.log('   Auth: Bearer token enabled')
  }
  console.log('   In PocketAgents → Settings → External Plugins, add this URL to enable quick controls.')
  return server
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntrypoint) {
  startPanelServer({
    host: process.env.TAPNOW_PANEL_HOST || '127.0.0.1',
    port: Number(process.env.TAPNOW_PANEL_PORT || 8791),
    token: process.env.TAPNOW_PANEL_TOKEN || '',
  }).catch(err => {
    console.error(`❌ Failed to start panel server: ${err.message}`)
    process.exit(1)
  })
}
