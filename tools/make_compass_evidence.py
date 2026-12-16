#!/usr/bin/env python3
"""make_compass_evidence.py — BC-12.10 Spot the Missing Piece and BC-12.11 Resource Detective: DRAFTS from the catalog.

The supplement of 4 October 2026, §5:
  Spot the Missing Piece — "Identify what an incomplete referral omits … distinguish a missing useful detail from
  something unnecessary. A good referral does not need to include every field in the resource database."
  Resource Detective — "Select evidence in a resource card or approved source excerpt … use approved excerpts with
  source links and review dates. Avoid activities that depend on clicking a specific pixel on a changing third-party
  website."

The readings, recorded in QUEUE.md (BC-12, "Reconciled against the recovered sources"):
  * A USEFUL detail is one of the master prompt's practical dimensions (§5): what the service is for, how to take the
    first step, and who may use it WHEN THAT IS MATERIAL — offered as an option only where the catalog's eligibility
    narrows it (never "any UW–Madison student"). An UNNECESSARY one is what the master prompt says not to turn into a
    memory test: a phone number, a street address, an opening hour. Each option names a KIND of detail, never a value,
    so no option states a fact the catalog does not.
  * The EXCERPT is the resource's own card — its reviewed catalog lines, its official page and the date the catalog
    last checked it — so no third-party page is quoted and nothing depends on another site. The lines are shown
    without their labels: finding the line that answers is the skill. Detective questions are open-resource practice
    (`open`): reading the card is consulting a source, never unaided recall.
  * One of each per resource, from resources that already carry a fair question, with a first step of their own (not
    the general "open the official page" line, never a phone number), no crisis or 24/7 content, and card lines that
    all differ. Chosen by a fixed hash, so the set is stable: twenty of each.
  * DRAFTS (`adv`), never approved here. `node ops/compass_stamp.mjs` stamps them afterwards. A second run adds 0.

    python3 tools/make_compass_evidence.py
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
GENERAL = "Open the official page for current access details."
PHONE = re.compile(r"\d{3}-\d{3}-\d{4}")
OPEN_TO_ALL = re.compile(r"^(any|all) (uw|students)|^any uw", re.I)
N_EACH = 20


def h(*parts):
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:12], 16)


def own_step(it):
    s = (it.get("step") or "").strip()
    return s if s and s != GENERAL and not PHONE.search(s) else ""


def narrows(it):
    """True when the catalog's eligibility narrows who may use it — then who it is for is material to a referral."""
    e = (it.get("eligibility") or "").strip()
    return bool(e) and not OPEN_TO_ALL.search(e)


def usable(it, asked, no_q):
    if it["id"] in no_q or it["id"] not in asked:
        return False
    if it.get("urgent") == "yes" or it.get("afterHours") == "24_7":
        return False
    lines = [(it.get(f) or "").strip() for f in ("what", "best", "step", "limits")]
    return own_step(it) and all(lines) and len(set(lines)) == 4


def missing_q(it):
    rid, name, what, step = it["id"], it["name"].strip(), it["what"].strip(), own_step(it)
    says_what = h("variant", rid) % 2 == 1
    # the quote names the service and, in the second form, the need it is a good starting point for — the catalog's
    # `best`, never its `what`, because a `what` sometimes says how to start ("show your Wiscard and walk in") and the
    # first step would then be offered as missing while the quote already gives it
    best = it["best"].strip().rstrip(".")
    quote = "“You could try %s.”" % name if not says_what else "“You could try %s — it's a good place for %s.”" % (name, best[0].lower() + best[1:])
    opts = [("what", "What it helps with", not says_what), ("step", "How to take the first step", True),
            ("phone", "Its phone number", False), ("where", "Its street address", False), ("hours", "Its opening hours", False)]
    if narrows(it):
        opts.append(("who", "Who can use it", True))
    opts.sort(key=lambda o: h(rid, "opt", o[0]))
    ids = "abcdefg"
    options = [{"id": ids[i], "text": o[1]} for i, o in enumerate(opts)]
    accept = [ids[i] for i, o in enumerate(opts) if o[2]]
    why = ["%s: %s" % (name, what)] if not says_what else []
    why.append("First step: %s" % step)
    if narrows(it):
        why.append("It is for %s." % it["eligibility"].strip())
    ev_f = ["what", "best", "step"] + (["eligibility"] if narrows(it) else [])
    return {
        "id": ("mp-" + rid)[:48], "fmt": "missing", "level": "medium", "obj": "wording", "rids": [rid], "pairs": [[rid, "wording"]],
        "prompt": "A peer tells a friend about %s. What would make the referral more useful? Choose all that fit." % name,
        "help": "Choose all that fit.", "pick": "all", "quote": quote, "options": options, "accept": accept,
        "explain": "A useful referral says what the service is for, how to start and, when it matters, who it is for. " +
                   " ".join(w if w.endswith(".") else w + "." for w in why) +
                   " A phone number, a street address or opening hours can be found on the official page when they are needed.",
        "ev": [{"rid": rid, "f": ev_f}], "status": "draft", "v": 1, "scn": "mp-" + rid, "adv": "missing",
    }


def detective_q(it):
    rid, name = it["id"], it["name"].strip()
    lines = [("what", it["what"].strip()), ("best", it["best"].strip()), ("step", it["step"].strip()), ("limits", it["limits"].strip())]
    ask_who = narrows(it) and h("who", rid) % 2 == 1 and it["limits"].strip().lower().startswith("eligibility")
    lines.sort(key=lambda l: h(rid, "line", l[0]))
    ids = "abcd"
    options = [{"id": ids[i], "text": l[1]} for i, l in enumerate(lines)]
    want = "limits" if ask_who else "step"
    right = [ids[i] for i, l in enumerate(lines) if l[0] == want]
    prompt = ("Before you suggest %s, which line of its card tells you who can use it?" % name if ask_who
              else "A friend asks how to get started with %s. Select the line of its card that tells them." % name)
    line = dict(lines)[want]
    return {
        "id": ("rd-" + rid)[:48], "fmt": "detective", "level": "easy", "obj": "check", "open": True, "rids": [rid], "pairs": [[rid, "check"]],
        "prompt": prompt, "help": "Pick one line.", "pick": "one", "excerpt": rid, "options": options, "accept": right,
        "explain": "“%s” is the line that answers it. The official page has the current details." % line,
        "ev": [{"rid": rid, "f": ["what", "best", "step", "limits"]}], "status": "draft", "v": 1, "scn": "rd-" + rid, "adv": "detective",
    }


def main():
    bank = json.loads(BANK.read_text())
    items = {it["id"]: it for it in json.loads(CATALOG.read_text())["items"]}
    if any(q.get("adv") in ("missing", "detective") for q in bank["questions"]):
        print("make_compass_evidence: the bank already carries its missing-piece and detective drafts — 0 added")
        return 0
    no_q = bank.get("noQuestion") or {}
    asked = {q["rids"][0] for q in bank["questions"] if not q.get("adv")}
    pool = sorted((it for it in items.values() if usable(it, asked, no_q)), key=lambda it: h("pool", it["id"]))
    miss = [missing_q(it) for it in pool[:N_EACH]]
    det = [detective_q(it) for it in sorted(pool, key=lambda it: h("detective", it["id"]))[:N_EACH]]
    bank["questions"].extend(miss + det)
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n")
    print("make_compass_evidence: %d missing-piece and %d detective drafts added from %d usable resources" % (len(miss), len(det), len(pool)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
