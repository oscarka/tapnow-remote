---
name: tapnow-studio
description: End-to-end TapNow Creative OS workflow across Antigravity, Claude Code, Codex, and PocketAgents. Use when checking TapNow credits/canvases, auditing local clay animatics and design sheets, automatically uploading local images or MP4 reference videos to TapNow, estimating Tapies costs, generating images/videos/audio with Seedance/Kling/Wan/MiniMax, or upgrading approved drafts to 1080p/4K finals.
---

# TapNow Studio Workflow

Operate TapNow Creative OS end-to-end with **zero manual dragging**, **strict Tapies budget guardrails**, and **cross-platform portability** (works locally and remotely via PocketAgents).

---

## 1. Tool Routing (Always Follow This Priority)

1. **Official TapNow MCP (`tapnow_api`, `tapnow-api`, or `tapnow`) — Primary for everything it supports:**
   - Read-only checks: `tapnow_status`, `get_tapies_balance`, `list_visual_projects`, `list_models`, `find_library_folders`, `find_library_assets`.
   - Local image upload (`png`, `jpg`, `webp`, `gif`, `bmp`): ALWAYS use `upload_image(local_file=...)` (2-step resumable PUT, free, no browser needed).
   - Local video/audio upload (`mp4`, `mov`, `wav`, `mp3`): First check if `upload_media` is available in the active TapNow MCP toolset. If present, use `upload_media`. If NOT present (current general gateway only exposes `upload_image`), use Step 3 below.
   - Cost quote & production: `estimate_generation_cost`, `create_image`, `create_video`, `create_audio`, `dub_video`, `get_production_result`.

2. **Isolated Chrome Uploader MCP (`tapnow_web` or `tapnow-web`) — ONLY for local MP4/audio uploads missing from TapNow MCP:**
   - Runs Google's official `chrome-devtools-mcp` in an isolated Chrome profile (`~/.tapnow-remote/chrome-profile`) scoped strictly to user-approved `--workspace` directories.
   - Never ask the user to upload private assets to public third-party file hosts.

---

## 2. Pre-Flight Asset Audit (Before Uploading)

When the user asks to inspect or render a local project (e.g. Blender clay animatics + character/environment design sheets):
1. Visually inspect the character sheets, boss/prop sheets, environment sheets, and clay contact sheets / keyframes.
2. Flag concrete consistency pitfalls before generating:
   - Solid clay VFX geometry (thick white shockwave rings, solid impact sticks, flat slash planes) → explicitly instruct the prompt to convert them into volumetric sparks, plasma trails, energy waves, or hand-drawn anime impact frames (never solid white tubes).
   - Minor mismatches between scale reference figures and standalone hero sheets (e.g. an unintended skirt/prop) → explicitly lock identity to the standalone hero sheet.
   - Dark/empty clay skies → always bind the environment sheet to supply depth, atmosphere, and lighting.

---

## 3. Automated Local MP4 Upload Procedure (Fallback When `upload_media` Is Unavailable)

1. Check TapNow Library first with `find_library_assets(query=<filename>, types=["video"])` to avoid duplicate uploads.
2. If not already in Library, use `tapnow_web` (or `tapnow-web`):
   - `list_pages` → select an existing `app.tapnow.ai` (or `app.tapnow.media`) tab, or open one with `new_page` (`https://app.tapnow.ai/canvas/projects` or the active canvas `project_url`).
   - `take_snapshot`: if redirected to `/auth-login`, **STOP and tell the user** to run `tapnow-remote login` once in their terminal to sign in to the isolated Chrome profile (never guess credentials or bypass CAPTCHAs).
   - Open the **Library (素材库) → Assets (资产) → Private (我的文件夹) → `Others`** folder and open the **More Actions (`更多操作`)** menu showing **`上传` / `Upload`**.
   - Call `upload_file` on the **`上传`** menuitem (or `<input type="file">`) with the exact local MP4 path.
   - Wait until the transfer panel reports **已完成 / Completed** and the video appears in `Others`.
3. Immediately call TapNow MCP `find_library_assets(folder_id=<Others_folder_id>, scope="private")` to obtain the canonical `file/<asset_id>` reference.

---

## 4. Model Selection & Mandatory Cost Confirmation

1. Before calling any generation tool, call `list_models(model=<name>)` to verify exact supported modes, durations, resolutions, and prompting format.
2. Only recommend models available to the user's actual plan tier (do not pitch invited-team-only models unless explicitly requested).
   - **Recommended reference-video models (Pro accounts)**:
     - `seedance-2.5-draft` (`reference`, 480p, 4–30s, audio included) — best for low-cost draft iteration; once approved, upgrade the exact draft to `1080p` or `4k` via `create_video(draft_id=..., project_id=..., resolution="1080p")` without regenerating from scratch.
     - `seedance-2.5` (`edit`, 480p/720p/1080p/4k, auto-keeps input video length & aspect ratio) — best for strict frame-accurate clay-to-final redraw.
     - `kling-4.0-preview` (`reference`, 720p/1080p, 3–30s, no audio flag) — strong cinematic comparison model.
3. **MANDATORY BILLING GUARDRAIL**:
   - Always call `estimate_generation_cost` with the **final exact arguments** (including real `video_ids`, `image_ids`, `project_id`, `model`, `resolution`, `duration`, `generate_audio`).
   - Report the exact `estimated_tapies` alongside the user's current `spendable_tapies`.
   - **NEVER call `create_video` (or any paid video render) before the user explicitly confirms the quoted cost.**

---

## 5. Prompting Standards for Reference Videos

For `seedance-2.5` / `seedance-2.5-draft`, ALWAYS structure the prompt with:
1. **`Reference roles:`** first — explicitly bind `{{Video 1}}` (camera, cuts, blocking, trajectories, hit-stop timing), `{{Image 1}}` (hero identity), `{{Image 2}}` (boss/co-star identity), `{{Image 3}}` (environment & atmosphere), plus explicit **Style & VFX transformation** and **Audio** notes.
2. **`Timeline:`** second — contiguous timecode blocks starting at `【0:00-...】` and ending exactly at the video duration (e.g. `【0:11-0:15】`), matching the animatic's real shot cuts.

---

## 6. Submission, Polling & Delivery

1. After explicit user approval, submit `create_video`.
2. Immediately share `project_url` so the user can inspect the TapNow canvas live.
3. Poll `get_production_result(node_ids=..., project_id=..., wait_seconds=45)` until every node reaches `done` or `failed`.
4. Follow `next_action` strictly: never resubmit items unless explicitly marked safe to resubmit (resubmitting charges again).
5. Upon completion, report final status, canvas link, and—if rendered with `seedance-2.5-draft`—offer one-command upgrade to `1080p` or `4k` using `draft_id`.
