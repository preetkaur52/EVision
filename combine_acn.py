
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CACHE_DIR = ROOT / "data" / "raw" / "acn_api_cache" / "caltech"
OUTPUT_DIR = ROOT / "data" / "raw"

all_sessions = []

files = sorted(CACHE_DIR.glob("page_*.json"))

for file in files:
    with open(file, "r", encoding="utf-8") as f:
        data = json.load(f)

    sessions = data.get("_items", [])
    all_sessions.extend(sessions)

output = {
    "_meta": {
        "site": "caltech",
        "pages_combined": len(files),
        "downloaded_sessions": len(all_sessions)
    },
    "_items": all_sessions
}

output_file = OUTPUT_DIR / "caltech_api_sessions_partial.json"

with open(output_file, "w", encoding="utf-8") as f:
    json.dump(output, f, ensure_ascii=False, indent=2)

print("Pages combined:", len(files))
print("Total sessions:", len(all_sessions))
print("Output file:", output_file)
