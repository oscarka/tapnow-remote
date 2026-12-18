import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  getConfigPath,
  getRegionInfo,
  isOverlyBroadDir,
  loadConfig,
  normalizeBrowserMode,
  normalizeDirPath,
  normalizeIdleTimeout,
  normalizeRegion,
  resolveEffectiveUploadDirs,
  saveConfig,
} from '../lib/config.mjs'

test('region normalization maps global and cn endpoints accurately', () => {
  assert.equal(normalizeRegion(''), 'global')
  assert.equal(normalizeRegion('tapnow.ai'), 'global')
  assert.equal(normalizeRegion('cn'), 'cn')
  assert.equal(normalizeRegion('tapnow.media'), 'cn')

  assert.equal(
    getRegionInfo('global').mcpUrl,
    'https://mcp.tapnow.ai/api/agent-gateway/mcp/general/mcp',
  )
  assert.equal(
    getRegionInfo('cn').mcpUrl,
    'https://mcp.tapnow.media/api/agent-gateway/mcp/general/mcp',
  )
})

test('isOverlyBroadDir blocks filesystem root and bare home directory', () => {
  const fakeHome = '/Users/alice'
  assert.equal(isOverlyBroadDir('/', fakeHome), true)
  assert.equal(isOverlyBroadDir('~', fakeHome), true)
  assert.equal(isOverlyBroadDir('/Users/alice', fakeHome), true)
  assert.equal(isOverlyBroadDir('/Users/alice/projects/blender', fakeHome), false)
})

test('saveConfig and loadConfig round-trip cleanly in isolated state dir', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'tapnow-cfg-test-'))
  try {
    const env = { TAPNOW_PLUGIN_STATE_DIR: tmp }
    const saved = saveConfig(
      {
        region: 'cn',
        browserMode: 'isolated',
        headless: true,
        idleTimeout: '15m',
        allowedUploadDirs: [join(tmp, 'assets'), join(tmp, 'assets') + '/'],
        preferredStyle: 'cinematic-cg',
        panelPort: 8899,
      },
      { env },
    )
    assert.equal(saved.configPath, getConfigPath(env))
    const loaded = loadConfig({ env })
    assert.equal(loaded.region, 'cn')
    assert.equal(loaded.browserMode, 'isolated')
    assert.equal(loaded.headless, true)
    assert.equal(loaded.idleTimeout, '15m')
    assert.equal(loaded.preferredStyle, 'cinematic-cg')
    assert.equal(loaded.panelPort, 8899)
    assert.deepEqual(loaded.allowedUploadDirs, [normalizeDirPath(join(tmp, 'assets'))])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('resolveEffectiveUploadDirs merges config, env override, and safe cwd fallback', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'tapnow-dirs-test-'))
  try {
    const dirA = join(tmp, 'projA')
    const dirB = join(tmp, 'projB')
    const merged = resolveEffectiveUploadDirs(
      { allowedUploadDirs: [dirA] },
      { env: { TAPNOW_UPLOAD_DIRS: dirB }, cwd: tmp, home: '/Users/someone-else' },
    )
    assert.deepEqual(merged, [normalizeDirPath(dirA), normalizeDirPath(dirB)])

    const fallback = resolveEffectiveUploadDirs(
      { allowedUploadDirs: [] },
      { env: {}, cwd: dirA, home: '/Users/someone-else' },
    )
    assert.deepEqual(fallback, [normalizeDirPath(dirA)])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})

test('browserMode and idleTimeout normalize invalid inputs safely', () => {
  assert.equal(normalizeBrowserMode('auto-connect'), 'auto-connect')
  assert.equal(normalizeBrowserMode('weird'), 'isolated')
  assert.equal(normalizeIdleTimeout('20m'), '20m')
  assert.equal(normalizeIdleTimeout('invalid'), '10m')
})
