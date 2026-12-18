import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')

test('pocketagents-plugin.json declares valid dual-layer Studio UI + host companion components', () => {
  const manifestPath = join(ROOT, 'pocketagents-plugin.json')
  assert.equal(existsSync(manifestPath), true, 'pocketagents-plugin.json must exist at repo root')
  const raw = JSON.parse(readFileSync(manifestPath, 'utf8'))

  assert.equal(raw.schemaVersion, 1)
  assert.equal(raw.id, 'tapnow')
  assert.ok(raw.name)
  assert.ok(Array.isArray(raw.toolSubscriptions) && raw.toolSubscriptions.length >= 6)
  assert.equal(raw.companionAntigravityPlugin?.dir, 'tapnow')
  assert.ok(Array.isArray(raw.hostComponents) && raw.hostComponents.length >= 1)

  for (const hc of raw.hostComponents) {
    assert.ok(hc.id && hc.name && hc.entry)
    assert.equal(existsSync(join(ROOT, hc.entry)), true, `hostComponent entry missing: ${hc.entry}`)
  }

  assert.ok(raw.studioPanel && Array.isArray(raw.studioPanel.modes) && raw.studioPanel.modes.length >= 2)
  assert.ok(Array.isArray(raw.studioPanel.uploadTargets) && raw.studioPanel.uploadTargets.length >= 2)
  assert.ok(Array.isArray(raw.studioPanel.quickActions) && raw.studioPanel.quickActions.length >= 2)
  assert.ok(Array.isArray(raw.studioPanel.galleryActions) && raw.studioPanel.galleryActions.length >= 2)
})
