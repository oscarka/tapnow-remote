import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPanelHttpServer } from '../scripts/panel-server.mjs'

async function withServer(opts, fn) {
  const server = createPanelHttpServer(opts)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  const baseUrl = `http://127.0.0.1:${port}`
  try {
    await fn(baseUrl)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
}

test('PocketAgents v1.1 panel server handles health, auth, quotes, completion, and callbacks', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'tapnow-panel-test-'))
  try {
    const env = { TAPNOW_PLUGIN_STATE_DIR: tmp }
    const token = 'secret-test-token-123'

    await withServer({ env, token, version: '0.1.0' }, async baseUrl => {
      // 1. Rejects missing Bearer token
      const unauth = await fetch(`${baseUrl}/health`)
      assert.equal(unauth.status, 401)

      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }

      // 2. GET /health
      const healthRes = await fetch(`${baseUrl}/health`, { headers })
      assert.equal(healthRes.status, 200)
      const health = await healthRes.json()
      assert.equal(health.ok, true)
      assert.equal(health.name, 'TapNow Studio')
      assert.equal(health.shortLabel, '🎬 TapNow')

      // 3. Unrelated coding reply stays silent (panel: null)
      const quietRes = await fetch(`${baseUrl}/api/panel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'task_completed',
          sessionTitle: 'Fix login bug',
          lastOutput: 'Fixed the SQL query and all unit tests pass.',
        }),
      })
      const quiet = await quietRes.json()
      assert.equal(quiet.ok, true)
      assert.equal(quiet.panel, null)

      // 4. Cost quote turn triggers warning card + push notify
      const quoteRes = await fetch(`${baseUrl}/api/panel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'task_completed',
          sessionTitle: 'EP2 Act 1',
          lastOutput: 'TapNow 精确费用：420 Tapies（seedance-2.5-draft），确认开跑吗？',
        }),
      })
      const quote = await quoteRes.json()
      assert.equal(quote.ok, true)
      assert.equal(quote.panel.tone, 'warning')
      assert.equal(quote.panel.badge, '420 Tapies')
      assert.equal(Boolean(quote.notify?.title), true)
      assert.equal(quote.panel.options[0].kind, 'fill')

      // 5. Render completed turn triggers success card with 1080p upgrade + copy canvas
      const doneRes = await fetch(`${baseUrl}/api/panel`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          event: 'task_completed',
          sessionTitle: 'EP2 Act 1',
          lastOutput: 'seedance-2.5-draft 480p 小样已渲染完成！画布：https://app.tapnow.ai/canvas/abc-123',
        }),
      })
      const done = await doneRes.json()
      assert.equal(done.ok, true)
      assert.equal(done.panel.tone, 'success')
      assert.equal(done.panel.options.some(o => o.id === 'opt_upgrade_1080p'), true)
      assert.equal(
        done.panel.options.find(o => o.id === 'opt_copy_canvas')?.text,
        'https://app.tapnow.ai/canvas/abc-123',
      )

      // 6. Action callback rejects overly broad "/" and accepts scoped project folder
      const badAct = await fetch(`${baseUrl}/api/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId: 'add_upload_dir', inputText: '/' }),
      })
      assert.equal(badAct.status, 400)

      const goodDir = join(tmp, 'my-blender-assets')
      const goodAct = await fetch(`${baseUrl}/api/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId: 'add_upload_dir', inputText: goodDir }),
      })
      assert.equal(goodAct.status, 200)
      const goodActJson = await goodAct.json()
      assert.equal(goodActJson.ok, true)
      assert.equal(Boolean(goodActJson.panel), true)

      // 7. Toggle style callback persists
      const styleAct = await fetch(`${baseUrl}/api/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ actionId: 'toggle_style' }),
      })
      assert.equal(styleAct.status, 200)
      const styleJson = await styleAct.json()
      assert.equal(styleJson.ok, true)
      assert.match(styleJson.toast, /写实 CG/)
    })
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
