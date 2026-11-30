# Branchcraft

**Real Git. A visual workspace. Tools your AI can use.**

Branchcraft turns branches, commits and Git operations into a small local web app. Explore a repository as connected nodes, inspect changes, and choose your next move without memorizing commands. Use the same Git engine from an AI client through MCP.

[Try the online explorer](https://branchcraft-rho.vercel.app/) · [Download v0.3.0](https://github.com/RaghavSharma006/branchcraft/releases/tag/v0.3.0) · [AI client setup](integrations/README.md)

> **Alpha:** core workflows are tested, but this is not a replacement for backups. The CLI and local web server have no npm runtime dependencies; the optional Windows desktop wrapper uses Electron and bundles Node.js. Git is required.

## What you can do

- **See your history:** interactive commit graph, branch labels, hover details and complete local diffs.
- **Work with real Git:** selected-file commits, branches, switching, merging, rebasing, cherry-pick, revert, tags and stash.
- **Recover and investigate:** reflog browsing, recovery branches, linear commit squash and bisect.
- **Browse GitHub without cloning:** paste a public repository URL to explore its branches, commits and patches.
- **Connect GitHub locally:** repository browsing, cloning, pull requests and CI status with your existing credentials.
- **Use an AI client:** portable MCP tools and an optional agent skill for Codex, Claude Code, Cursor or another local stdio MCP client.

## Inspect your project files

- **Local app:** open a Git repository and choose **Files & folders** in the sidebar. Browse the current working directory, choose another branch or commit in the Snapshot menu, or select a commit in the graph and click **Browse snapshot**. Inspecting another version does not check it out or change your working files. Modified working files can be opened in the diff viewer.
- **Online explorer:** open a GitHub repository, then choose **Files & folders** next to Commit history. Change the branch in the branch selector or open a historical commit with **Browse this snapshot**. Private repositories require a connected GitHub account in the local application.

Text previews have line numbers and a copy action. They are limited to 128 KiB and never execute repository code. Local browsing includes tracked and non-ignored working paths and excludes Git internals, selected sensitive/generated paths and symbolic links. Large and binary files are identified without displaying their contents. Directory listings are capped at 1,000 entries; GitHub API limits apply online.

## Choose your workspace

| | Local app | Hosted explorer |
|---|---|---|
| Opens | Git repositories on your computer | GitHub repositories through the API |
| Changes files | Yes, through explicit Git actions | No; browsing only |
| Works offline | Local history, diffs and Git operations | No |
| Needs a clone | Yes, or an existing local repository | No |
| GitHub account | Optional for local work | Not needed for public browsing |

The hosted website cannot access your local files. For local work, keep the Branchcraft process running and open **http://127.0.0.1:4317/**. Fetch, pull, push and GitHub API requests need a network connection.

## Quick start

### Use an editor sidebar

Download `branchcraft-0.3.0.vsix` from [Releases](https://github.com/RaghavSharma006/branchcraft/releases/tag/v0.3.0). In VS Code or Cursor, choose **Extensions → Install from VSIX**. Open your local project, click the Branchcraft branch icon, then the folder button. The adjacent preview button opens the graph in a full editor tab.

The extension includes the built GUI and server. Install Node.js 20+ and Git once; no source build is needed. This initial adapter supports trusted local folders. See [editor setup](extensions/vscode/README.md).

### Download the built tool

Install Node.js 20+ and Git, then download `branchcraft-0.3.0.tgz` from [Releases](https://github.com/RaghavSharma006/branchcraft/releases).

```sh
npm install -g ./branchcraft-0.3.0.tgz
branchcraft /absolute/path/to/your/repository --open
```

On Windows, quote paths containing spaces:

```powershell
branchcraft "C:\Projects\My App"
```

`--open` launches your browser. Use `branchcraft --welcome --open` to choose a project in the GUI. Use **Change project** to open a different repository. The local link may contain a session credential; do not share it. On Windows, an extracted built archive also includes **Start Branchcraft.cmd** for double-click launching.

```sh
branchcraft /path/to/repo --port 4318
branchcraft --help
```

The package is distributed as a release archive; it is **not published to the npm registry**. Installing the archive adds the `branchcraft` command without downloading runtime dependencies.

### Build from source

Use Node.js **22.12+** and Git for development:

```sh
git clone https://github.com/RaghavSharma006/branchcraft.git
cd branchcraft
npm ci
npm run build
node bin/branchcraft.mjs /absolute/path/to/your/repository
```

`npm run dev` runs the Vite frontend. Use the built local server above to work with real Git; the standalone development frontend is not a substitute for its authenticated backend.

## Connect your AI client

Generate configuration for the repository the agent should use:

```sh
branchcraft --connect codex /path/to/repo
branchcraft --connect claude /path/to/repo
branchcraft --connect cursor /path/to/repo
branchcraft --connect generic /path/to/repo
```

These commands print settings without editing existing configuration. Merge the result into your client's MCP settings, then reconnect the client. See the [setup guide](integrations/README.md) for file locations and the optional [Branchcraft skill](skills/branchcraft/SKILL.md).

| Tool | Purpose |
|---|---|
| `git_status` | Repository path, branches, commits, working changes and active operation |
| `git_diff` | A selected commit or working-file diff |
| `git_recovery` | Recent reflog entries |
| `git_action` | An explicit Git operation with a fresh `expectedHead` |

MCP runs over local stdio and is fixed to its launch repository. Changing projects in the GUI does not retarget it. The AI client's permission settings govern tool calls; the skill does not grant blanket mutation or publishing permission.

The supplied skill tells agents to apply requested local changes and obtain explicit confirmation before pushing or rewriting history. This is agent guidance, not a server-enforced approval dialog. MCP provides tools in Codex and Claude Code; the graphical sidebar is supplied by the VS Code/Cursor extension.

## GitHub access

Public online browsing requires no login and is subject to GitHub API rate limits. Branches, commits and changed files load in pages. GitHub may omit large or binary patches and limits a commit file listing to 3,000 files.

For authenticated features in the local GUI, use an existing GitHub CLI login, `GH_TOKEN` / `GITHUB_TOKEN`, or a token entered in the app. Entered tokens stay in server memory and are cleared on restart. They are not shared with the separate MCP process. MCP remote operations use that process's configured Git credentials. Browser OAuth and GitHub Enterprise are not implemented.

## Development and verification

```sh
npm ci
npm run build
npm test
npm run verify:package
```

The tests exercise real Git in temporary repositories, HTTP project selection, remote branch classification, commit details, GitHub API handling with mocks, online graph relationships, MCP negotiation and stale-action rejection. Package verification installs the archive in an isolated directory and starts its MCP server. CI runs on Windows and Linux with Node.js 22 and 24.

GitHub authentication and full sessions in every AI client cannot be proved by mocked or protocol-level tests. See [verification scope](integrations/VERIFICATION.md) for what has and has not been checked.

## Design and current limits

The React interface is bundled with Vite. The backend uses Node's standard library and invokes installed Git directly with argument arrays. HTTP binds to loopback, checks Host/Origin and requires a per-process token for API requests. MCP shares the Git implementation and serializes its requests.

- Local history is bounded to 180 commits; the recent list shows up to 40.
- Operation animations show intent, not a computed prediction of conflicts.
- Rebase and squash rewrite history. Squash supports recent linear unpublished commits and creates a backup branch.
- Individual processes serialize actions, but there is no cross-process lock against another editor or Git client.
- No arbitrary shell-command tool, force-push UI, marketplace plugin is included.
- Tested locally on Windows; the CI matrix checks the supported Node versions on Windows and Linux. macOS has not been verified.

Bug reports should include the operation, Git/Node versions and a reproducible example. Remove tokens, private URLs and file contents before sharing logs.

## 0.4.0 desktop preview

The Windows x64 NSIS installer opens the local Git workspace in a dedicated desktop window. Node.js is bundled; Git for Windows is required. Builds are unsigned previews. The Desktop and IDE preview workflow packages the setup EXE, VSIX and CLI archive. CI build artifacts are not automatically promoted to a stable release.

### Project dependency map and agent integration

Use **Project map** in a local repository to inspect bounded file links (relative JS/TS import/require heuristics, not a semantic call graph). The map does not upload source files. Use **Connect AI agent** to generate or explicitly install project-scoped MCP config for Codex, Claude Code, Cursor or Antigravity. MCP defaults to read-only. Optional local writes permit ordinary local branch/commit/merge/stash actions, not pushing or rewriting history. The VSIX supplies editor buttons in compatible VS Code hosts; standalone Codex and Claude apps use MCP rather than an injected editor sidebar. `git_open_workspace` launches the local visual workspace on explicit request.
