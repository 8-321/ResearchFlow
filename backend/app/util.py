from __future__ import annotations

import json
import re
import uuid
from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Asia/Shanghai")
SENSITIVE_MARKERS = ("api_key", "apikey", "secret", "token", "password", "authorization")


def now_iso() -> str:
    return datetime.now(TZ).isoformat(timespec="seconds")


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:16]}"


def dumps(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=False)


def loads(value: Any, default: Any = None) -> Any:
    if value is None or value == "":
        return default
    if isinstance(value, (dict, list)):
        return value
    try:
        return json.loads(value)
    except (json.JSONDecodeError, TypeError):
        return default


SECRET_VALUE = re.compile(
    r"(?i)\b(api[_-]?key|apikey|secret|token|password|authorization)\b(\s*[:=]\s*)([^\s,;\"'\\)\]]+)"
)


def redact(value: Any) -> Any:
    """Remove anything that looks like a credential before it reaches the audit log."""

    if isinstance(value, str):
        return SECRET_VALUE.sub(lambda match: match.group(1) + match.group(2) + "[redacted]", value)
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for key, item in value.items():
            if any(marker in str(key).lower() for marker in SENSITIVE_MARKERS):
                cleaned[key] = "[redacted]"
            else:
                cleaned[key] = redact(item)
        return cleaned
    if isinstance(value, list):
        return [redact(item) for item in value]
    return value
