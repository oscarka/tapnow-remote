import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join, parse, resolve } from 'node:path'

export const TAPNOW_REGIONS = Object.freeze({
  global: Object.freeze({
    id: 'global',
    label: 'TapNow International (tapnow.ai)',
    mcpUrl: 'https://mcp.tapnow.ai/api/agent-gateway/mcp/general/mcp',
    appUrl: 'https://app.tapnow.ai',
    projectsUrl: 'https://app.tapnow.ai/canvas/projects',
  }),
  cn: Object.freeze({
    id: 'cn',
    label: 'TapNow China / Media (tapnow.media)',
    mcpUrl: 'https://mcp.tapnow.media/api/agent-gateway/mcp/general/mcp',
    appUrl: 'https://app.tapnow.media',
    projectsUrl: 'https://app.tapnow.media/canvas/projects',
  }),
})

export const DEFAULT_CONFIG = Object.freeze({
  version: 1,
  region: 'global',
  browserMode: 'isolated', // 'isolated' | 'auto-connect'
  headless: false,
  idleTimeout: '10m',
  chromePath: '',
  allowedUploadDirs: [],
  preferredStyle: 'sakuga', // 'sakuga' | 'cinematic-cg'
  panelPort: 8791,
})

export function getStateDir(env = process.env, home = homedir()) {
  const override = String(env?.TAPNOW_PLUGIN_STATE_DIR || '').trim()
  if (override) {
    return expandHome(override, home)
  }
  return join(home, '.tapnow-remote')
}

export function getConfigPath(env = process.env, home = homedir()) {
  return join(getStateDir(env, home), 'config.json')
}

export function getDefaultProfileDir(env = process.env, home = homedir()) {
  return join(getStateDir(env, home), 'chrome-profile')
}

export function expandHome(rawPath = '', home = homedir()) {
  const s = String(rawPath || '').trim()
  if (!s) return ''
  if (s === '~') return home
  if (s.startsWith('~/') || s.startsWith('~\\')) {
    return join(home, s.slice(2))
  }
  return s
}

export function normalizeDirPath(rawPath = '', { baseDir = process.cwd(), home = homedir() } = {}) {
  const expanded = expandHome(rawPath, home)
  if (!expanded) return ''
  const abs = isAbsolute(expanded) ? resolve(expanded) : resolve(baseDir, expanded)
  const parsed = parse(abs)
  if (abs === parsed.root) return abs
  return abs.replace(/[\\/]+$/, '')
}

export function isOverlyBroadDir(dirPath = '', home = homedir()) {
  const norm = normalizeDirPath(dirPath, { home })
  if (!norm) return true
  const parsed = parse(norm)
  if (norm === parsed.root) return true
  const normHome = normalizeDirPath(home, { home })
  if (norm.toLowerCase() === normHome.toLowerCase()) return true
  return false
}

export function normalizeRegion(raw = '') {
  const s = String(raw || '').trim().toLowerCase()
  if (s === 'cn' || s === 'china' || s === 'media' || s === 'tapnow.media') return 'cn'
  return 'global'
}

export function getRegionInfo(region = 'global') {
  return TAPNOW_REGIONS[normalizeRegion(region)]
}

export function normalizeBrowserMode(raw = '') {
  const s = String(raw || '').trim().toLowerCase()
  if (s === 'auto-connect' || s === 'autoconnect' || s === 'existing') return 'auto-connect'
  return 'isolated'
}

export function normalizeIdleTimeout(raw = '') {
  const s = String(raw || '').trim()
  if (/^\d+[smh]$/.test(s)) return s
  return DEFAULT_CONFIG.idleTimeout
}

export function dedupeDirs(dirs = [], opts = {}) {
  const seen = new Set()
  const out = []
  for (const raw of dirs) {
    const norm = normalizeDirPath(raw, opts)
    if (!norm) continue
    const key = process.platform === 'win32' ? norm.toLowerCase() : norm
    if (seen.has(key)) continue
    seen.add(key)
    out.push(norm)
  }
  return out
}

export function sanitizeConfig(raw = {}, { home = homedir(), baseDir = process.cwd() } = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const portNum = Number(src.panelPort)
  return {
    version: 1,
    region: normalizeRegion(src.region),
    browserMode: normalizeBrowserMode(src.browserMode),
    headless: Boolean(src.headless),
    idleTimeout: normalizeIdleTimeout(src.idleTimeout),
    chromePath: String(src.chromePath || '').trim(),
    userDataDir: src.userDataDir
      ? normalizeDirPath(src.userDataDir, { home, baseDir })
      : '',
    allowedUploadDirs: dedupeDirs(
      Array.isArray(src.allowedUploadDirs) ? src.allowedUploadDirs : [],
      { home, baseDir },
    ),
    preferredStyle: src.preferredStyle === 'cinematic-cg' ? 'cinematic-cg' : 'sakuga',
    panelPort: Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535
      ? portNum
      : DEFAULT_CONFIG.panelPort,
  }
}

export function loadConfig({ env = process.env, home = homedir(), baseDir = process.cwd() } = {}) {
  const configPath = getConfigPath(env, home)
  if (!existsSync(configPath)) {
    return sanitizeConfig(DEFAULT_CONFIG, { home, baseDir })
  }
  try {
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'))
    return sanitizeConfig(parsed, { home, baseDir })
  } catch {
    return sanitizeConfig(DEFAULT_CONFIG, { home, baseDir })
  }
}

export function saveConfig(nextConfig, { env = process.env, home = homedir(), baseDir = process.cwd() } = {}) {
  const stateDir = getStateDir(env, home)
  mkdirSync(stateDir, { recursive: true, mode: 0o700 })
  const clean = sanitizeConfig(nextConfig, { home, baseDir })
  const configPath = getConfigPath(env, home)
  const tmpPath = `${configPath}.tmp.${process.pid}`
  writeFileSync(tmpPath, `${JSON.stringify(clean, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(tmpPath, configPath)
  try {
    chmodSync(configPath, 0o600)
  } catch {
    // Ignore on Windows filesystems without POSIX chmod
  }
  return { configPath, config: clean }
}

export function resolveEffectiveUploadDirs(
  cfg,
  { env = process.env, cwd = process.cwd(), home = homedir() } = {},
) {
  const fromEnv = String(env?.TAPNOW_UPLOAD_DIRS || '')
    .split(new RegExp(`[${delimiter === ';' ? ';,' : ':,'}]`))
    .map(s => s.trim())
    .filter(Boolean)
  const fromCfg = Array.isArray(cfg?.allowedUploadDirs) ? cfg.allowedUploadDirs : []
  const merged = dedupeDirs([...fromCfg, ...fromEnv], { baseDir: cwd, home })
  if (merged.length > 0) return merged

  // Safe fallback when setup has not been run yet: only current workspace directory,
  // unless cwd is filesystem root or bare home directory.
  const normCwd = normalizeDirPath(cwd, { baseDir: cwd, home })
  if (normCwd && !isOverlyBroadDir(normCwd, home)) {
    return [normCwd]
  }
  return []
}

export function ensurePrivateDir(dirPath) {
  mkdirSync(dirPath, { recursive: true, mode: 0o700 })
  try {
    chmodSync(dirPath, 0o700)
  } catch {
    // Ignore on Windows
  }
  return dirPath
}

export function ensureParentDir(filePath) {
  mkdirSync(dirname(filePath), { recursive: true })
}
