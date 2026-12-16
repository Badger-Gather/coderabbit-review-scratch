#!/usr/bin/env python3
"""make_compass_referral.py — BC-12.8, Build a Referral: DRAFT referral questions from reviewed scenarios.

His supplemental prompt of 4 October 2026, BC-12.8: "Different valid combinations accepted; judged on suitability
and a useful next step; the result is editable and source-linked."

What it does, and what it never does:
  * Starts from the staging slice's AUTHORED need-to-resource questions (`need-resource`): their scenario sentence,
    their resource choices and their one right resource were written and reviewed in staging. Suitability is
    theirs; nothing here decides that a resource fits a need.
  * The first steps come from the catalog's own `step` field. The right resource's own step is valid; so is the
    catalog's general "Open the official page for current access details." (67 resources use it, and checking
    the official page is a useful start for any of them) — two valid referrals per question. The wrong steps are
    other scenario resources' own steps: real steps, for a different service.
  * A wrong step is one no other catalog resource uses: "Open the booking page to make an appointment." belongs to
    seven resources, so offered as wrong it could be right for this one too — only a step unique to its own
    service (an eBill, a House Fellow, a bus pass) is unmistakably another service's.
  * Never a bare phone number as a step (phone numbers are never evidence), and never a scenario whose right
    resource has no step of its own beyond the general line.
  * The resource a step belongs to is kept in `of`, which the browser never receives (publicQ sends id and text).
  * Every question is a draft (`adv: "referral"`), never approved here: approval belongs to super admins in
    Admin › Recognition › Badger Compass. `node ops/compass_stamp.mjs` stamps the new questions afterwards.
  * Deterministic: a second run adds 0.

    python3 tools/make_compass_referral.py
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
GENERAL = "Open the official page for current access details."
PHONE = re.compile(r"\d{3}-\d{3}-\d{4}")   # a phone number ANYWHERE in a step: never evidence, never an answer


def h(*parts):
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:12], 16)


def own_step(it):
    s = (it.get("step") or "").strip()
    return s if s and s != GENERAL and not PHONE.search(s) else ""


def main():
    bank = json.loads(BANK.read_text())
    items = {it["id"]: it for it in json.loads(CATALOG.read_text())["items"]}
    if any(q.get("adv") == "referral" for q in bank["questions"]):
        print("make_compass_referral: the bank already carries its referral drafts — 0 added")
        return 0
    scen = [q for q in bank["questions"] if q["fmt"] == "need-resource" and not q.get("wide") and len(q["accept"]) == 1]
    right_of = {q["id"]: [o for o in q["options"] if o["id"] in q["accept"]][0]["rid"] for q in scen}
    usable = [q for q in scen if own_step(items[right_of[q["id"]]])]
    uses = {}
    for it in items.values():
        uses[(it.get("step") or "").strip()] = uses.get((it.get("step") or "").strip(), 0) + 1
    made = []
    for q in usable:
        R = right_of[q["id"]]
        mine = own_step(items[R])
        # wrong steps: other scenario resources' own steps, distinct from this one's, chosen by hash
        others = sorted({t for t in (own_step(items[right_of[x["id"]]]) for x in usable if right_of[x["id"]] != R) if uses.get(t) == 1} - {mine, GENERAL, ""},
                        key=lambda t: h(q["id"], t))[:2]
        owner = {own_step(items[right_of[x["id"]]]): right_of[x["id"]] for x in usable}
        if len(others) < 2:
            continue
        who = [{"id": "w%d" % (i + 1), "text": o["text"], "rid": o["rid"]} for i, o in enumerate(q["options"])]
        wid = [w["id"] for w in who if w["rid"] == R][0]
        texts = [(mine, R), (GENERAL, ""), (others[0], owner[others[0]]), (others[1], owner[others[1]])]
        texts.sort(key=lambda t: h(q["id"], "step", t[0]))
        steps = []
        for i, (t, of) in enumerate(texts):
            st = {"id": "s%d" % (i + 1), "text": t}
            if of:
                st["of"] = of
            steps.append(st)
        sid = {t: s["id"] for (t, _), s in zip(texts, steps)}
        name = items[R]["name"].strip()
        what = (items[R].get("what") or "").strip()
        rids = [R] + [w["rid"] for w in who if w["rid"] != R]
        made.append({
            "id": "ref-" + re.sub(r"^nr-", "", q["id"])[:44], "fmt": "referral", "level": "medium", "obj": "fit", "rids": rids,
            "pairs": [[R, "fit"]],
            "prompt": q["prompt"].strip() + " Build a referral.",
            "help": "Choose who can help, then a useful first step.",
            "pick": "combo", "who": who, "steps": steps, "fit": [wid],
            "accept": [[wid, sid[mine]], [wid, sid[GENERAL]]],
            "explain": f"{name}: {what} Its first step: {mine} Opening its official page first is a useful start too.",
            "ev": [{"rid": R, "f": ["what", "step"]}] + [{"rid": owner[t], "f": ["step"]} for t in others],
            "status": "draft", "v": 1, "scn": "ref-" + R, "adv": "referral",
        })
    bank["questions"].extend(made)
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n")
    print("make_compass_referral: %d referral drafts added from %d authored scenarios (%d had no step of their own)" % (len(made), len(scen), len(scen) - len(usable)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
