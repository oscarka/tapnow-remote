import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAugmentedPath,
  buildChromeMcpArgs,
  findChromeExecutable,
  findNpxExecutable,
} from '../lib/runtime.mjs'
import { parseFlags } from '../scripts/cli.mjs'

test('buildChromeMcpArgs builds isolated profile flags by default', () => {
  const args = buildChromeMcpArgs(
    {
      browserMode: 'isolated',
      userDataDir: '/tmp/tapnow-profile',
      idleTimeout: '10m',
      headless: true,
    },
    {
      uploadDirs: ['/work/blender', '/work/renders'],
      chromePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    },
  )

  assert.equal(args.includes('--auto-connect'), false)
  assert.equal(args.includes('--userDataDir'), true)
  assert.equal(args[args.indexOf('--userDataDir') + 1], '/tmp/tapnow-profile')
  assert.equal(args[args.indexOf('--idleTimeout') + 1], '10m')
  assert.equal(args.includes('--headless'), true)
  assert.equal(
    args[args.indexOf('--executablePath') + 1],
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  )
  const wsIndices = args.reduce((acc, v, idx) => (v === '--workspace' ? [...acc, idx] : acc), [])
  assert.equal(wsIndices.length, 2)
  assert.equal(args[wsIndices[0] + 1], '/work/blender')
  assert.equal(args[wsIndices[1] + 1], '/work/renders')
})

test('buildChromeMcpArgs supports opt-in auto-connect mode without userDataDir', () => {
  const args = buildChromeMcpArgs(
    { browserMode: 'auto-connect' },
    { uploadDirs: ['/work/blender'] },
  )
  assert.equal(args.includes('--auto-connect'), true)
  assert.equal(args.includes('--userDataDir'), false)
  assert.equal(args[args.indexOf('--workspace') + 1], '/work/blender')
})

test('buildAugmentedPath and findNpxExecutable resolve sibling npx even with minimal PATH', () => {
  const aug = buildAugmentedPath({
    env: { PATH: '/usr/bin' },
    nodeExecPath: '/custom/node/bin/node',
    platform: 'darwin',
    home: '/Users/dev',
  })
  assert.equal(aug.startsWith('/custom/node/bin'), true)

  const npx = findNpxExecutable({
    env: { PATH: '/usr/bin' },
    nodeExecPath: '/custom/node/bin/node',
    platform: 'darwin',
    home: '/Users/dev',
    existsImpl: p => p === '/custom/node/bin/npx',
  })
  assert.equal(npx, '/custom/node/bin/npx')
})

test('findChromeExecutable respects TAPNOW_CHROME_PATH override and OS defaults', () => {
  assert.equal(
    findChromeExecutable({
      env: { TAPNOW_CHROME_PATH: '/opt/my-chrome' },
      platform: 'linux',
      existsImpl: p => p === '/opt/my-chrome',
    }),
    '/opt/my-chrome',
  )
  assert.equal(
    findChromeExecutable({
      env: {},
      platform: 'darwin',
      home: '/Users/dev',
      existsImpl: p => p === '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    }),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  )
})

test('CLI parseFlags handles setup flags cleanly', () => {
  const parsed = parseFlags([
    'setup',
    '--region',
    'cn',
    '--dir',
    '/work/a',
    '--dir=/work/b',
    '--isolated',
    '--headless',
    '--yes',
  ])
  assert.equal(parsed.command, 'setup')
  assert.equal(parsed.flags.region, 'cn')
  assert.deepEqual(parsed.flags.dirs, ['/work/a', '/work/b'])
  assert.equal(parsed.flags.mode, 'isolated')
  assert.equal(parsed.flags.headless, true)
  assert.equal(parsed.flags.yes, true)
})
