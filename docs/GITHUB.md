# GitHub 部署说明

**仓库：** https://github.com/8-321/ResearchFlow（private）  
**默认分支：** `main`  
**首次提交：** 2026-11-27 Phase 1 骨架  
**CI：** GitHub Actions `CI`，后端 pytest + 前端 vitest/build。

## 1. 为什么是私有仓库

Phase 0/1 证据包含本机路径、Zotero 插件审计、个人目录结构与研究主题；默认不公开。需要公开时先审查 `phase0/`、`docs/`、`evidence/` 中的个人信息与第三方文档快照。

## 2. 克隆与启动

```powershell
git clone https://github.com/8-321/ResearchFlow.git
cd ResearchFlow

# 后端
cd backend
uv venv --python 3.12
uv sync --group dev
cd ..

# 前端（dist 不入库，必须构建一次）
cd app
pnpm install
pnpm build
cd ..

powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

打开 http://127.0.0.1:8788/。

> 仓库不提交：`backend/.venv`、`app/node_modules`、`app/dist`、`data/*.sqlite`、`logs/*`。  
> 仓库提交：源码、文档、Phase 0 证据、Phase 1 截图与 `MANIFEST.json`。

## 3. CI

`.github/workflows/ci.yml` 两个 job：

- **Backend tests**：Python 3.12，安装固定版本依赖，`python -m pytest`（30 个）。
- **Frontend tests + build**：Node 24 + pnpm 12.5.1，`pnpm install --frozen-lockfile`、`pnpm test`（11 个）、`pnpm build`。

查看：https://github.com/8-321/ResearchFlow/actions

## 4. 为什么不能直接上 GitHub Pages

ResearchFlow 不是纯静态站：

- 后端是 FastAPI + SQLite，需要本地进程与文件系统；
- Zotero 合规预检要读本机插件目录/端口；
- Phase 2 以后要调用来源 API、下载/校验全文、写 Zotero。

GitHub Pages 只能托管静态 HTML/JS/CSS，无法运行后端与 SQLite。要公网演示，只能另做“只读前端 + 假数据”的演示站，且不能暴露真实文献/本地路径；Phase 1 不做。

## 5. 发布与回滚

- 标签：`v0.1.0-phase1`。
- 回滚：`git checkout v0.1.0-phase1`；本地数据在 `data/researchflow.sqlite`，不在仓库内。
- 更新：`git pull --ff-only` 后重新 `pnpm build`；后端依赖变更时重跑 `uv sync --group dev`。

## 6. 安全检查

- 仓库内无 GitHub token、API key、密码；`gh` 凭据在 Windows 凭据管理器。
- `.gitignore` 已排除 `.env`、`*.key`、`*.pem`、`credentials*`、SQLite、日志、虚拟环境与依赖。
- 如误提交凭据：立即在 GitHub 撤销/轮换，并用 `git filter-repo` 清理历史；不要只删文件。
