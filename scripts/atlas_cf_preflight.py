"""Manual Cloudflare-only recovery preflight; no downloads, D1 writes or deployment."""
import json, os, sys, urllib.request, urllib.error
from urllib.parse import urlsplit

ACCOUNT = "1d250ebb2808965de8dff373dfe1f6d3"
DATABASE = "3ad60aa3-64df-4987-85c0-35b2857ef871"
ITEM = "c30935856807445cb57da840abf54b29"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Unexpected redirect")

def read_json(req, limit=200000):
    with urllib.request.build_opener(NoRedirect()).open(req, timeout=20) as r:
        raw = r.read(limit + 1)
        if len(raw) > limit:
            raise ValueError("Response exceeded preflight bound")
        return json.loads(raw)

def main():
    if os.environ.get("WORKERS_CI") != "1":
        sys.exit("Cloudflare build environment required")
    token = os.environ.get("ATLAS_D1_IMPORT_TOKEN")
    if not token:
        sys.exit("Import credential not configured")
    url = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{DATABASE}/query"
    req = urllib.request.Request(url, data=json.dumps({"sql":"SELECT COUNT(*) AS n FROM atlas_catalogue_manifest"}).encode(), headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"}, method="POST")
    try:
        result = read_json(req)
        if not result.get("success"):
            sys.exit("D1 read-only check rejected")
        print("PASS: Cloudflare build credential can read catalogue database; zero database writes.")
    except urllib.error.HTTPError as e:
        sys.exit(f"D1 read-only preflight failed: HTTP {e.code}")
    except Exception:
        sys.exit("D1 read-only preflight unavailable.")
    try:
        item = read_json(f"https://www.arcgis.com/sharing/rest/content/items/{ITEM}?f=json")
        if item.get("id") != ITEM or "November 2026" not in item.get("title","") or "Postcode Directory" not in item.get("title","") or item.get("access") != "public":
            sys.exit("Official postcode metadata not confirmed.")
        print("PASS: November 2026 postcode item metadata confirmed.")
        print("Official item size:", item.get("size"), "type:", item.get("type"))
    except urllib.error.HTTPError as e:
        sys.exit(f"Official postcode metadata check failed: HTTP {e.code}")
    except Exception:
        sys.exit("Official postcode metadata check unavailable.")
    print("Preflight complete. No bulk download, import, AI or deployment.")

if __name__ == "__main__":
    main()
