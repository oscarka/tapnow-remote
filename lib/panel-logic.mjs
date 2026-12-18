import {
  dedupeDirs,
  getRegionInfo,
  isOverlyBroadDir,
  normalizeDirPath,
  normalizeRegion,
} from './config.mjs'

const CANVAS_URL_RE = /https:\/\/app\.tapnow\.(?:ai|media)\/(?:canvas|p)\/[A-Za-z0-9_-]+/i
const TAPIES_QUOTE_RE = /(\d[\d,]*)\s*Tapies/i
const TAPNOW_MENTION_RE = /\b(tapnow|seedance|kling|tapies|draft_id|create_video|create_image)\b/i

export function extractTapNowSignals(text = '') {
  const s = String(text || '')
  const mentioned = TAPNOW_MENTION_RE.test(s)
  const canvasMatch = s.match(CANVAS_URL_RE)
  const quoteMatch = s.match(TAPIES_QUOTE_RE)
  const quoteTapies = quoteMatch ? Number(quoteMatch[1].replace(/,/g, '')) : null

  const awaitingConfirmation = mentioned && (
    /确认.{0,12}(开跑|扣|提交|渲染)|estimate_generation_cost|预计消耗|精确费用|confirm.{0,20}(render|cost|tapies)/i.test(s)
  )
  const renderDone = mentioned && (
    /(已完成|渲染完成|生成完成|status['":\s]+done|成片已出|出片完成)/i.test(s)
  )
  const needsLogin = mentioned && (
    /(authenticate|oauth|auth-login|重新登录|登录授权|tapnow-remote login)/i.test(s)
  )
  const isDraftMentioned = /\b(seedance-2\.5-draft|draft_id|480p\s*小样|小样)\b/i.test(s)

  return {
    mentioned,
    canvasUrl: canvasMatch ? canvasMatch[0] : '',
    quoteTapies,
    awaitingConfirmation,
    renderDone,
    needsLogin,
    isDraftMentioned,
  }
}

export function buildHealthPayload(cfg, version = '0.1.0') {
  const region = getRegionInfo(cfg.region)
  const dirCount = Array.isArray(cfg.allowedUploadDirs) ? cfg.allowedUploadDirs.length : 0
  return {
    ok: true,
    name: 'TapNow Studio',
    shortLabel: '🎬 TapNow',
    version,
    statusText: `${region.id === 'cn' ? '国内站' : '国际站'} · ${cfg.browserMode} · ${dirCount} 个白名单目录`,
  }
}

export function buildPanelResponse(body = {}, cfg = {}) {
  const event = String(body?.event || 'task_completed')
  const lastOutput = String(body?.lastOutput || '')
  const sessionTitle = String(body?.sessionTitle || body?.project || '当前会话')
  const signals = extractTapNowSignals(lastOutput)
  const region = getRegionInfo(cfg.region)
  const styleLabel = cfg.preferredStyle === 'cinematic-cg' ? '暗黑写实 CG 电影风' : '日系高燃 Sakuga 动画风'

  // Never clutter unrelated coding turns on automatic task_completed hooks
  if (event === 'task_completed' && !signals.mentioned) {
    return { ok: true, panel: null }
  }

  // Case 1: Cost quote waiting for user approval
  if (signals.awaitingConfirmation) {
    const costLabel = signals.quoteTapies ? `${signals.quoteTapies} Tapies` : '报价待确认'
    return {
      ok: true,
      panel: {
        id: `tapnow_quote_${Date.now()}`,
        title: '🎬 TapNow 扣点确认',
        badge: costLabel,
        tone: 'warning',
        subtitle: region.id === 'cn' ? 'tapnow.media' : 'tapnow.ai',
        body: `AI 已完成素材绑定与官方精确估价（${costLabel}）。确认无误后点下方按钮即可提交渲染并自动盯进度。`,
        tags: [styleLabel, '安全计费护栏'],
        options: [
          {
            id: 'opt_confirm_run',
            label: '确认扣点并开跑',
            style: 'primary',
            kind: 'fill',
            text: '确认按这个精确点数开跑，提交渲染后自动轮询直到出片把画布链接发我。',
          },
          {
            id: 'opt_switch_draft',
            label: '改 480p 小样重估',
            style: 'default',
            kind: 'fill',
            text: '先别提交，帮我改用 seedance-2.5-draft 480p 小样重新估价给我确认。',
          },
          {
            id: 'opt_check_balance',
            label: '查当前余额',
            style: 'ghost',
            kind: 'fill',
            text: '帮我查一下当前 TapNow 剩余 Tapies 和画布列表。',
          },
        ],
      },
      notify: event === 'task_completed'
        ? {
            title: `🎬 TapNow 待确认 · ${sessionTitle}`,
            body: `精确估价 ${costLabel}，点开一键确认开跑`,
          }
        : undefined,
    }
  }

  // Case 2: Render completed
  if (signals.renderDone) {
    const options = []
    if (signals.isDraftMentioned) {
      options.push({
        id: 'opt_upgrade_1080p',
        label: '满意，升级 1080p 终版',
        style: 'primary',
        kind: 'fill',
        text: '这版 480p 小样效果满意，请直接用这个 draft_id 帮我估价并升级渲染为 1080p 终版。',
      })
    }
    options.push(
      {
        id: 'opt_next_segment',
        label: '同配置跑下一段',
        style: signals.isDraftMentioned ? 'default' : 'primary',
        kind: 'fill',
        text: '保持同样的角色设定图和风格，自动上传下一段白模视频并用官方接口精确估价给我确认。',
      },
      {
        id: 'opt_recheck_balance',
        label: '查剩余点数',
        style: 'ghost',
        kind: 'fill',
        text: '查一下现在剩余的 Tapies 点数。',
      },
    )
    if (signals.canvasUrl) {
      options.push({
        id: 'opt_copy_canvas',
        label: '复制画布链接',
        style: 'ghost',
        kind: 'copy',
        text: signals.canvasUrl,
      })
    }

    return {
      ok: true,
      panel: {
        id: `tapnow_done_${Date.now()}`,
        title: '🎬 TapNow 渲染完成',
        badge: '已出片',
        tone: 'success',
        subtitle: region.id === 'cn' ? 'tapnow.media' : 'tapnow.ai',
        body: signals.canvasUrl
          ? `视频已同步至你的 TapNow 画布：${signals.canvasUrl}`
          : '视频生成已完成并同步到你的 TapNow 画布，可直接升级高清或继续下一段。',
        tags: [styleLabel, '已同步画布'],
        options,
      },
      notify: event === 'task_completed'
        ? {
            title: `✅ TapNow 出片完成 · ${sessionTitle}`,
            body: signals.canvasUrl ? '点击打开查看结果或一键升级 1080p' : '点击查看渲染结果与下一步选项',
          }
        : undefined,
    }
  }

  // Case 3: Needs login / auth attention
  if (signals.needsLogin && event === 'task_completed') {
    return {
      ok: true,
      panel: {
        id: `tapnow_auth_${Date.now()}`,
        title: '🎬 TapNow 需要登录授权',
        badge: '待授权',
        tone: 'warning',
        subtitle: cfg.browserMode,
        body: '检测到 TapNow MCP 或隔离 Chrome 需要一次登录授权。完成授权后点下方按钮即可恢复任务。',
        tags: ['OAuth / Cookie'],
        options: [
          {
            id: 'opt_recheck_status',
            label: '我已登录，重新检查',
            style: 'primary',
            kind: 'fill',
            text: '我已经完成 TapNow 登录授权，请重新检查 tapnow_status 和余额并继续刚才的任务。',
          },
        ],
      },
    }
  }

  // Case 4: Manual trigger (or general TapNow status deck)
  const dirsText = Array.isArray(cfg.allowedUploadDirs) && cfg.allowedUploadDirs.length > 0
    ? cfg.allowedUploadDirs.join(' , ')
    : '未设置（将使用当前项目目录）'

  return {
    ok: true,
    panel: {
      id: `tapnow_deck_${Date.now()}`,
      title: '🎬 TapNow 制片快捷栏',
      badge: region.id === 'cn' ? '国内站' : '国际站',
      tone: 'info',
      subtitle: `默认风格：${styleLabel}`,
      body: `白名单上传目录：${dirsText}\n选择下方快捷操作，一键填入指令发送给当前在线电脑执行。`,
      tags: [`Chrome: ${cfg.browserMode}`, styleLabel],
      options: [
        {
          id: 'opt_audit_assets',
          label: '检查白模与设定图',
          style: 'primary',
          kind: 'fill',
          text: '请使用 tapnow-studio 技能检查当前项目的白模视频、人物设定图和场景设定图，列出可上传素材。',
        },
        {
          id: 'opt_quote_draft',
          label: '15s 小样自动上传并估价',
          style: 'default',
          kind: 'fill',
          text: `请自动上传当前项目的白模视频与设定图到 TapNow，按「${styleLabel}」用 seedance-2.5-draft（15s / 480p / 16:9 / 开音效）精确估价给我确认，先不要扣费提交。`,
        },
        {
          id: 'opt_balance',
          label: '查余额与画布',
          style: 'default',
          kind: 'fill',
          text: '帮我调用 TapNow MCP 检查连接状态、剩余 Tapies 点数以及最近的画布项目。',
        },
        {
          id: 'opt_toggle_style',
          label: cfg.preferredStyle === 'cinematic-cg' ? '切换为日系高燃风' : '切换为写实 CG 风',
          style: 'ghost',
          kind: 'callback',
          actionId: 'toggle_style',
        },
        {
          id: 'opt_add_dir',
          label: '添加允许上传目录',
          style: 'ghost',
          kind: 'callback',
          actionId: 'add_upload_dir',
          inputPlaceholder: '输入这台电脑上允许上传 MP4 的绝对目录路径…',
        },
      ],
    },
  }
}

export function handlePanelAction(body = {}, cfg = {}, saveFn) {
  const actionId = String(body?.actionId || '').trim()
  const inputText = String(body?.inputText || '').trim()

  if (actionId === 'toggle_style') {
    const nextStyle = cfg.preferredStyle === 'cinematic-cg' ? 'sakuga' : 'cinematic-cg'
    const updated = saveFn({ ...cfg, preferredStyle: nextStyle })
    const label = nextStyle === 'cinematic-cg' ? '暗黑写实 CG 电影风' : '日系高燃 Sakuga 动画风'
    return {
      ok: true,
      toast: `已切换默认风格：${label}`,
      panel: buildPanelResponse({ event: 'manual_trigger' }, updated).panel,
    }
  }

  if (actionId === 'set_region') {
    const nextRegion = normalizeRegion(inputText || (cfg.region === 'cn' ? 'global' : 'cn'))
    const updated = saveFn({ ...cfg, region: nextRegion })
    return {
      ok: true,
      toast: `已切换 TapNow 站点：${getRegionInfo(nextRegion).label}`,
      panel: buildPanelResponse({ event: 'manual_trigger' }, updated).panel,
    }
  }

  if (actionId === 'add_upload_dir') {
    if (!inputText) {
      return { ok: false, error: '请输入要加入白名单的目录路径' }
    }
    const norm = normalizeDirPath(inputText)
    if (isOverlyBroadDir(norm)) {
      return { ok: false, error: `拒绝过于宽泛的目录「${norm}」，请填写具体的素材/项目文件夹` }
    }
    const nextDirs = dedupeDirs([...(cfg.allowedUploadDirs || []), norm])
    const updated = saveFn({ ...cfg, allowedUploadDirs: nextDirs })
    return {
      ok: true,
      toast: `已加入白名单目录：${norm}`,
      panel: buildPanelResponse({ event: 'manual_trigger' }, updated).panel,
    }
  }

  return { ok: false, error: `未知动作：${actionId || '(empty)'}` }
}
