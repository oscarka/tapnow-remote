import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { getDefaultProfileDir } from './config.mjs'

export function buildAugmentedPath({
  env = process.env,
  nodeExecPath = process.execPath,
  platform = process.platform,
  home = homedir(),
} = {}) {
  const existing = String(env?.PATH || env?.Path || '')
    .split(delimiter)
    .map(s => s.trim())
    .filter(Boolean)

  const candidates = []
  if (nodeExecPath) {
    candidates.push(dirname(nodeExecPath))
  }
  if (platform === 'win32') {
    const appData = env?.APPDATA || join(home, 'AppData', 'Roaming')
    const localAppData = env?.LOCALAPPDATA || join(home, 'AppData', 'Local')
    candidates.push(
      join(appData, 'npm'),
      join(localAppData, 'Volta', 'bin'),
      'C:\\Program Files\\nodejs',
    )
  } else {
    candidates.push(
      join(home, '.local', 'bin'),
      join(home, '.volta', 'bin'),
      '/opt/homebrew/bin',
      '/usr/local/bin',
      '/usr/bin',
      '/bin',
    )
  }

  const seen = new Set()
  const out = []
  for (const dir of [...candidates, ...existing]) {
    if (!dir) continue
    const key = platform === 'win32' ? dir.toLowerCase() : dir
    if (seen.has(key)) continue
    seen.add(key)
    out.push(dir)
  }
  return out.join(delimiter)
}

export function findNpxExecutable({
  env = process.env,
  nodeExecPath = process.execPath,
  platform = process.platform,
  home = homedir(),
  existsImpl = existsSync,
} = {}) {
  const binNames = platform === 'win32' ? ['npx.cmd', 'npx.exe', 'npx'] : ['npx']
  const searchDirs = buildAugmentedPath({ env, nodeExecPath, platform, home }).split(delimiter)
  for (const dir of searchDirs) {
    for (const name of binNames) {
      const full = join(dir, name)
      if (existsImpl(full)) return full
    }
  }
  return platform === 'win32' ? 'npx.cmd' : 'npx'
}

export function findChromeExecutable({
  env = process.env,
  platform = process.platform,
  home = homedir(),
  existsImpl = existsSync,
} = {}) {
  const override = String(env?.TAPNOW_CHROME_PATH || '').trim()
  if (override && existsImpl(override)) return override

  let candidates = []
  if (platform === 'darwin') {
    candidates = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      '/Applications/Google Chrome Beta.app/Contents/MacOS/Google Chrome Beta',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ]
  } else if (platform === 'win32') {
    const pf = env?.PROGRAMFILES || 'C:\\Program Files'
    const pf86 = env?.['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'
    const local = env?.LOCALAPPDATA || join(home, 'AppData', 'Local')
    candidates = [
      join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(pf, 'Chromium', 'Application', 'chrome.exe'),
    ]
  } else {
    candidates = [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    ]
  }

  for (const p of candidates) {
    if (existsImpl(p)) return p
  }
  return ''
}

export function buildChromeMcpArgs(
  cfg = {},
  {
    uploadDirs = [],
    env = process.env,
    home = homedir(),
    chromePath = '',
    packageSpec = 'chrome-devtools-mcp@latest',
  } = {},
) {
  const args = ['-y', packageSpec, '--no-usage-statistics']

  const mode = cfg.browserMode === 'auto-connect' ? 'auto-connect' : 'isolated'
  if (mode === 'auto-connect') {
    args.push('--auto-connect')
  } else {
    const profileDir = cfg.userDataDir || getDefaultProfileDir(env, home)
    args.push('--userDataDir', profileDir)
    if (cfg.idleTimeout) {
      args.push('--idleTimeout', cfg.idleTimeout)
    }
    if (cfg.headless) {
      args.push('--headless')
    }
    const execPath = String(cfg.chromePath || chromePath || '').trim()
    if (execPath) {
      args.push('--executablePath', execPath)
    }
  }

  for (const dir of uploadDirs) {
    if (dir) {
      args.push('--workspace', dir)
    }
  }

  return args
}
