
import os
import json
import time
import requests
from pathlib import Path
from urllib.parse import urljoin
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
RAW_DIR = ROOT / "data" / "raw"
CACHE_DIR = RAW_DIR / "acn_api_cache"

load_dotenv(ROOT / ".env")
TOKEN = os.getenv("ACN_API_TOKEN")

if not TOKEN:
    raise RuntimeError("ACN_API_TOKEN not found in .env")

BASE_URL = "https://ev.caltech.edu/api/v1/"
SITES = ["caltech", "jpl", "office001"]

session = requests.Session()
session.auth = (TOKEN, "")
session.headers.update({"Accept": "application/json"})

def save_json(path, data):
    """Save safely using a temporary file."""
    temp_path = path.with_suffix(".tmp")
    with open(temp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    temp_path.replace(path)

def fetch_page(url):
    """Retry temporary server and network failures."""
    for attempt in range(1, 7):
        try:
            response = session.get(url, timeout=(20, 120))

            if response.status_code == 401:
                raise RuntimeError(
                    "Authentication failed. Check your API token."
                )

            if response.status_code in (429, 500, 502, 503, 504):
                raise requests.HTTPError(
                    f"Temporary server error: {response.status_code}",
                    response=response
                )

            response.raise_for_status()
            return response.json()

        except RuntimeError:
            raise

        except (requests.RequestException, ValueError) as error:
            if attempt == 6:
                raise RuntimeError(
                    f"Request failed after 6 attempts: {error}"
                )

            wait = min(10 * attempt, 60)
            print(f"Request failed: {error}")
            print(f"Retrying in {wait} seconds ({attempt}/6)...")
            time.sleep(wait)

def download_site(site):
    print(f"\n========== {site.upper()} ==========")

    site_cache = CACHE_DIR / site
    site_cache.mkdir(parents=True, exist_ok=True)

    all_sessions = []
    page = 1
    url = urljoin(BASE_URL, f"sessions/{site}")
    expected_total = None

    while url:
        page_file = site_cache / f"page_{page:06d}.json"

        if page_file.exists():
            with open(page_file, "r", encoding="utf-8") as f:
                result = json.load(f)
            print(f"Page {page}: loaded from saved checkpoint")

        else:
            print(f"Downloading page {page}...")

            result = fetch_page(url)

            if not isinstance(result.get("_items"), list):
                raise RuntimeError(
                    f"Unexpected response on {site}, page {page}"
                )

            save_json(page_file, result)
            print(
                f"Page {page}: {len(result['_items'])} sessions saved"
            )

        items = result.get("_items", [])
        all_sessions.extend(items)

        if expected_total is None:
            expected_total = result.get("_meta", {}).get("total")

        next_link = result.get("_links", {}).get("next", {}).get("href")
        url = urljoin(BASE_URL, next_link) if next_link else None
        page += 1

    output = {
        "_meta": {
            "site": site,
            "api_total": expected_total,
            "downloaded_sessions": len(all_sessions)
        },
        "_items": all_sessions
    }

    output_file = RAW_DIR / f"{site}_api_sessions.json"
    save_json(output_file, output)

    print(f"\n{site}: COMPLETE")
    print(f"Total sessions: {len(all_sessions)}")
    print(f"Saved file: {output_file}")

for site in SITES:
    download_site(site)

print("\nALL SITE DOWNLOADS COMPLETED!")
