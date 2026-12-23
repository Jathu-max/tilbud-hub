"""Fetch every current offer from Danish supermarket chains into offers.js.

Source: Tjek (eTilbudsavis) public API. Run every 6 hours by .github/workflows/update.yml.
Stdlib only, so the GitHub runner needs no installs.
"""
import json
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

API = "https://squid-api.tjek.com/v2/offers"
CATALOGS = "https://squid-api.tjek.com/v2/catalogs"
STORES = {
    "9ba51": "Netto", "bdf5A": "føtex", "93f13": "Bilka", "11deC": "REMA 1000",
    "71c90": "Lidl", "DWZE1w": "365discount", "0b1e8": "SuperBrugsen", "c1edq": "Kvickly",
    "d311fg": "Brugsen", "267e1m": "MENY", "88ddE": "SPAR", "65caN": "Løvbjerg",
    "603dfL": "Min Købmand", "70d42L": "ABC Lavpris",
}
PAGE = 100


def get(url):
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "tilbud-hub/1.0"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # retry transient network/API errors
            if attempt == 3:
                raise
            print(f"retry {url}: {e}", file=sys.stderr)
            time.sleep(2 ** attempt * 3)


def unit_price(o, end="from"):
    """Price per kg or l at the smallest ("from") or largest ("to") size, or None when the offer has no usable size."""
    q = o.get("quantity") or {}
    si = ((q.get("unit") or {}).get("si")) or {}
    size = (q.get("size") or {}).get(end) or (q.get("size") or {}).get("from")
    pcs = (q.get("pieces") or {}).get("from") or 1
    if si.get("symbol") not in ("kg", "l") or not size:
        return None
    return round(o["pricing"]["price"] / (size * si["factor"] * pcs), 2)


def slim(o, store):
    p = o["pricing"]
    q = o.get("quantity") or {}
    return {
        "s": store,
        "h": o.get("heading") or "",
        "d": o.get("description") or "",
        "p": p.get("price"),
        "pp": p.get("pre_price"),
        "u": unit_price(o, "to"),  # best case: "110-196 g" ranks by the big bag
        "u1": unit_price(o) if unit_price(o) != unit_price(o, "to") else None,  # worst case, shown as a range
        "uu": ((q.get("unit") or {}).get("si") or {}).get("symbol"),
        "img": (o.get("images") or {}).get("thumb"),
        "from": o.get("run_from"),
        "till": o.get("run_till"),
    }


def parse(s):
    return datetime.fromisoformat(s.replace("+0000", "+00:00"))


def town(cat):
    """Town of a local-store catalog ("Tarm Uge 52" -> "Tarm"), "" when it is local but unnamed, None when not local."""
    m = re.fullmatch(r"(.*?)\s*Uge \d+", (cat.get("label") or "").strip())
    return m.group(1) if m and cat.get("all_stores") is False else None


def catalogs(sid):
    """Every catalog of a chain, oldest first so running offers win over next week's repeats."""
    cats = {c["id"]: c for c in get(f"{CATALOGS}?dealer_ids={sid}&limit=100")}
    # The catalog list leaves some out (all of Løvbjerg's), but the chain's offers still point to them.
    # Those offers are themselves a trimmed list, so use them only to find the catalogs.
    for offset in range(0, 1000, PAGE):
        batch = get(f"{API}?dealer_ids={sid}&limit={PAGE}&offset={offset}")
        for cid in {o.get("catalog_id") for o in batch} - cats.keys() - {None}:
            cats[cid] = get(f"{CATALOGS}/{cid}")
        if len(batch) < PAGE:
            break
    return sorted(cats.values(), key=lambda c: c["run_from"])


def merge_periods(offers):
    """Join the same offer's overlapping or back-to-back periods; one that ends and returns later stays as two."""
    out = []
    for o in sorted(offers, key=lambda o: (o["from"], o["till"])):  # API times are all UTC, so they sort as text
        if out and parse(o["from"]) - parse(out[-1]["till"]) <= timedelta(seconds=1):
            out[-1]["till"] = max(out[-1]["till"], o["till"])
        else:
            out.append(o)
    return out


