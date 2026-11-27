"""Read-only compliance preflight.

It looks at the Zotero plugin folder and a local port. It never modifies Zotero,
never opens a Zotero database, and never sends data to a third party.
"""

from __future__ import annotations

import socket

from ..config import settings
from ..util import now_iso


def _port_listening(host: str, port: int, timeout: float = 0.25) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def run_preflight() -> dict:
    items: list[dict] = []
    plugin_dir = settings.zotero_plugin_dir
    plugins: list[str] = []
    if plugin_dir.is_dir():
        plugins = sorted(path.name for path in plugin_dir.glob("*.xpi"))
    scihub = [name for name in plugins if "scihub" in name.lower()]
    items.append({
        "id": "zotero.scihub",
        "title": "Sci-Hub 插件",
        "status": "present" if scihub else "absent",
        "severity": "p0" if scihub else "ok",
        "detail": (
            f"检测到 {len(scihub)} 个 Sci-Hub 插件文件：{', '.join(scihub)}。该插件违反 PRD 的合法获取原则，ResearchFlow 不会调用它。"
            if scihub else "未检测到 Sci-Hub 插件文件。"
        ),
        "action": "建议在 Zotero 中停用并移除；ResearchFlow 侧已硬性排除，不会调用。",
        "evidence": str(plugin_dir),
    })
    autoconfig = settings.zotero_autoconfig
    items.append({
        "id": "zotero.autoconfig",
        "title": "Zotero 自定义注入",
        "status": "present" if autoconfig.is_file() else "absent",
        "severity": "p1" if autoconfig.is_file() else "ok",
        "detail": (
            "检测到 autoconfig.js 注入，可能在 Zotero 启动时执行批注/笔记脚本；不在插件清单内。"
            if autoconfig.is_file() else "未检测到自定义 autoconfig 注入。"
        ),
        "action": "保持只读观察；ResearchFlow 不依赖该注入，也不会修改它。",
        "evidence": str(autoconfig),
    })
    listening = _port_listening("127.0.0.1", settings.sentence_pair_port)
    items.append({
        "id": "local.sentence_pair",
        "title": "本地 8765 翻译服务",
        "status": "listening" if listening else "not_listening",
        "severity": "p1" if listening else "ok",
        "detail": (
            f"127.0.0.1:{settings.sentence_pair_port} 正在监听；该服务会调用 Google Translate / MyMemory。"
            if listening else f"127.0.0.1:{settings.sentence_pair_port} 未监听。"
        ),
        "action": "Phase 1 不接入、不调用；后续如使用需单独授权并明确数据出境边界。",
        "evidence": f"127.0.0.1:{settings.sentence_pair_port}",
    })
    blocking = bool(scihub)
    return {
        "checked_at": now_iso(),
        "mode": "read_only",
        "blocking": blocking,
        "items": items,
        "plugin_count": len(plugins),
        "connectors_enabled": False,
        "note": "预检只读：未修改 Zotero、未读取条目内容、未调用任何第三方服务。",
    }
