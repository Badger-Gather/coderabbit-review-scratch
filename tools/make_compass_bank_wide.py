#!/usr/bin/env python3
"""make_compass_bank_wide.py — BC-13: one or two DRAFT Badger Compass questions for every resource.

His third addendum of 4 October 2026: "1–2 questions for each of the 304 resources, based on the material."

What it does, and what it never does:
  * Adds questions ONLY to a resource that has none in repo/modules/compass-bank.json. The 104 written in
    staging stay exactly as they are; a resource that already has questions is never given more.
  * Every question rests on the resource's OWN catalog fields in repo/modules/resources.json (after CAT-1),
    quoted, never on anything known about the provider. Distractors are other REAL catalog resources (their
    own `what`) or the catalog's own modality vocabulary — never invented services.
  * Reads the field audit (ops/fixtures/compass-audit-20261004.json): a resource the audit holds for a
    safety review (crisis or 24/7 content) or excludes gets no question, and a dimension it marks not ready
    is never asked. `best`, `cats`, `tags`, `terms`, phone numbers and email addresses are never evidence.
  * Every question is a draft. Nothing here approves anything: approval belongs to super admins in
    Admin › Recognition › Badger Compass. `node ops/compass_stamp.mjs` stamps the new questions afterwards.
  * Deterministic: distractors and option order come from a hash of the ids, so a second run writes the
    same bank and a reviewer can trust a re-run.

    python3 tools/make_compass_bank_wide.py            add the questions (idempotent: a second run adds 0)
    python3 tools/make_compass_bank_wide.py --coverage print the coverage table from the bank file alone
"""
import hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
AUDIT = ROOT / "ops/fixtures/compass-audit-20261004.json"

MODALITY = [("in_person", "In person"), ("virtual", "Online"), ("phone", "By phone"),
            ("email", "By email"), ("text", "By text"), ("chat", "By chat")]
MOD_WORD = dict(MODALITY)

def h(*parts):
    return int(hashlib.sha256("|".join(parts).encode()).hexdigest()[:12], 16)

def clean_sentence(t):
    t = re.sub(r"\s+", " ", str(t or "")).strip()
    return t[:-1] if t.endswith(".") else t

def acronyms(name):
    """Tokens that identify a resource on sight: acronyms (UHS, GUTS, DoIT) and run-together names (FoodShare)."""
    out = set()
    for w in re.findall(r"[A-Za-z][A-Za-z&]+", name):
        if re.fullmatch(r"[A-Z&]{2,}", w) or re.search(r"[a-z][A-Z]", w):
            out.add(w)
    return out

def names_itself(item, text):
    """True when `text` would give the resource away: its full name, or one of its acronyms."""
    t = " " + str(text or "") + " "
    name = str(item.get("name") or "").strip()
    bare = re.sub(r"^The\s+", "", name)
    if bare and bare.lower() in t.lower():
        return True
    if any(re.search(r"(?<![A-Za-z])" + re.escape(a) + r"(?![A-Za-z])", t) for a in acronyms(name)):
        return True
    # a proper name in part — "Little Hearts", "Posse": a capitalised word of the name, not a generic one,
    # written capitalised in the text as well (so "physics" in "introductory physics courses" is not one)
    for w in re.findall(r"[A-Z][a-z]{3,}", name):
        if w.lower() in GENERIC:
            continue
        if re.search(r"(?<![A-Za-z])" + re.escape(w) + r"(?![A-Za-z])", t):
            return True
    return False

GENERIC = set("student students center centre office program programs project initiative university madison campus "
              "services service support health resource resources community wellness learning career careers library "
              "libraries union food pantry online free network group groups clinic lounge room rooms peer advising badger "
              "badgers wisconsin uw–madison counseling counselling help line center school college department division "
              "national american association foundation society alliance partners friends fund".split())

# SAFETY-SENSITIVE CONTENT, beyond the audit's own crisis list: a resource whose text is about crisis, a line
# open around the clock, violence, self-harm or a death gets no question, and is never offered as somebody
# else's wrong answer — a game question is the wrong place to meet those words unannounced. Over-inclusive
# on purpose: a resource held here is listed with this reason, for the same review as the audit's 21.
SENSITIVE = re.compile(r"suicid|crisis|any hour|24/7|24 hours|24-hour|around the clock|overdose|sexual|assault|abuse|"
                       r"self-harm|violence|stalking|emergenc|988|hotline|helpline|warmline|send help|using alone|"
                       r"naloxone|narcan|fentanyl|xylazine|syringe|poison|eating disorder|grief|died|death|harass", re.I)

def sensitive(it):
    return any(SENSITIVE.search(str(it.get(f) or "")) for f in ("name", "what", "long", "best", "eligibility"))

