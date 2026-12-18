#!/usr/bin/env node
/**
 * Cross-platform stdio launcher for Google's official chrome-devtools-mcp.
 *
 * Why a thin launcher?
 * 1. Eliminates hardcoded /Users/<name>/... and npx paths from mcp_config.json.
 * 2. Launches an isolated Chrome profile (~/.tapnow-remote/chrome-profile)
 *    logged ONLY into TapNow — never touches the user's main browser or requires
 *    enabling chrome://inspect/#remote-debugging on new machines.
 * 3. Dynamically passes user-approved --workspace directories so local MP4 uploads
 *    to TapNow Library work cleanly across macOS, Windows, and Linux.
 *
 * IMPORTANT: stdout is exclusively reserved for MCP JSON-RPC frames.
 * All diagnostics MUST go to stderr.
 */

import { spawn } from 'node:child_process'
import {
  ensurePrivateDir,
  getDefaultProfileDir,
  loadConfig,
  resolveEffectiveUploadDirs,
} from '../lib/config.mjs'
import {
  buildAugmentedPath,
  buildChromeMcpArgs,
  findChromeExecutable,
  findNpxExecutable,
} from '../lib/runtime.mjs'

const cfg = loadConfig()
const uploadDirs = resolveEffectiveUploadDirs(cfg)

if (cfg.browserMode !== 'auto-connect') {
  const profileDir = cfg.userDataDir || getDefaultProfileDir()
  ensurePrivateDir(profileDir)
}

const chromePath = cfg.chromePath || findChromeExecutable()
const npxBin = findNpxExecutable()
const mcpArgs = buildChromeMcpArgs(cfg, {
  uploadDirs,
  chromePath,
})

const childEnv = {
  ...process.env,
  PATH: buildAugmentedPath(),
  CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS: '1',
}

process.stderr.write(
  `[tapnow-remote] starting chrome-devtools-mcp (mode=${cfg.browserMode}, workspaces=${uploadDirs.length})\n`,
)

const child = spawn(npxBin, mcpArgs, {
  stdio: ['inherit', 'inherit', 'inherit'],
  env: childEnv,
  shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(npxBin),
})

const forwardSignal = sig => {
  if (!child.killed) {
    try {
      child.kill(sig)
    } catch {
      // Child already gone
    }
  }
}

process.on('SIGINT', () => forwardSignal('SIGINT'))
process.on('SIGTERM', () => forwardSignal('SIGTERM'))

child.on('error', err => {
  process.stderr.write(`[tapnow-remote] failed to launch ${npxBin}: ${err.message}\n`)
  process.exit(1)
})

child.on('exit', (code, signal) => {
  if (signal) {
    process.exit(1)
  }
  process.exit(code ?? 0)
})
