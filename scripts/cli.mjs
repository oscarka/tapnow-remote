#!/usr/bin/env node
/**
 * tapnow-remote CLI
 *
 * Subcommands:
 *   setup      Interactive cross-platform setup wizard (Mac / Windows / Linux)
 *   login      Open isolated Chrome profile to sign in to TapNow once
 *   allow-dir  Add a local folder to the upload allowlist
 *   remove-dir Remove a local folder from the upload allowlist
 *   status     Show current plugin configuration and paths
 *   doctor     Run read-only environment & connectivity diagnostics
 *   panel      Start the optional PocketAgents v1.1 External Plugin HTTP server
 *   help       Show usage information
 */

import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import {
  dedupeDirs,
  ensurePrivateDir,
  getConfigPath,
  getDefaultProfileDir,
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
import {
  findChromeExecutable,
  findNpxExecutable,
} from '../lib/runtime.mjs'
import { startPanelServer } from './panel-server.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, '..')

function readPkgVersion() {
  try {
    return JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')).version || '0.1.0'
  } catch {
    return '0.1.0'
  }
}

export function parseFlags(argv = []) {
  const positionals = []
  const flags = {
    dirs: [],
    region: '',
    mode: '',
    headless: null,
    idleTimeout: '',
    chromePath: '',
    port: null,
    host: '',
    token: '',
    yes: false,
    skipLogin: false,
    installAntigravity: false,
    printConfig: false,
    help: false,
    version: false,
  }

  for (let i = 0; i < argv.length; i += 1) {
    const a = String(argv[i] || '')
    if (a === '-h' || a === '--help') {
      flags.help = true
    } else if (a === '-v' || a === '--version') {
      flags.version = true
    } else if (a === '-y' || a === '--yes') {
      flags.yes = true
    } else if (a === '--skip-login') {
      flags.skipLogin = true
    } else if (a === '--install-antigravity') {
      flags.installAntigravity = true
    } else if (a === '--print-config') {
      flags.printConfig = true
    } else if (a === '--headless') {
      flags.headless = true
    } else if (a === '--no-headless') {
      flags.headless = false
    } else if (a === '--auto-connect') {
      flags.mode = 'auto-connect'
    } else if (a === '--isolated') {
      flags.mode = 'isolated'
    } else if (a === '--region' && argv[i + 1]) {
      flags.region = argv[++i]
    } else if (a.startsWith('--region=')) {
      flags.region = a.slice('--region='.length)
    } else if ((a === '--dir' || a === '--workspace') && argv[i + 1]) {
      flags.dirs.push(argv[++i])
    } else if (a.startsWith('--dir=')) {
      flags.dirs.push(a.slice('--dir='.length))
    } else if (a.startsWith('--workspace=')) {
      flags.dirs.push(a.slice('--workspace='.length))
    } else if (a === '--mode' && argv[i + 1]) {
      flags.mode = argv[++i]
    } else if (a.startsWith('--mode=')) {
      flags.mode = a.slice('--mode='.length)
    } else if (a === '--idle-timeout' && argv[i + 1]) {
      flags.idleTimeout = argv[++i]
    } else if (a === '--chrome-path' && argv[i + 1]) {
      flags.chromePath = argv[++i]
    } else if ((a === '-p' || a === '--port') && argv[i + 1]) {
      flags.port = Number(argv[++i])
    } else if (a.startsWith('--port=')) {
      flags.port = Number(a.slice('--port='.length))
    } else if (a === '--host' && argv[i + 1]) {
      flags.host = argv[++i]
    } else if (a.startsWith('--host=')) {
      flags.host = a.slice('--host='.length)
    } else if (a === '--token' && argv[i + 1]) {
      flags.token = argv[++i]
    } else if (a.startsWith('--token=')) {
      flags.token = a.slice('--token='.length)
    } else if (!a.startsWith('-')) {
      positionals.push(a)
    }
  }
  return { command: positionals[0] || 'help', args: positionals.slice(1), flags }
}

function printHelp() {
  const version = readPkgVersion()
  console.log(`pocketagents-plugin-tapnow (TapNow Studio) v${version}

Official PocketAgents plugin for TapNow Studio (also works with Antigravity, Claude Code & Codex).

Usage:
  pocketagents-plugin-tapnow <command> [options]

Commands:
  setup       Configure TapNow region, upload folder allowlist, and isolated Chrome
  login       Open isolated Chrome profile to sign in to TapNow once
  allow-dir   Add a local directory to the video upload allowlist
  remove-dir  Remove a directory from the upload allowlist
  status      Display current configuration and detected runtime
  doctor      Run read-only environment and connectivity diagnostics
  panel       Start optional PocketAgents External Plugin v1.1 panel server
  help        Show this help message

Setup options:
  --region <global|cn>       TapNow site: global (tapnow.ai) or cn (tapnow.media)
  --dir <path>               Allowed upload directory (repeatable)
  --mode <isolated|auto-connect>  Browser mode (default: isolated)
  --headless / --no-headless Run isolated Chrome headless (default: false)
  --install-antigravity      Install/update plugin in ~/.gemini/config/plugins/tapnow
  --skip-login               Skip launching isolated Chrome login window
  -y, --yes                  Non-interactive mode (accept defaults/flags)

Panel options:
  --port <number>            Port to listen on (default: 8791)
  --host <addr>              Bind address (default: 127.0.0.1)
  --token <secret>           Optional Bearer token for PocketAgents panel requests
`)
}

function installIntoAntigravityPlugins(regionId) {
  const targetDir = join(homedir(), '.gemini', 'config', 'plugins', 'tapnow')
  mkdirSync(dirname(targetDir), { recursive: true })
  const skipNames = new Set(['.git', 'node_modules', '_state', 'chrome-profile'])
  cpSync(REPO_ROOT, targetDir, {
    recursive: true,
    force: true,
    filter: src => {
      const base = src.split(/[\\/]/).pop()
      return !skipNames.has(base)
    },
  })

  // Apply chosen TapNow region URL inside the installed plugin's mcp_config.json
  const region = getRegionInfo(regionId)
  const mcpPath = join(targetDir, 'mcp_config.json')
  if (existsSync(mcpPath)) {
    const parsed = JSON.parse(readFileSync(mcpPath, 'utf8'))
    if (parsed?.mcpServers?.api) {
      parsed.mcpServers.api.serverUrl = region.mcpUrl
      writeFileSync(mcpPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8')
    }
  }
  return targetDir
}

async function runLogin(cfg) {
  const chromePath = cfg.chromePath || findChromeExecutable()
  if (!chromePath) {
    console.error('❌ Could not locate Google Chrome / Chromium automatically.')
    console.error('   Install Chrome or pass --chrome-path "/path/to/chrome".')
    process.exitCode = 1
    return false
  }
  const profileDir = cfg.userDataDir || getDefaultProfileDir()
  ensurePrivateDir(profileDir)
  const region = getRegionInfo(cfg.region)

  console.log(`\n🌐 Opening isolated Chrome profile for one-time TapNow login...`)
  console.log(`   Profile : ${profileDir}`)
  console.log(`   URL     : ${region.appUrl}`)
  console.log(`   (This profile is completely separate from your main Chrome.)`)
  console.log(`   → Sign in to your TapNow account, then CLOSE that Chrome window to continue.\n`)

  await new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(
      chromePath,
      [
        `--user-data-dir=${profileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        region.appUrl,
      ],
      { stdio: 'ignore' },
    )
    child.on('error', rejectPromise)
    child.on('exit', () => resolvePromise())
  })
  console.log('✅ Isolated Chrome login window closed. TapNow session cookies are saved.\n')
  return true
}

async function runSetup(flags) {
  const existing = loadConfig()
  const interactive = !flags.yes && process.stdin.isTTY && process.stdout.isTTY
  let rl = null

  const ask = async (question, fallback = '') => {
    if (!interactive) return fallback
    if (!rl) rl = createInterface({ input: process.stdin, output: process.stdout })
    const suffix = fallback ? ` [${fallback}]` : ''
    const ans = (await rl.question(`${question}${suffix}: `)).trim()
    return ans || fallback
  }

  try {
    console.log(`\n🎬 pocketagents-plugin-tapnow (TapNow Studio) v${readPkgVersion()} — Cross-Platform Setup\n`)

    const regionInput = flags.region
      || (await ask('1) TapNow region? ("global" for tapnow.ai, "cn" for tapnow.media)', existing.region))
    const region = normalizeRegion(regionInput)

    let uploadDirs = flags.dirs.length > 0
      ? dedupeDirs([...existing.allowedUploadDirs, ...flags.dirs])
      : [...existing.allowedUploadDirs]

    if (interactive && flags.dirs.length === 0) {
      const defaultDir = uploadDirs[0] || (!isOverlyBroadDir(process.cwd()) ? process.cwd() : '')
      const dirAns = await ask(
        '2) Local asset directory allowed for MP4 uploads (comma-separated, never "/" or "~")',
        defaultDir,
      )
      const entered = dirAns.split(',').map(s => s.trim()).filter(Boolean)
      const valid = []
      for (const d of entered) {
        const norm = normalizeDirPath(d)
        if (isOverlyBroadDir(norm)) {
          console.log(`   ⚠️  Skipped overly broad directory "${norm}". Scope to a project folder instead.`)
          continue
        }
        valid.push(norm)
      }
      if (valid.length > 0) uploadDirs = dedupeDirs(valid)
    } else {
      uploadDirs = uploadDirs.filter(d => !isOverlyBroadDir(d))
    }

    const modeInput = flags.mode
      || (await ask('3) Chrome uploader mode? ("isolated" recommended, or "auto-connect")', existing.browserMode))
    const browserMode = normalizeBrowserMode(modeInput)

    const nextCfg = {
      ...existing,
      region,
      browserMode,
      allowedUploadDirs: uploadDirs,
      headless: flags.headless !== null ? flags.headless : existing.headless,
      idleTimeout: flags.idleTimeout ? normalizeIdleTimeout(flags.idleTimeout) : existing.idleTimeout,
      chromePath: flags.chromePath || existing.chromePath,
    }

    const { configPath, config } = saveConfig(nextCfg)
    if (config.browserMode === 'isolated') {
      ensurePrivateDir(config.userDataDir || getDefaultProfileDir())
    }

    console.log(`\n✅ Saved configuration: ${configPath}`)
    console.log(`   Region       : ${getRegionInfo(config.region).label}`)
    console.log(`   Browser mode : ${config.browserMode}${config.headless ? ' (headless)' : ''}`)
    console.log(`   Upload dirs  : ${config.allowedUploadDirs.length ? config.allowedUploadDirs.join(', ') : '(current workspace fallback)'}`)

    if (flags.installAntigravity) {
      const installedDir = installIntoAntigravityPlugins(config.region)
      console.log(`   Antigravity  : Installed plugin at ${installedDir}`)
    } else if (interactive && existsSync(join(homedir(), '.gemini', 'config'))) {
      const ans = await ask('4) Install/update this plugin in Antigravity (~/.gemini/config/plugins/tapnow)? (y/N)', 'N')
      if (/^y(es)?$/i.test(ans)) {
        const installedDir = installIntoAntigravityPlugins(config.region)
        console.log(`   ✅ Installed Antigravity plugin at ${installedDir}`)
      }
    }

    if (config.browserMode === 'isolated' && !flags.skipLogin) {
      let shouldLogin = false
      if (interactive) {
        const ans = await ask('5) Open isolated Chrome now to sign in to TapNow once? (Y/n)', 'Y')
        shouldLogin = !/^n(o)?$/i.test(ans)
      }
      if (shouldLogin) {
        await runLogin(config)
      } else {
        console.log(`\nℹ️  Whenever you want automatic MP4 uploads, run once:\n   pocketagents-plugin-tapnow login\n`)
      }
    }

    const regionInfo = getRegionInfo(config.region)
    console.log('Next steps:')
    console.log(`  • Antigravity : Open Plugins → Installed → TapNow Studio → Authenticate (${regionInfo.mcpUrl})`)
    console.log('  • Claude Code : /plugin marketplace add oscarka/pocketagents-plugin-tapnow && /plugin install pocketagents-plugin-tapnow@pocketagents-plugin-tapnow')
    console.log('  • Codex       : Add oscarka/pocketagents-plugin-tapnow in /plugins')
    console.log(`  • PocketAgents: Install directly from phone via https://github.com/oscarka/pocketagents-plugin-tapnow (or run "pocketagents-plugin-tapnow panel" on port ${config.panelPort})\n`)
  } finally {
    if (rl) rl.close()
  }
}

function runAllowDir(args, remove = false) {
  if (args.length === 0) {
    console.error(`Usage: tapnow-remote ${remove ? 'remove-dir' : 'allow-dir'} <directory>`)
    process.exitCode = 1
    return
  }
  const target = normalizeDirPath(args[0])
  if (!remove && isOverlyBroadDir(target)) {
    console.error(`❌ Refusing overly broad directory "${target}". Please pick a specific project/asset folder.`)
    process.exitCode = 1
    return
  }
  const cfg = loadConfig()
  const key = p => (process.platform === 'win32' ? p.toLowerCase() : p)
  let nextDirs
  if (remove) {
    nextDirs = cfg.allowedUploadDirs.filter(d => key(d) !== key(target))
  } else {
    nextDirs = dedupeDirs([...cfg.allowedUploadDirs, target])
  }
  const { config } = saveConfig({ ...cfg, allowedUploadDirs: nextDirs })
  console.log(`✅ Updated allowed upload directories (${config.allowedUploadDirs.length}):`)
  for (const d of config.allowedUploadDirs) console.log(`   - ${d}`)
}

function runStatus() {
  const cfg = loadConfig()
  const region = getRegionInfo(cfg.region)
  const profileDir = cfg.userDataDir || getDefaultProfileDir()
  const effectiveDirs = resolveEffectiveUploadDirs(cfg)
  const npxBin = findNpxExecutable()
  const chromeBin = cfg.chromePath || findChromeExecutable()

  console.log(`tapnow-remote v${readPkgVersion()}`)
  console.log(`  Config file      : ${getConfigPath()} (${existsSync(getConfigPath()) ? 'saved' : 'using defaults'})`)
  console.log(`  TapNow region    : ${region.id} (${region.mcpUrl})`)
  console.log(`  Browser mode     : ${cfg.browserMode} (headless=${cfg.headless}, idleTimeout=${cfg.idleTimeout})`)
  console.log(`  Isolated profile : ${profileDir} (${existsSync(profileDir) ? 'exists' : 'not initialized'})`)
  console.log(`  Chrome binary    : ${chromeBin || 'not found'}`)
  console.log(`  npx binary       : ${npxBin}`)
  console.log(`  Upload allowlist : ${effectiveDirs.length ? effectiveDirs.join(', ') : '(none)'}`)
  console.log(`  Panel default    : http://127.0.0.1:${cfg.panelPort}`)
}

async function runDoctor() {
  const cfg = loadConfig()
  const region = getRegionInfo(cfg.region)
  const checks = []

  const nodeMajor = Number(process.versions.node.split('.')[0])
  checks.push({
    name: 'Node.js >= 20',
    ok: nodeMajor >= 20,
    detail: `v${process.versions.node} (${process.execPath})`,
  })

  const npxBin = findNpxExecutable()
  checks.push({
    name: 'npx executable',
    ok: Boolean(npxBin),
    detail: npxBin,
  })

  const chromeBin = cfg.chromePath || findChromeExecutable()
  checks.push({
    name: 'Chrome / Chromium binary',
    ok: Boolean(chromeBin),
    detail: chromeBin || 'Not found (only needed for local MP4 uploads)',
  })

  const effectiveDirs = resolveEffectiveUploadDirs(cfg)
  const missingDirs = effectiveDirs.filter(d => !existsSync(d))
  checks.push({
    name: 'Upload directory allowlist',
    ok: effectiveDirs.length > 0 && missingDirs.length === 0,
    detail: effectiveDirs.length === 0
      ? 'No directory configured (run setup or allow-dir)'
      : missingDirs.length > 0
        ? `Missing: ${missingDirs.join(', ')}`
        : effectiveDirs.join(', '),
  })

  const profileDir = cfg.userDataDir || getDefaultProfileDir()
  const hasProfile = existsSync(join(profileDir, 'Default')) || existsSync(join(profileDir, 'Local State'))
  checks.push({
    name: 'Isolated Chrome profile initialized',
    ok: cfg.browserMode === 'auto-connect' || hasProfile,
    detail: cfg.browserMode === 'auto-connect'
      ? 'Using auto-connect mode (requires Chrome remote debugging enabled)'
      : hasProfile
        ? `Ready at ${profileDir}`
        : `Not logged in yet — run "tapnow-remote login"`,
  })

  // Reachability probe against TapNow MCP endpoint (expects 401 with WWW-Authenticate)
  let mcpOk = false
  let mcpDetail = ''
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const resp = await fetch(region.mcpUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    })
    clearTimeout(timer)
    mcpOk = resp.status === 401 || resp.status === 200
    mcpDetail = `HTTP ${resp.status} (${region.mcpUrl})`
  } catch (err) {
    mcpDetail = `Unreachable: ${err.message}`
  }
  checks.push({
    name: 'TapNow MCP endpoint reachable',
    ok: mcpOk,
    detail: mcpDetail,
  })

  console.log(`\n🩺 tapnow-remote doctor\n`)
  let failed = 0
  for (const c of checks) {
    const icon = c.ok ? '✅' : '⚠️ '
    if (!c.ok) failed += 1
    console.log(`${icon} ${c.name}: ${c.detail}`)
  }
  console.log('')
  if (failed > 0) {
    process.exitCode = 1
  }
}

async function main() {
  const { command, args, flags } = parseFlags(process.argv.slice(2))
  if (flags.version) {
    console.log(readPkgVersion())
    return
  }
  if (flags.help || command === 'help') {
    printHelp()
    return
  }
  if (command === 'setup') {
    await runSetup(flags)
  } else if (command === 'login') {
    await runLogin(loadConfig())
  } else if (command === 'allow-dir') {
    runAllowDir(args, false)
  } else if (command === 'remove-dir') {
    runAllowDir(args, true)
  } else if (command === 'status') {
    runStatus()
  } else if (command === 'doctor') {
    await runDoctor()
  } else if (command === 'panel') {
    const cfg = loadConfig()
    await startPanelServer({
      host: flags.host || process.env.TAPNOW_PANEL_HOST || '127.0.0.1',
      port: flags.port || Number(process.env.TAPNOW_PANEL_PORT) || cfg.panelPort,
      token: flags.token || process.env.TAPNOW_PANEL_TOKEN || '',
    })
  } else {
    console.error(`Unknown command: ${command}\n`)
    printHelp()
    process.exitCode = 1
  }
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isEntrypoint) {
  main().catch(err => {
    console.error(`❌ ${err?.message || err}`)
    process.exit(1)
  })
}