STOP = set("the a an and or of for to in on at with by from any all who are is be uw madison uw–madison "
           "student students currently enrolled people person someone their your you".split())

def content_words(t):
    return {w for w in re.findall(r"[a-z]+", str(t or "").lower()) if w not in STOP and len(w) > 2}

def qid_for(prefix, rid, ids):
    """A question id the server accepts: netlify/actions/compass.mjs `cleanId` refuses anything over 48
    characters, and a catalog id can be 48 on its own, so a long one is cut and, if that collides, suffixed."""
    q = (prefix + "-" + rid)[:48].rstrip("-")
    if q in ids:
        q = q[:41].rstrip("-") + "-" + format(h(prefix, rid), "x")[:6]
    return q

def purpose_text(it, what):
    """The purpose sentence a member is asked to recognise: the `what` field itself, or — where the sentence only
    carries the resource's own name as a trailing 'through …' or a leading '… is' — the same sentence with that name
    taken out ("Get groceries through Bethel Food Pantry" → "Get groceries"). None when the name is part of what the
    sentence says, so no fair what-is-it-for question exists."""
    if what and not names_itself(it, what):
        return what
    name = str(it.get("name") or "").strip()
    bare = re.sub(r"^The\s+", "", name)
    if not what or not bare:
        return None
    n = re.escape(bare)
    t = re.sub(r"\s+(?:through|at|with|from|via)\s+(?:the\s+)?" + n + r"\s*$", "", what, flags=re.I)
    if t == what:
        m = re.match(r"^(?:the\s+)?" + n + r"\s+(?:(?:is|are)\s+(.+)|((?:provides|offers|helps|connects)\s+.+))$", what, flags=re.I)
        if not m:
            return None
        t = m.group(1) or m.group(2)
    t = t.strip()
    if not t or names_itself(it, t) or len(content_words(t)) < 2:
        return None
    return t[:1].upper() + t[1:]

def coverage(bank, catalog, audit):
    per = {}
    for q in bank["questions"]:
        for rid in q["rids"][:1]:      # a question belongs to its subject, the first resource it names
            per[rid] = per.get(rid, 0) + 1
    none_reason = bank.get("noQuestion", {})
    rows = {"one": 0, "two": 0, "more (staging)": 0, "none": 0}
    reasons = {}
    for it in catalog["items"]:
        n = per.get(it["id"], 0)
        if n == 0:
            rows["none"] += 1
            r = none_reason.get(it["id"], "no reason recorded")
            reasons[r] = reasons.get(r, 0) + 1
        elif n == 1:
            rows["one"] += 1
        elif n == 2:
            rows["two"] += 1
        else:
            rows["more (staging)"] += 1
    return rows, reasons

