"""Download CC0 models/textures from Poly Haven (https://polyhaven.com, CC0 1.0, no attribution required).

Usage: python3 -I tools/assets/fetch_polyhaven.py models|textures <ids...>
Writes to tools/assets/source/polyhaven/<id>/ and records provenance in provenance.json.
"""
import json, os, sys, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "source", "polyhaven")
UA = {"User-Agent": "nexxus-asset-pipeline/0.1"}
RES = os.environ.get("PH_RES", "1k")


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def save(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return os.path.getsize(path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path + ".part", "wb") as f:
        f.write(data)
    os.replace(path + ".part", path)
    return len(data)


def fetch_model(aid):
    info = json.loads(get(f"https://api.polyhaven.com/info/{aid}"))
    files = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
    g = files["gltf"][RES]["gltf"]
    out = os.path.join(ROOT, aid)
    total = save(g["url"], os.path.join(out, os.path.basename(g["url"])))
    for rel, f in g.get("include", {}).items():
        total += save(f["url"], os.path.join(out, rel))
    return info, total, os.path.basename(g["url"])


def fetch_texture(aid, maps=("Diffuse", "nor_gl", "Rough", "AO", "arm")):
    info = json.loads(get(f"https://api.polyhaven.com/info/{aid}"))
    files = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
    out = os.path.join(ROOT, "textures", aid)
    total, got = 0, {}
    for m in maps:
        if m in files and RES in files[m]:
            f = files[m][RES].get("jpg") or files[m][RES].get("png")
            p = os.path.join(out, f"{aid}_{m}_{RES}.{f['url'].rsplit('.', 1)[1]}")
            total += save(f["url"], p)
            got[m] = os.path.relpath(p, ROOT)
    return info, total, got


def main():
    kind, ids = sys.argv[1], sys.argv[2:]
    prov_path = os.path.join(ROOT, "provenance.json")
    prov = json.load(open(prov_path)) if os.path.exists(prov_path) else {}
    for aid in ids:
        try:
            if kind == "models":
                info, size, entry = fetch_model(aid)
                extra = {"entry": entry}
            else:
                info, size, maps = fetch_texture(aid)
                extra = {"maps": maps}
            prov[aid] = {
                "kind": kind[:-1], "name": info.get("name", aid), "source": f"https://polyhaven.com/a/{aid}",
                "authors": list(info.get("authors", {}).keys()), "license": "CC0 1.0 (public domain)",
                "attribution": "Not required (CC0); credited as courtesy", "resolution": RES,
                "downloadBytes": size, "polycount": info.get("polycount"), **extra,
            }
            print(f"ok {aid} {size/1e6:.1f} MB")
        except Exception as e:  # report, never pretend
            print(f"FAILED {aid}: {e}")
        json.dump(prov, open(prov_path, "w"), indent=2)


if __name__ == "__main__":
    main()
