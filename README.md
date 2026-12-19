# pocketagents-plugin-tapnow (TapNow Studio)

**Official [PocketAgents](https://github.com/oscarka/pocketagents) Creative & Media plugin for TapNow Studio** — also compatible with **Antigravity, Claude Code, and OpenAI Codex**, with zero coupling to the PocketAgents core repository.

> **Category**: 🎨 Creative & Media · **Plugin ID**: `tapnow` · **Mobile Display Name**: `TapNow Studio`  
> [中文文档](./README.zh-CN.md)

---

## Why This Exists

- **Automated local MP4 + design sheet uploads**: TapNow's general MCP endpoint currently exposes `upload_image` but not `upload_media`. This plugin bundles TapNow's official remote MCP alongside a cross-platform launcher for Google's official `chrome-devtools-mcp` so local reference videos upload straight to TapNow Library automatically.
- **Isolated Chrome profile by default**: Uses a dedicated browser directory (`~/.tapnow-remote/chrome-profile`) signed in *only* to TapNow — never touches your daily Chrome tabs, Gmail, or passwords, and never requires enabling `chrome://inspect/#remote-debugging` on new machines.
- **Zero hardcoded machine paths**: Automatically resolves `node`, `npx`, and Chrome across macOS, Windows, and Linux, and scopes file access strictly to user-approved `--workspace` folders (blocking `/` and `~`).
- **Strict Tapies cost guardrails**: Bundled `skills/tapnow-studio/SKILL.md` requires `estimate_generation_cost` with real `video_ids` + `image_ids` and explicit user confirmation before any paid render.
- **Native PocketAgents Studio Drawer**: Unlocks real-time Tapies balance vs. cost comparison, model/resolution/duration/audio selectors, reference asset picker, mobile photo & MP4 upload, and 1-tap multi-computer sync directly inside PocketAgents.

---

## Quick Start (Phone One-Tap or Any Mac / Windows / Linux Machine)

### 0. Recommended: Install Directly from Your Phone in PocketAgents

1. Open **PocketAgents → Settings → Extensions → ➕ Install from GitHub**.
2. Paste `https://github.com/oscarka/pocketagents-plugin-tapnow` and run the zero-trust security preview.
3. Confirm the pinned commit SHA — PocketAgents automatically installs:
   - The **TapNow Studio interactive mobile drawer** (live Tapies balance vs. cost comparison, model/resolution/duration/audio selectors, reference asset picker, mobile photo & MP4 upload);
   - The **computer-side companion components** (TapNow skills, official remote MCP, and the isolated Chrome local MP4 uploader).
4. Sync to other computers: open **Settings → Extensions** and tap **⚡ Sync** on any other online computer row inside the `TapNow Studio` card.
5. Future updates: tap **↻ Check Updates** to preview & upgrade both mobile UI and host components atomically.

### 1. Or Run the Cross-Platform CLI Setup Wizard

```bash
npx github:oscarka/pocketagents-plugin-tapnow setup
```

### 2. Install as a Native AI Plugin

- **Antigravity**:
  ```bash
  git clone --depth 1 https://github.com/oscarka/pocketagents-plugin-tapnow ~/.gemini/config/plugins/tapnow
  node ~/.gemini/config/plugins/tapnow/scripts/cli.mjs setup
  ```
  Then open **Plugins → Installed → TapNow Studio** and click **Authenticate** once.

- **Claude Code**:
  ```text
  /plugin marketplace add oscarka/pocketagents-plugin-tapnow
  /plugin install pocketagents-plugin-tapnow@pocketagents-plugin-tapnow
  ```

- **OpenAI Codex**:
  Add `oscarka/pocketagents-plugin-tapnow` under `/plugins`.

### 3. Optional: Attach Mobile Quick Controls to PocketAgents

```bash
npx github:oscarka/pocketagents-plugin-tapnow panel --port 8791
```

In PocketAgents **Settings → Extensions → External HTTP Plugins**, add `http://127.0.0.1:8791`, set your allowed workspaces, and toggle it on.

---

## CLI Reference

```bash
pocketagents-plugin-tapnow setup                 # Interactive setup (supports --yes --region global|cn --dir <path>)
pocketagents-plugin-tapnow login                 # Launch isolated Chrome profile for one-time TapNow web login
pocketagents-plugin-tapnow allow-dir <path>      # Add a project folder to the upload allowlist
pocketagents-plugin-tapnow remove-dir <path>     # Remove a folder from the upload allowlist
pocketagents-plugin-tapnow status                # Inspect current config and resolved runtime binaries
pocketagents-plugin-tapnow doctor                # Run read-only environment and TapNow connectivity checks
pocketagents-plugin-tapnow panel                 # Start the optional PocketAgents v1.1 panel HTTP server
```

*(The legacy `tapnow-remote` command alias remains supported for backward compatibility.)*

## Verification

```bash
npm test
agy plugin validate --strict .
```

## License

MIT