def main():
    bank = json.loads(BANK.read_text())
    catalog = json.loads(CATALOG.read_text())
    audit = json.loads(AUDIT.read_text())["resources"]
    items = catalog["items"]
    by_id = {it["id"]: it for it in items}

    if "--coverage" in sys.argv:
        rows, reasons = coverage(bank, catalog, audit)
        total = len(items)
        print(f"coverage: {total} resources · one draft {rows['one']} · two drafts {rows['two']} · "
              f"three or more (the staging 29) {rows['more (staging)']} · none {rows['none']}")
        for r, n in sorted(reasons.items(), key=lambda x: -x[1]):
            print(f"  none — {n} · {r}")
        return

    have = {q["rids"][0] for q in bank["questions"]}
    ids = {q["id"] for q in bank["questions"]}
    no_q = bank.setdefault("noQuestion", {})

    # who may stand in as a distractor: a ready resource whose own sentence does not name itself, once each
    seen_what, pool = {}, []
    for it in items:
        a = audit.get(it["id"], {})
        w = clean_sentence(it.get("what"))
        if a.get("status") != "ready" or not w or names_itself(it, w) or sensitive(it):
            continue
        if w.lower() in seen_what:
            continue
        seen_what[w.lower()] = it["id"]
        pool.append(it)
    dup_of = {}
    first_with = {}
    for it in items:
        w = clean_sentence(it.get("what")).lower()
        if w in first_with:
            dup_of[it["id"]] = first_with[w]
        else:
            first_with[w] = it["id"]


    added = []
    for it in items:
        rid = it["id"]
        if rid in have:
            continue
        a = audit.get(rid, {})
        if a.get("status") == "needs-review":
            no_q[rid] = "crisis or 24/7 content: needs a current authoritative source and a safety review first (field audit)"
            continue
        if a.get("status") == "excluded":
            no_q[rid] = "excluded by the field audit: " + (a.get("excluded_because") or "deprioritized in the finder")
            continue
        if sensitive(it):
            no_q[rid] = "safety-sensitive (crisis, around-the-clock, violence or loss content): held for the same safety review as the audit's crisis list"
            continue
        name = str(it.get("name") or "").strip()
        made = []

        # 1 · WHAT IT IS FOR — its own `what`, against three real resources from a different topic. This is the door:
        #     a member's first question on any resource is its purpose question (pickRound, both halves), and a
        #     resource is Recognised only on it (cpProgress), so a resource with no fair purpose question gets NO
        #     question — a channel question alone would open it on the wrong question and could never
        #     move it past Discovered.
        what = clean_sentence(it.get("what"))
        right = purpose_text(it, what) if a.get("q_purpose") == "yes" else None
        if rid in dup_of:
            pass                                  # its purpose sentence is another resource's; asking it is unfair
        elif right:
            cat = it.get("cat") or ""
            cands = [c for c in pool if c["id"] != rid and (c.get("cat") or "") != cat
                     and clean_sentence(c.get("what")).lower() not in (what.lower(), right.lower())]
            cands.sort(key=lambda c: h("np", rid, c["id"]))
            ds = cands[:3]
            if len(ds) == 3:
                opts = [{"text": right, "right": True}] + [{"text": clean_sentence(d.get("what")), "rid": d["id"]} for d in ds]
                opts.sort(key=lambda o: h("np-order", rid, o["text"]))
                letters = "abcd"
                options, accept = [], []
                for i, o in enumerate(opts):
                    options.append({"id": letters[i], "text": o["text"]})
                    if o.get("right"):
                        accept.append(letters[i])
                qid = qid_for("np", rid, ids)
                if qid not in ids:
                    made.append({
                        "id": qid, "fmt": "name-purpose", "level": "easy", "obj": "purpose", "rids": [rid],
                        "pairs": [[rid, "purpose"]], "prompt": f"What does {name} help with?", "pick": "one",
                        "options": options, "accept": accept,
                        "explain": f"{name}: {what}.",
                        "ev": [{"rid": rid, "f": ["what"]}] + [{"rid": d["id"], "f": ["what"]} for d in ds],
                        "status": "draft", "v": 1, "help": "Pick one.", "scn": qid, "wide": 1,
                    })

        if not made:
            if rid in dup_of:
                no_q[rid] = f"a duplicate: its purpose sentence is the same as {dup_of[rid]}'s, so what it is for cannot be asked fairly"
            elif a.get("q_purpose") != "yes" or not what:
                no_q[rid] = "missing purpose: the field audit does not mark its purpose sentence ready to question"
            elif not right:
                no_q[rid] = "its purpose sentence names the resource or the group it serves, so a what-is-it-for question would test nothing"
            else:
                no_q[rid] = "no fair purpose question: too few real resources from another topic to stand as wrong answers"
            continue

        # 2 · HOW PEOPLE CAN USE IT — its `modality`, choose all that fit. Six labels, so at most three right:
        #     wrong answers at least as many as right ones, or picking everything would pay.
        mods = [m for m in (it.get("modality") or []) if m in MOD_WORD]
        if a.get("q_place") == "yes" and 1 <= len(mods) <= len(MODALITY) // 2 and len(made) < 2:
            qid = qid_for("ch", rid, ids)
            if qid not in ids:
                options = [{"id": "abcdef"[i], "text": w} for i, (k, w) in enumerate(MODALITY)]
                accept = ["abcdef"[i] for i, (k, w) in enumerate(MODALITY) if k in mods]
                said = ", ".join(MOD_WORD[m].lower() for m in [k for k, _ in MODALITY if k in mods])
                made.append({
                    "id": qid, "fmt": "channel", "level": "easy", "obj": "place", "rids": [rid],
                    "pairs": [[rid, "place"]], "prompt": f"How can people use {name}?", "pick": "all",
                    "options": options, "accept": accept,
                    "explain": f"The catalog lists {name} as: {said}.",
                    "ev": [{"rid": rid, "f": ["modality"]}],
                    "status": "draft", "v": 1, "help": "Choose all that fit.", "scn": qid, "wide": 1,
                })
        # No "who can use it" draft: the catalog's eligibility lines overlap — most begin "UW–Madison students" — so a
        # wrong answer drawn from another resource can describe people who may also use this one (the bus pass's
        # "Eligible UW–Madison students" against "Current UW–Madison students, faculty, and staff"), and the
        # addendum's "distractors are real resources that do not fit" cannot be guaranteed from the fields alone.
        no_q.pop(rid, None)
        bank["names"][rid] = name
        bank["questions"].extend(made[:2])
        added.extend(made[:2])

    if added:
        BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n")
    from collections import Counter
    print(f"make_compass_bank_wide: {len(added)} draft questions added "
          f"({dict(Counter(q['fmt'] for q in added))}); bank now {len(bank['questions'])} questions; "
          f"{len(no_q)} resources recorded with no fair question")

if __name__ == "__main__":
    main()