def fetch_store(sid, name, now):
    kept, ids, towns = {}, set(), {}  # kept: chains repeat one offer per local store or catalog, so key on (heading, price, price per kg)
    # The API refuses offset >= 1000, so page per catalog (each is well under that).
    for cat in catalogs(sid):
        place = town(cat)
        if place is not None:
            towns.setdefault(cat["run_from"], set()).add(place)
        for offset in range(0, 1000, PAGE):
            batch = get(f"{API}?catalog_ids={cat['id']}&limit={PAGE}&offset={offset}")
            for o in batch:
                till = parse(o["run_till"])
                price = (o.get("pricing") or {}).get("price")
                if price is None or till <= now or o["id"] in ids:
                    continue
                ids.add(o["id"])
                key = ((o.get("heading") or "").strip().lower(), price, unit_price(o))
                k = kept.setdefault(key, {}).setdefault((o["run_from"], o["run_till"]), {"offer": slim(o, name), "week": cat["run_from"], "towns": set(), "everywhere": False})
                if place is None:
                    k["everywhere"] = True
                elif k["week"] == cat["run_from"]:
                    k["towns"].add(place)
            if len(batch) < PAGE:
                break
    out = []
    for periods in kept.values():
        chain = merge_periods([k["offer"] for k in periods.values() if k["everywhere"]])
        out += chain
        for k in periods.values():
            o = k["offer"]
            # Towns can run the same offer on different days, so local periods stay separate.
            if k["everywhere"] or any(c["from"] <= o["from"] and o["till"] <= c["till"] for c in chain):
                continue
            if k["towns"] != towns.get(k["week"]):  # only when some local stores lack it; [] means the store is unnamed
                o["a"] = sorted(k["towns"] - {""})
            out.append(o)
    return out


def main():
    now = datetime.now(timezone.utc)
    offers, counts = [], {}
    with ThreadPoolExecutor(4) as pool:  # a few stores at a time: quick, but gentle on the API
        results = list(pool.map(lambda s: fetch_store(*s, now), STORES.items()))
    for name, found in zip(STORES.values(), results):
        offers += found
        counts[name] = len(found)
        print(f"{name}: {len(found)}")
        if not found:
            print(f"::warning::{name} returned 0 offers")  # shown on the GitHub run page
    # A near-empty result means the API broke: fail so yesterday's file stays live.
    if len(offers) < 200:
        sys.exit(f"Only {len(offers)} offers fetched, refusing to overwrite offers.js")
    out = {"updated": now.isoformat(timespec="seconds"), "counts": counts, "offers": offers}
    # A script (not .json) so the page also works opened straight from disk, where browsers block fetch().
    with open("offers.js", "w", encoding="utf-8") as f:
        f.write("window.OFFERS=")
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";")
    print(f"total: {len(offers)}")


if __name__ == "__main__":
    assert unit_price({"pricing": {"price": 5}, "quantity": {"unit": {"si": {"symbol": "kg", "factor": 1}}, "size": {"from": 2}}}) == 2.5
    assert unit_price({"pricing": {"price": 39}, "quantity": {"unit": {"si": {"symbol": "kg", "factor": 0.001}}, "size": {"from": 400}}}) == 97.5
    assert unit_price({"pricing": {"price": 10}, "quantity": {}}) is None
    chips = {"pricing": {"price": 7}, "quantity": {"unit": {"si": {"symbol": "kg", "factor": 0.001}}, "size": {"from": 110, "to": 196}}}
    assert (unit_price(chips), unit_price(chips, "to")) == (63.64, 35.71)
    assert town({"label": "Viborg, Overlund Uge 52", "all_stores": False}) == "Viborg, Overlund"
    assert town({"label": "Uge 52", "all_stores": False}) == "" and town({"label": "Uge 52", "all_stores": True}) is None
    spans = [("2026-12-18T23:00:00+0000", "2026-12-23T22:59:59+0000"), ("2026-12-23T23:00:00+0000", "2026-12-24T22:59:59+0000"), ("2026-12-26T23:00:00+0000", "2026-12-31T22:59:59+0000")]
    assert [(o["from"][:10], o["till"][:10]) for o in merge_periods([{"from": a, "till": b} for a, b in spans])] == [("2026-12-18", "2026-12-24"), ("2026-12-26", "2026-12-31")]
    main()
