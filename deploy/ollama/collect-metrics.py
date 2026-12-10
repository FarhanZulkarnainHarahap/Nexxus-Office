#!/usr/bin/env python3
"""Collect bounded, non-secret Ollama host metrics as JSON."""

from __future__ import annotations

import json
import os
import shutil
import time
import urllib.request
from pathlib import Path

BASE_URL = "http://127.0.0.1:11434"
OUTPUT = Path(os.environ.get("OLLAMA_METRICS_OUTPUT", "/opt/nexxus/metrics/ollama/current.json"))


def get_json(path: str) -> dict:
    with urllib.request.urlopen(f"{BASE_URL}{path}", timeout=10) as response:
        return json.load(response)


def memory() -> dict[str, int]:
    values: dict[str, int] = {}
    with open("/proc/meminfo", encoding="utf-8") as handle:
        for line in handle:
            key, raw = line.split(":", 1)
            if key in {"MemTotal", "MemAvailable", "SwapTotal", "SwapFree"}:
                values[key] = int(raw.strip().split()[0]) * 1024
    return {
        "total_bytes": values["MemTotal"],
        "available_bytes": values["MemAvailable"],
        "swap_total_bytes": values["SwapTotal"],
        "swap_used_bytes": values["SwapTotal"] - values["SwapFree"],
    }


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    tags = get_json("/api/tags").get("models", [])
    loaded = get_json("/api/ps").get("models", [])
    disk = shutil.disk_usage("/opt/nexxus")
    result = {
        "schema_version": 1,
        "collected_at_unix": int(time.time()),
        "hostname": os.uname().nodename,
        "service": {"healthy": True, "base_url": "loopback"},
        "models": [
            {
                "name": model.get("name"),
                "size_bytes": model.get("size"),
                "digest": model.get("digest"),
                "parameter_size": model.get("details", {}).get("parameter_size"),
                "quantization": model.get("details", {}).get("quantization_level"),
                "capabilities": model.get("capabilities", []),
            }
            for model in tags
        ],
        "loaded_models": [
            {
                "name": model.get("name"),
                "size_bytes": model.get("size"),
                "context_length": model.get("context_length"),
                "expires_at": model.get("expires_at"),
            }
            for model in loaded
        ],
        "memory": memory(),
        "storage": {
            "total_bytes": disk.total,
            "used_bytes": disk.used,
            "free_bytes": disk.free,
        },
        "load_average": list(os.getloadavg()),
    }
    temporary = OUTPUT.with_suffix(".tmp")
    temporary.write_text(json.dumps(result, separators=(",", ":")), encoding="utf-8")
    temporary.chmod(0o640)
    temporary.replace(OUTPUT)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
