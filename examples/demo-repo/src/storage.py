import json
from pathlib import Path


SNAPSHOT_DIR = Path(".snapshots")


async def save_snapshot(name, report):
    if not name.strip():
        raise ValueError("snapshot name is required")

    SNAPSHOT_DIR.mkdir(exist_ok=True)
    target = SNAPSHOT_DIR / f"{name}.json"

    payload = {
        "name": name,
        "files": report.get("files", []),
        "summary": report.get("summary", {}),
    }

    target.write_text(json.dumps(payload, indent=2), encoding="utf8")
    return str(target)
