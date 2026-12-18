# tapnow-remote

**Cross-platform, standalone open-source TapNow Studio plugin** for **Antigravity, Claude Code, and OpenAI Codex**, designed to pair cleanly with **[PocketAgents](https://github.com/oscarka/pocketagents)** with zero coupling to the PocketAgents core repository.

[中文文档](./README.zh-CN.md)

---

## Why This Exists

- **Automated local MP4 + design sheet uploads**: TapNow's general MCP endpoint currently exposes `upload_image` but not `upload_media`. This plugin bundles TapNow's official remote MCP alongside a cross-platform launcher for Google's official `chrome-devtools-mcp` so local reference videos upload straight to TapNow Library automatically.
- **Isolated Chrome profile by default**: Uses a dedicated browser directory (`~/.tapnow-remote/chrome-profile`) signed in *only* to TapNow — never touches your daily Chrome tabs, Gmail, or passwords, and never requires enabling `chrome://inspect/#remote-debugging` on new machines.
- **Zero hardcoded machine paths**: Automatically resolves `node`, `npx`, and Chrome across macOS, Windows, and Linux, and scopes file access strictly to user-approved `--workspace` folders (blocking `/` and `~`).
- **Strict Tapies cost guardrails**: Bundled `skills/tapnow-studio/SKILL.md` requires `estimate_generation_cost` with real `video_ids` + `image_ids` and explicit user confirmation before any paid render.
- **Optional PocketAgents v1.1 mobile control panel**: Zero-dependency HTTP server (`tapnow-remote panel`) adds one-tap TapNow confirmation, 1080p draft upgrade, and completion push notifications to PocketAgents mobile chats.

---

## Quick Start (Phone One-Tap or Any Mac / Windows / Linux Machine)

### 0. Recommended: Install Directly from Your Phone in PocketAgents

1. Open **PocketAgents → Settings → Extensions → ➕ Install from GitHub**.
2. Paste `https://github.com/oscarka/tapnow-remote` and run the zero-trust security preview.
3. Confirm the pinned commit SHA — PocketAgents automatically installs:
   - The **TapNow Studio interactive mobile drawer** (live Tapies balance vs. cost comparison, model/resolution/duration/audio selectors, reference asset picker, mobile photo & MP4 upload);
   - The **computer-side companion components** (TapNow skills, official remote MCP, and the isolated Chrome local MP4 uploader).
4. Future updates: tap **↻ Check Updates** in PocketAgents Settings to preview & upgrade both mobile UI and host components atomically.

### 1. Or Run the Cross-Platform CLI Setup Wizard

```bash
npx github:oscarka/tapnow-remote setup
```

### 2. Install as a Native AI Plugin

- **Antigravity**:
  ```bash
  git clone --depth 1 https://github.com/oscarka/tapnow-remote ~/.gemini/config/plugins/tapnow
  node ~/.gemini/config/plugins/tapnow/scripts/cli.mjs setup
  ```
  Then open **Plugins → Installed → TapNow Studio** and click **Authenticate** once.

- **Claude Code**:
  ```text
  /plugin marketplace add oscarka/tapnow-remote
  /plugin install tapnow-remote@tapnow-remote
  ```

- **OpenAI Codex**:
  Add `oscarka/tapnow-remote` under `/plugins`.

### 3. Optional: Attach Mobile Quick Controls to PocketAgents

```bash
npx github:oscarka/tapnow-remote panel --port 8791
```

In PocketAgents **Settings → External Plugins**, add `http://127.0.0.1:8791`, set your allowed workspaces, and toggle it on.

---

## CLI Reference

```bash
tapnow-remote setup                 # Interactive setup (supports --yes --region global|cn --dir <path>)
tapnow-remote login                 # Launch isolated Chrome profile for one-time TapNow web login
tapnow-remote allow-dir <path>      # Add a project folder to the upload allowlist
tapnow-remote remove-dir <path>     # Remove a folder from the upload allowlist
tapnow-remote status                # Inspect current config and resolved runtime binaries
tapnow-remote doctor                # Run read-only environment and TapNow connectivity checks
tapnow-remote panel                 # Start the optional PocketAgents v1.1 panel HTTP server
```

## Verification

```bash
npm test
agy plugin validate --strict .
```

## License

MIT
