#!/usr/bin/env python3
"""make_compass_sort.py — BC-12.7, Sort the Support: DRAFT sorting questions built from the catalog's own modality.

His supplemental prompt of 4 October 2026, BC-12.7: "tap-to-assign and drag; a card may sit in more than one
group; groups from reviewed `modality`."

What it does, and what it never does:
  * Builds questions whose cards are real catalog resources and whose groups are the catalog's own modality
    vocabulary (In person, Online, By phone, By email). A card belongs in every group its `modality` lists, so
    several cards sit in more than one group, and that membership is the whole answer key.
  * Reads only resources the field audit (ops/fixtures/compass-audit-20261004.json) marks ready with
    `q_place: yes` — the ones whose modality is fit to ask about — and never one with crisis or 24/7 content,
    which needs a safety review first. `best`, `cats`, `tags` and `terms` are never evidence.
  * Shapes every question so it teaches rather than tricks: each card belongs in at least one of its groups,
    at least one card belongs in two or more, every group holds at least one card, and the answer key is at
    most half the board, so linking everything to everything never pays (the grader also pays nothing for
    that).
  * Every question is a draft (`adv: "sort"`), never approved here: approval belongs to super admins in
    Admin › Recognition › Badger Compass. `node ops/compass_stamp.mjs` stamps the new questions afterwards.
  * Deterministic: the card sets, the groups and the order come from a hash of the ids, so a second run adds 0.

    python3 tools/make_compass_sort.py      add the questions (idempotent: a second run adds 0)
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
AUDIT = ROOT / "ops/fixtures/compass-audit-20261004.json"

# the four channels the catalog uses widely; text and chat are listed for a dozen resources at most, too few
# to make a fair group
GROUPS = [("in_person", "In person"), ("virtual", "Online"), ("phone", "By phone"), ("email", "By email")]
WORD = dict(GROUPS)
# every channel the catalog uses, for the explanation, which quotes a card's whole entry
SAID = dict(GROUPS + [("text", "By text"), ("chat", "By chat")])
WANT = 24          # questions
CARDS = 4          # cards a question sorts
PER_GROUPS = 3     # groups a question offers
MAX_USES = 2       # questions any one resource appears in


def h(*parts):
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:12], 16)


def mods_of(it):
    m = it.get("modality") or []
    return [x for x in (m if isinstance(m, list) else [s.strip() for s in str(m).split(",")]) if x]


def main():
    bank = json.loads(BANK.read_text())
    cat = json.loads(CATALOG.read_text())
    audit = json.loads(AUDIT.read_text())["resources"]
    items = {it["id"]: it for it in cat["items"]}
    have = {q["id"] for q in bank["questions"]}
    if any(q.get("adv") == "sort" for q in bank["questions"]):
        print("make_compass_sort: the bank already carries its sorting drafts — 0 added")
        return 0

    def fit(rid):
        it, a = items[rid], audit.get(rid) or {}
        if a.get("status") != "ready" or a.get("q_place") != "yes":
            return False
        if it.get("urgent") == "yes" or it.get("afterHours") == "24_7":
            return False
        return bool(set(mods_of(it)) & set(WORD))

    pool = sorted((rid for rid in items if fit(rid)), key=lambda r: h("pool", r))
    names = {}
    for rid in pool:
        names.setdefault(items[rid]["name"].strip().lower(), rid)
    pool = [rid for rid in pool if names[items[rid]["name"].strip().lower()] == rid]   # one card per name

    uses = {}
    made = []
    group_sets = [[g for g in GROUPS if g[0] != skip] for skip, _ in GROUPS]   # every way to offer three of four
    attempt = 0
    while len(made) < WANT and attempt < 4000:
        attempt += 1
        gs = group_sets[h("g", str(attempt)) % len(group_sets)]
        keys = [k for k, _ in gs]
        start = h("s", str(attempt)) % len(pool)
        cand = [pool[(start + i) % len(pool)] for i in range(len(pool))]
        pick = []
        for rid in cand:
            if uses.get(rid, 0) >= MAX_USES or rid in pick:
                continue
            mine = set(mods_of(items[rid])) & set(keys)
            if not mine:
                continue          # a card belongs in at least one of the groups offered
            pick.append(rid)
            if len(pick) == CARDS:
                break
        if len(pick) < CARDS:
            continue
        member = {rid: [k for k in keys if k in set(mods_of(items[rid]))] for rid in pick}
        links = sum(len(v) for v in member.values())
        if not any(len(v) >= 2 for v in member.values()):
            continue              # at least one card sits in more than one group
        if any(not any(k in v for v in member.values()) for k in keys):
            continue              # every group holds at least one card
        if links * 2 > CARDS * PER_GROUPS:
            continue              # the key is at most half the board
        qid = "sort-" + hashlib.sha256("|".join(sorted(pick)).encode()).hexdigest()[:8]
        if qid in have or any(q["id"] == qid for q in made):
            continue
        order = sorted(pick, key=lambda r: h(qid, r))
        left = [{"id": "l%d" % (i + 1), "text": items[r]["name"].strip(), "rid": r} for i, r in enumerate(order)]
        right = [{"id": "r%d" % (i + 1), "text": w} for i, (k, w) in enumerate(gs)]
        rid_of = {o["id"]: o["rid"] for o in left}
        key_of = {o["id"]: k for o, (k, _) in zip(right, gs)}
        accept = [[l["id"], r["id"]] for l in left for r in right if key_of[r["id"]] in member[rid_of[l["id"]]]]
        # the explanation quotes each card's WHOLE catalog entry, including channels not offered as a group here,
        # so "by phone and by email" is never read as "only by phone and by email"
        said = "; ".join(items[r]["name"].strip() + " — " + ", ".join(SAID[k].lower() for k in mods_of(items[r]) if k in SAID) for r in order)
        made.append({
            "id": qid, "fmt": "sort", "level": "medium", "obj": "place", "rids": order,
            "pairs": [[r, "place"] for r in order],
            "prompt": "Sort each resource into every way people can use it.",
            "help": "Some resources have several matches.",   # the many-match rule in its established words
            "pick": "pairs", "rule": "many", "left": left, "right": right, "accept": accept,
            "explain": "The catalog lists " + said + ".",
            "ev": [{"rid": r, "f": ["modality"]} for r in order],
            "status": "draft", "v": 1, "scn": qid, "adv": "sort",
        })
        for r in pick:
            uses[r] = uses.get(r, 0) + 1
    if len(made) < WANT:
        print("make_compass_sort: only %d fair sets found (wanted %d)" % (len(made), WANT), file=sys.stderr)
    bank["questions"].extend(made)
    BANK.write_text(json.dumps(bank, indent=1, ensure_ascii=False) + "\n")
    print("make_compass_sort: %d sorting drafts added over %d resources" % (len(made), len(uses)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
