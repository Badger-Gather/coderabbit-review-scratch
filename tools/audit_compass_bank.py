#!/usr/bin/env python3
"""audit_compass_bank.py — AM8-3: a question-quality audit of the Badger Compass bank, and the fixes it can make safely.

Amendment 8, 5 October 2026: audit every question; flag each problem by type; questions concise, distractors believable
(real resources of the same kind, plausibly wrong for a stated reason); no fact without its source field; a revised
question goes back to draft and needs a super admin's approval again; nothing is approved here; retired questions are
archived, never deleted.

    python3 tools/audit_compass_bank.py            the audit: counts by flag type, every flagged id (stdout is the result)
    python3 tools/audit_compass_bank.py --json F   …and the full audit written to F
    python3 tools/audit_compass_bank.py --fix      rewrite what can be rewritten from the catalog (below), then run
                                                   `node ops/compass_stamp.mjs` — it raises each rewritten question's
                                                   version, so it reads draft until a super admin approves it again

THE FLAGS (each a test on the bank and the catalog alone):
  giveaway-word  the right answer repeats a distinctive word of the resource's name, and no wrong answer does
  length         a single right answer more than 1.6× the longest wrong one, or under 0.6× the shortest
  off-topic      every wrong answer is from a different catalog category than the resource (implausible distractors)
  names-itself   the right answer contains the resource's own name or acronym (trivial)
  near-duplicate a wrong answer says much the same as the right one (several defensible answers)
  trick          the prompt turns on a negative ("not", "except", "never")
  unsupported    no evidence field (`ev`) — a fact with no source
  duplicate      two options with the same words

WHAT --fix REWRITES: a "What does X help with?" question (name-purpose) flagged giveaway-word, length or off-topic gets
three wrong answers from OTHER resources in the SAME catalog category, each its own `what`, of similar length, none
nearly the same as the right answer and none safety-sensitive — believable, and wrong because each is another
resource's purpose; the evidence names each one. A "How could someone start with X?" question (resource-access) flagged
length gets three wrong answers from other resources' own first steps of similar length. Anything else flagged is
reported for a person to rewrite. No question is retired by this tool: one that cannot be rewritten stays a draft and
is listed.
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from make_compass_bank_wide import h, clean_sentence, names_itself, sensitive, content_words, GENERIC  # noqa: E402

BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
# a question that turns on a negative — "which is NOT", "all except" — not a scenario that mentions one
# formats whose options are resource names or channels by design: their lengths and names are not a giveaway
NAMED = ("need-resource", "audience", "referral", "choose-all", "channel")
# A wrong answer never brings a contact address or number with it: the server's copy of the bank carries the card of
# every resource a question cites (netlify/lib/derive-builtin-compass.mjs CARD_FIELDS), and the generator's rule is that
# phone numbers and email addresses are never evidence. A resource whose card holds one is not used as a distractor.
CARD_FIELDS = ("name", "what", "best", "step", "limits", "actLabel", "actChan", "actUrl", "url", "where", "modality", "eligibility", "hours", "cost")
CONTACT = re.compile(r"@|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|\b\d{3}-\d{4}\b")


def carries_contact(it):
    return any(CONTACT.search(str(it.get(f) or "")) for f in CARD_FIELDS)


NEG = re.compile(r"\bwhich\b[^?]*\b(not|never)\b[^?]*\?|\bexcept\b|\bNOT\b")


def jac(a, b):
    a, b = content_words(a), content_words(b)
    return len(a & b) / max(1, len(a | b))


def key_words(name):
    return {w for w in content_words(name) if w not in GENERIC}


def audit(bank, cat):
    flags = {k: [] for k in ("giveaway-word", "length", "off-topic", "names-itself", "near-duplicate", "trick", "unsupported", "duplicate")}
    for q in bank["questions"]:
        if q.get("retired"):
            continue
        qid = q["id"]
        if not q.get("ev"):
            flags["unsupported"].append(qid)
        if NEG.search(q.get("prompt", "")):
            flags["trick"].append(qid)
        opts = q.get("options")
        if not opts:
            continue
        acc = set(q.get("accept", []))
        right = [o for o in opts if o["id"] in acc]
        wrong = [o for o in opts if o["id"] not in acc]
        if not right or not wrong:
            continue
        texts = [o["text"].strip().lower() for o in opts]
        if len(set(texts)) != len(texts):
            flags["duplicate"].append(qid)
        items = [cat.get(r) for r in q.get("rids", []) if cat.get(r)]
        # a "which resource" question's options are names by design; elsewhere a right answer naming its resource is a giveaway
        if items and q["fmt"] not in NAMED and any(names_itself(it, o["text"]) for it in items for o in right):
            flags["names-itself"].append(qid)
        if any(jac(r["text"], w["text"]) > 0.5 for r in right for w in wrong):
            flags["near-duplicate"].append(qid)
        if len(right) == 1 and q["fmt"] not in NAMED:
            L, W = len(right[0]["text"]), [len(o["text"]) for o in wrong]
            if L > 1.6 * max(W) or L < 0.6 * min(W):
                flags["length"].append(qid)
        kw = set().union(*[key_words(it.get("name", "")) for it in items]) if items else set()
        rw = {w for o in right for w in content_words(o["text"])} & kw
        ww = {w for o in wrong for w in content_words(o["text"])} & kw
        if rw and not ww and q["fmt"] in ("name-purpose", "need-resource", "audience", "resource-access"):
            flags["giveaway-word"].append(qid)
        if q["fmt"] == "name-purpose" and items:
            mine = items[0].get("cat") or ""
            src = [e["rid"] for e in q.get("ev", [])[1:]]
            if src and mine and all((cat.get(r) or {}).get("cat") != mine for r in src):
                flags["off-topic"].append(qid)
    return flags


def fix(bank, cat, flags):
    by = {q["id"]: q for q in bank["questions"]}
    pool = [it for it in cat.values() if it.get("what") and not sensitive(it) and not carries_contact(it)]
    done, cannot = [], []
    np_ids = set(flags["giveaway-word"] + flags["length"] + flags["off-topic"])
    for qid in sorted(np_ids):
        q = by[qid]
        if q["fmt"] != "name-purpose" or len(q.get("accept", [])) != 1:
            continue
        it = cat.get(q["rids"][0])
        if not it:
            cannot.append((qid, "its resource is not in the catalog"))
            continue
        right = next(o for o in q["options"] if o["id"] in q["accept"])
        L, kw = len(right["text"]), key_words(it.get("name", ""))
        mine = it.get("cat") or ""
        cands = []
        for c in pool:
            if c["id"] == it["id"] or (c.get("cat") or "") != mine:
                continue
            t = clean_sentence(c.get("what"))
            if not t or names_itself(c, t) or names_itself(it, t) or jac(t, right["text"]) > 0.35 or not (0.6 * L <= len(t) <= 1.6 * L):
                continue
            cands.append((0 if content_words(t) & kw else 1, h("am83", qid, c["id"]), c, t))
        cands.sort(key=lambda x: (x[0], x[1]))
        picked, seen = [], set()
        for _, _, c, t in cands:
            if t.lower() in seen or any(jac(t, p[1]) > 0.5 for p in picked):
                continue
            picked.append((c, t)); seen.add(t.lower())
            if len(picked) == 3:
                break
        if len(picked) < 3:
            cannot.append((qid, f"{len(picked)} believable wrong answers in its own category ({mine or 'none'}); left for a person"))
            continue
        opts = [{"text": right["text"], "right": True}] + [{"text": t, "rid": c["id"]} for c, t in picked]
        opts.sort(key=lambda o: h("am83-order", qid, o["text"]))
        options, accept = [], []
        for i, o in enumerate(opts):
            options.append({"id": "abcd"[i], "text": o["text"]})
            if o.get("right"):
                accept.append("abcd"[i])
        q["options"], q["accept"] = options, accept
        q["ev"] = [q["ev"][0]] + [{"rid": c["id"], "f": ["what"]} for c, _ in picked]
        q.pop("src", None)                                   # re-stamped from the new evidence by ops/compass_stamp.mjs
        q["status"] = "draft"
        q["revised"] = "AM8-3 2026-10-05: wrong answers from its own category"
        done.append(qid)
    # resource-access: other resources' own first steps, of similar length
    steps = [(x["id"], next(o for o in x["options"] if o["id"] in x["accept"])["text"], x["ev"][0])
             for x in bank["questions"] if x["fmt"] == "resource-access" and len(x.get("accept", [])) == 1 and x.get("ev")]
    for qid in sorted(set(flags["length"])):
        q = by[qid]
        if q["fmt"] != "resource-access" or len(q.get("accept", [])) != 1:
            continue
        right = next(o for o in q["options"] if o["id"] in q["accept"])
        L = len(right["text"])
        # another resource's first step, never one that names its resource (that would give itself away as wrong)
        cands = sorted([(h("am83-ac", qid, sid), sid, t, ev) for sid, t, ev in steps
                        if sid != qid and 0.6 * L <= len(t) <= 1.6 * L and jac(t, right["text"]) <= 0.35 and not CONTACT.search(t)
                        and cat.get(ev["rid"]) and not names_itself(cat[ev["rid"]], t) and not carries_contact(cat[ev["rid"]])], key=lambda x: x[0])
        if len(cands) < 3:
            cannot.append((qid, f"{len(cands)} other first steps of a similar length; left for a person"))
            continue
        picked = cands[:3]
        opts = [{"text": right["text"], "right": True}] + [{"text": t} for _, _, t, _ in picked]
        opts.sort(key=lambda o: h("am83-order", qid, o["text"]))
        options, accept = [], []
        for i, o in enumerate(opts):
            options.append({"id": "abcd"[i], "text": o["text"]})
            if o.get("right"):
                accept.append("abcd"[i])
        q["options"], q["accept"] = options, accept
        q["ev"] = [q["ev"][0]] + [ev for _, _, _, ev in picked]
        q.pop("src", None)
        q["status"] = "draft"
        q["revised"] = "AM8-3 2026-10-05: wrong answers from other resources' own first steps"
        done.append(qid)
    return done, cannot


def main():
    args = sys.argv[1:]
    bank = json.loads(BANK.read_text())
    cat = {it["id"]: it for it in json.loads(CATALOG.read_text()).get("items", [])}
    flags = audit(bank, cat)
    live = [q for q in bank["questions"] if not q.get("retired")]
    flagged = sorted({x for v in flags.values() for x in v})
    print(f"audit_compass_bank: {len(live)} questions audited ({sum(1 for q in live if q.get('status') == 'approved')} marked approved in the file, the rest drafts); "
          f"{len(flagged)} flagged")
    for k, v in flags.items():
        print(f"  {k:15} {len(v):4}  {' '.join(v[:12])}{' …' if len(v) > 12 else ''}")
    if "--json" in args:
        out = Path(args[args.index("--json") + 1])
        out.write_text(json.dumps({"audited": len(live), "flags": flags}, indent=1) + "\n")
    if "--fix" in args:
        done, cannot = fix(bank, cat, flags)
        BANK.write_text(json.dumps(bank, indent=1, ensure_ascii=False) + "\n")
        after = audit(bank, cat)
        still = sorted({x for v in after.values() for x in v})
        print(f"audit_compass_bank: rewrote {len(done)}; could not rewrite {len(cannot)}; flagged after: {len(still)}")
        for qid, why in cannot:
            print(f"  left  {qid}: {why}")
        for k, v in after.items():
            print(f"  after {k:15} {len(v):4}")


if __name__ == "__main__":
    main()
