"""Runtime configuration. No secrets are stored or logged in Phase 1."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

APP_VERSION = "0.1.0"
PHASE = "1"
PARSE_RULE_VERSION = "rules-2026.11.27"

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_DIR = BACKEND_DIR.parent


@dataclass(frozen=True)
class Settings:
    host: str = "127.0.0.1"
    port: int = 8788
    data_dir: Path = field(default_factory=lambda: Path(
        os.environ.get("RESEARCHFLOW_DATA_DIR", str(PROJECT_DIR / "data"))
    ))
    zotero_plugin_dir: Path = field(default_factory=lambda: Path(
        os.environ.get(
            "RESEARCHFLOW_ZOTERO_PLUGIN_DIR",
            r"C:\Users\34137\AppData\Roaming\Zotero\Zotero\Profiles\mp75k5z1.default\extensions",
        )
    ))
    zotero_autoconfig: Path = field(default_factory=lambda: Path(
        os.environ.get("RESEARCHFLOW_ZOTERO_AUTOCONFIG", r"D:\software\zotero\defaults\pref\autoconfig.js")
    ))
    sentence_pair_port: int = 8765
    allowed_origins: tuple[str, ...] = (
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    )

    @property
    def db_path(self) -> Path:
        return self.data_dir / "researchflow.sqlite"

    @property
    def originals_dir(self) -> Path:
        return self.data_dir / "originals"


settings = Settings()
