#!/usr/bin/env python3
"""Build modules/resources.json from the Wellness & Support resource workbook.

    python3 repo/scripts/import_resources.py \
        "docs/sources/Resource Referal Master Resource and Control Sheet.xlsx" \
        repo/modules/resources.json

Re-runnable: point it at a newer workbook and it rebuilds the file. It is the
IMPORT path, not the edit path — once the file is live, resources are edited
through the admin pane or the CSV round-trip, and a saved copy wins over the
repo copy the same way the link registry does.

Two things this script does that reading the sheet alone will not tell you:

1.  THE WORKBOOK'S TAGGING STOPS AT ROW 27.  Rows 28-85 carry no need tag and
    no criterion tag at all — not "No", *blank*, which means "nobody has said"
    rather than "this resource does not serve this need".  Shipping that
    verbatim would leave 58 of 85 resources reachable only by free-text search,
    and filtering by Free would HIDE all 21 food pantries.  So rows 28-85 are
    tagged here from the evidence the sheet itself carries — the description,
    the provider and the link — using the conventions rows 1-27 establish.
    Every one of those readings is in ADDED below with its reason, and the list
    goes to Nicholas in the delivery so he can check it.  ROWS 1-27 ARE NEVER
    TOUCHED: whatever the sheet says about them is what ships.

2.  SEVEN ENTRIES ON THE PAGE ARE NOT IN THE WORKBOOK and predate it — the
    campus police number, three reporting offices and the org's own three
    advisors.  They are in CURATED below.  An import that only read the sheet
    would silently delete the campus police number from a crisis strip.

The conventions rows 1-27 establish, which ADDED follows:

  University_Resource  run by UW-Madison, by ASM, or by a UW student
                       organisation.  AA and NAMI are not; the Student
                       Advisory Board is.
  Free_Resource        no cost to the student for the thing being linked to.
  Confidental          a confidential service.  (The sheet spells it that way;
                       the display label is "Confidential" and the column name
                       is kept so the workbook still matches.)
  In_person            has an in-person option.
  Diet_Eating          eating, exercise and body image — an eating-concern
                       tag, NOT food access.  It sits on Eating Disorders and
                       on UHS, and it is why no food pantry carries it.
  Basic_Needs          material help: food, housing, insurance, equipment.
  Academics            the resource names academic impact or academic support.
  Support_Group        the resource offers groups, peer connection or
                       community space.

  LGBTQIA_Care is the one place this reading differs from the author's IN KIND,
  and it is deliberate.  She applied it to 27 of the 27 rows she tagged, so on
  her convention it means "appropriate for LGBTQIA students" and would land on
  all 85 — at which point it stops being a filter and returns everything.  Rows
  28-85 therefore carry it only where the resource is LGBTQIA-specific or names
  LGBTQIA people in its own description.  Rows 1-27 keep hers untouched, so the
  tag is not uniform across the file.  That asymmetry is real, it is reported
  rather than smoothed over, and it is Wellness & Support's to settle.
"""
import json
import re
import sys
import unicodedata

import openpyxl

# --------------------------------------------------------------------------
# Vocabulary.  Order is the workbook's own column order.
# --------------------------------------------------------------------------
NEED_LABELS = {
    "Basic_Needs": "Basic needs",
    "Animal_Supports": "Animal supports",
    "Therapy_Counseling": "Therapy and counselling",
    "LGBTQIA_Care": "LGBTQIA care",
    "Diet_Eating": "Eating and body image",
    "Anxiety": "Anxiety",
    "Domestic_Abuse": "Domestic abuse",
    "Disability_Support": "Disability support",
    "Bullying": "Bullying",
    "Survivor_Services": "Survivor services",
    "Support_Group": "Support groups",
    "Alcohol_Drinking": "Alcohol and drinking",
    "Stress": "Stress",
    "Depression": "Depression",
    "Academics": "Academics",
    "Legal Aid": "Legal aid",
    "Housing": "Housing",
    "Financial_Aid": "Financial aid",
    "Mentorship": "Mentorship",
    "Career_Services": "Career services",
    "Child_Care": "Child care",
    "Mind_Body": "Mind and body",
}
# The sheet spells it "Confidental".  Keep the column name, fix the label.
CRIT_LABELS = {
    "Confidental": "Confidential",
    "In_person": "In person",
    "University_Resource": "University resource",
    "Free_Resource": "Free",
}

# --------------------------------------------------------------------------
# Rows 28-85, tagged from the evidence the sheet carries.  Keyed by the
# resource name exactly as the workbook spells it (trailing spaces stripped).
# --------------------------------------------------------------------------
ADDED = {
 "Gender and Sexuality Campus Center": (
   ["LGBTQIA_Care", "Support_Group"],
   ["In_person", "University_Resource", "Free_Resource"],
   "A UW centre whose stated purpose is education, outreach, advocacy and "
   "resources for LGBTQ+ student communities, with a physical space on campus."),
 "Multicultural Student Center": (
   ["Support_Group"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Its own words are support, advocacy and co-curricular experiences for "
   "students of colour — the support-and-community sense the sheet uses."),
 "International Student Services": (
   ["Academics"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Advising is the described work, and advising on enrolment and status is "
   "the academic sense the sheet already uses. Not tagged Legal aid: ISS "
   "advises on immigration compliance, it does not give legal advice."),
 "Indigenous Student Center": (
   ["Support_Group", "Academics", "Career_Services"],
   ["In_person", "University_Resource", "Free_Resource"],
   "The description names academic, professional and social opportunities; "
   "the three map to Academics, Career services and Support groups."),
 "Asian Pacific Islander Desi American Student Center": (
   ["Support_Group", "Academics", "Career_Services"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Same three words as the other identity centres — academic, professional "
   "and social programmes — plus belonging, which is the support sense."),
 "Latinx Cultural Center": (
   ["Support_Group", "Academics", "Career_Services"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Academic, professional and social opportunities, and communities of "
   "support, both in the centre's own mission sentence."),
 "Black Cultural Center": (
   ["Support_Group", "Academics"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Names academic and social support and community building. No Career "
   "services: unlike its three sibling centres it does not name professional "
   "programming, so it is not tagged for it."),
 "University Veteran Services": (
   ["Financial_Aid"],
   ["In_person", "University_Resource", "Free_Resource"],
   "The described work is education benefits, GI Bill certification and the "
   "effect of benefits on other financial aid — Financial aid on the sheet's "
   "own reading."),
 "First-Generation Badgers": (
   ["Support_Group"],
   ["In_person", "University_Resource", "Free_Resource"],
   "'Opportunities for students to connect with one another' is peer "
   "connection. Not tagged Mentorship: first-gen programmes usually mentor, "
   "but this description does not say so and the tag would be my assumption."),
 "Therapy for Black Girls": (
   ["Therapy_Counseling"],
   ["In_person"],
   "A therapist directory, tagged the way the sheet already tags Psychology "
   "Today — Therapy and counselling, in person, and neither free nor "
   "confidential, because a directory is a route to paid care, not a service."),
 "Therapy for Black Men": (
   ["Therapy_Counseling"],
   ["In_person"],
   "Same shape as Psychology Today and Therapy for Black Girls: a directory "
   "of multiculturally competent care, not a service itself."),
 "Inclusive Therapists": (
   ["Therapy_Counseling", "LGBTQIA_Care", "Disability_Support"],
   ["In_person"],
   "A directory, on the Psychology Today pattern. LGBTQIA care and Disability "
   "support because it names 2SLGBTQIA+, Neurodivergence and Disability "
   "Justice in its own description."),
 "National Queer and Trans Therapists of Color Network": (
   ["Therapy_Counseling", "LGBTQIA_Care"],
   ["In_person"],
   "A directory whose stated purpose is mental health for queer and trans "
   "people of colour."),
 "BIPOC Mental Health Resource Guide": (
   ["Therapy_Counseling"],
   ["Free_Resource"],
   "A free reference guide rather than a service — Therapy and counselling "
   "because it is a guide to mental-health care, Free because the guide costs "
   "nothing. No in-person and nothing confidential: it is a PDF."),
 "The Trevor Project": (
   ["Therapy_Counseling", "LGBTQIA_Care", "Anxiety", "Stress", "Depression"],
   ["Confidental", "Free_Resource"],
   "A 24/7 crisis line, tagged on the pattern the sheet already uses for "
   "Crisis Text Line and 988 — confidential and free, no in-person — narrowed "
   "to what its own description names."),
 "LGBT National Help Center": (
   ["LGBTQIA_Care", "Support_Group"],
   ["Confidental", "Free_Resource"],
   "Its own words are peer counselling, information and referrals. Support "
   "groups rather than Therapy and counselling, because peer counselling is "
   "not therapy and the sheet keeps that line elsewhere."),
 "The Trans Lifeline": (
   ["LGBTQIA_Care", "Support_Group", "Financial_Aid"],
   ["Confidental", "Free_Resource"],
   "Peer support for trans people in crisis and, in its own words, emotional "
   "AND FINANCIAL support — which is the only Financial aid tag in the file "
   "that is not a university office."),
 "Off-Campus Mental Health Care": (
   ["Therapy_Counseling"],
   ["Confidental", "In_person", "University_Resource", "Free_Resource"],
   "A UHS care-manager service that finds community providers and low-cost "
   "options. Tagged as UHS services are tagged. Not tagged Financial aid: "
   "helping with insurance is not aid."),
 "McBurney Disability Resource Center": (
   ["Disability_Support", "Academics"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Disability support is the centre's name and purpose; Academics because "
   "the described mechanism is classroom accommodations."),
 "RecWell": (
   ["Mind_Body", "Stress", "Support_Group"],
   ["In_person", "University_Resource", "Free_Resource"],
   "The clearest Mind and body tag in the file: mindfulness, meditation and "
   "mindful breathing, described as being for stress reduction. Group "
   "sessions are named, so Support groups too."),
 "Greater University Tutoring Service": (
   ["Academics", "Mentorship"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Academics is explicit — tutoring and study skills. Mentorship is the "
   "weaker of the two: GUTS is students teaching students, which is the "
   "closest thing in the file to peer mentoring, but strike it if you read "
   "Mentorship as meaning a named mentor rather than peer tutoring."),
 "Career Exploration Center": (
   ["Career_Services", "Academics"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Career and academic options, both named in the first sentence."),
 "Basic Needs Resources": (
   ["Basic_Needs", "Housing", "Financial_Aid"],
   ["In_person", "University_Resource", "Free_Resource"],
   "The Basic Needs Team's own sentence is food, housing and insurance, and "
   "the second link is emergency financial support. All three tags are the "
   "resource quoting itself."),
 "Law For Learners": (
   ["Legal Aid"],
   ["Confidental", "University_Resource", "Free_Resource"],
   "The file's only unambiguous Legal aid entry — its own description is "
   "free, confidential legal support for Universities of Wisconsin students. "
   "No In person: the description does not say consultations are in person."),
 "Student Health Insurance Plan": (
   ["Basic_Needs"],
   ["University_Resource"],
   "UW's own Basic Needs Team lists insurance beside food and housing, so "
   "insurance is Basic needs on the sheet's reading. NOT Free: SHIP is a paid "
   "plan, and marking it free would be the filter telling a student "
   "something untrue about money."),
 "DoIT Computer Lending Program": (
   ["Academics", "Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Laptops and hotspots lent at no cost, described as supporting academic "
   "needs. Basic needs in the equipment-access sense the Basic Needs Team "
   "uses; strike it if you read Basic needs as food and housing only."),
 "Tenant Resource Center": (
   ["Housing", "Legal Aid"],
   ["In_person", "Free_Resource"],
   "Housing is explicit — housing justice is the mission sentence. Legal aid "
   "because tenant-rights counselling is legal information; strike it if you "
   "would rather Legal aid meant a lawyer."),
 "The Open Seat": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Free produce, dairy, hygiene and canned goods for UW students, run by "
   "ASM, with a room number. Not Eating and body image: that tag is about "
   "eating concerns, not food access."),
 "BadgerFare": (
   ["Basic_Needs", "Financial_Aid"],
   ["University_Resource", "Free_Resource"],
   "Food insecurity support that pays $75 to a Wiscard — material help and "
   "money, so both tags."),
 "FoodShare": (
   ["Basic_Needs", "Financial_Aid"],
   ["Free_Resource"],
   "Cash benefits on a card for groceries. Not a university resource: "
   "FoodShare is a state programme and the UW page is guidance about it."),
 "Nutrition Access Program": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "Frozen meals at no cost to any UW student, from Housing Dining."),
 "Slow Food UW": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "A UW student organisation providing food to the campus community."),
 "Food Recovery Network": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "A UW student organisation running free community meals."),
 "The People's Farm": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "A UW student organisation whose food is given back to the community free."),
 "Free Food Alert": (
   ["Basic_Needs"],
   ["In_person", "University_Resource", "Free_Resource"],
   "A UW programme that says where free food is on campus."),
}

# The 23 community food pantries, rows 63-85.  The sheet gives a name and a
# link and nothing else for every one of them — no description, no location,
# no hours — so their cards carry a name and a link and are not padded out.
PANTRY_WHY = (
   "A community food pantry: Basic needs, in person, free. The sheet carries "
   "no description, location or hours for any of these 23, so the card shows "
   "the name and the link and nothing else rather than inventing copy.")
PANTRY_WHY_PLACEMENT = (
   "Tagged as a food pantry on the link path and its place in the sheet's "
   "pantry block rather than on the name, which does not say pantry. Worth "
   "your eye.")
PANTRIES = [
 "The Keep Food Pantry", "Bethel Food Pantry",
 "Fritz Food Pantry, Goodman Community Center", "Islamic Center of Madison",
 "Lussier Community Education Center", "Neighborhood House Food Pantry",
 "Social Justice Center, Willy Street Pantr", "Wil-Mar Neighborhood Center",
 "Bayview Food Pantry", "Catholic Multicultural Center Food Pantry",
 "Good Shepherd Food Pantry", "Kennedy Heights Community Center Food Pantry",
 "Meadowwood Neighborhood Center", "Saint Mark’s Food Pantry",
 "Solomon’s Food Pantry", "PHamily Dinner at Pres House",
 "Allied Food Pantry", "Extended Hands Pantry",
 "Grace Episcopal Church Food Pantry", "Lakeview Lutheran Church Food Pantry",
 "Mount Zion Baptist Church", "Saint Vincent’s Food Pantry",
 "The River Food Pantry Curbside Pickup",
]
PANTRY_BY_PLACEMENT = {
 "Islamic Center of Madison", "Meadowwood Neighborhood Center",
 "Mount Zion Baptist Church", "Wil-Mar Neighborhood Center",
 "Kennedy Heights Community Center Food Pantry",
}
for _p in PANTRIES:
    ADDED[_p] = (["Basic_Needs"], ["In_person", "Free_Resource"],
                 PANTRY_WHY + (" " + PANTRY_WHY_PLACEMENT
                               if _p in PANTRY_BY_PLACEMENT else ""))

# --------------------------------------------------------------------------
# On the page before the workbook existed, and not in it.  An import that read
# only the sheet would delete the campus police number from the crisis strip.
# Wording and numbers are the ones already shipping, which came from the
# public site.
# --------------------------------------------------------------------------
CURATED = [
 {"id": "uwpd", "name": "UW–Madison Police Department",
  "url": "https://uwpd.wisc.edu/", "phone": "608-264-2677",
  "what": "Campus police for reports and safety concerns. Call 911 in an emergency.",
  "needs": ["Survivor_Services", "Domestic_Abuse", "Bullying"],
  "criteria": ["In_person", "University_Resource", "Free_Resource"],
  "urgent": True},
 {"id": "osas", "name": "Office of Student Assistance and Support",
  "url": "https://osas.wisc.edu/", "phone": "608-263-5700",
  "what": "The office to call when something has gone wrong and you are not sure who handles it.",
  "needs": ["Basic_Needs", "Academics"],
  "criteria": ["In_person", "University_Resource", "Free_Resource"]},
 {"id": "titleix", "name": "Title IX / Compliance Office",
  "url": "https://compliance.wisc.edu/titleix/", "phone": "608-265-6018",
  "what": "Reports of sex discrimination, sexual harassment and sexual violence.",
  "needs": ["Survivor_Services", "Domestic_Abuse", "Bullying"],
  "criteria": ["In_person", "University_Resource", "Free_Resource"]},
 {"id": "conduct", "name": "Office of Student Conduct",
  "url": "https://conduct.students.wisc.edu/", "phone": "",
  "what": "Non-academic misconduct reports and the process that follows one.",
  "needs": ["Bullying", "Academics"],
  "criteria": ["In_person", "University_Resource", "Free_Resource"]},
 {"id": "advisor-uhs", "name": "Badger Supports UHS Advisor",
  "url": "mailto:valerie.donovan@wisc.edu", "phone": "",
  "what": "Our advisor at University Health Services.",
  "needs": [], "criteria": ["University_Resource", "Free_Resource"], "ours": True},
 {"id": "advisor-board", "name": "Badger Supports Board Advisor",
  "url": "mailto:nicholas@badgersupports.org", "phone": "",
  "what": "Board Alumni Advisor to Badger Supports.",
  "needs": [], "criteria": ["Free_Resource"], "ours": True},
 {"id": "directors", "name": "The directors",
  "url": "mailto:directors@badgersupports.org", "phone": "",
  "what": "The shared inbox the directorate leads read.",
  "needs": [], "criteria": ["Free_Resource"], "ours": True},
]

# Phone numbers already on the page, carried onto their workbook rows.  The
# workbook has no phone column at all; these came from the public site.
PHONES = {
 "Mental Health Services": "608-265-5600 (option 9)",
 "University Survivor Services": "608-265-5600 (option 3)",
 "McBurney Disability Resource Center": "608-263-2741",
 "RecWell": "608-262-8244",
}
# Pinned above the finder and never filtered.  Someone in a hurry should not
# have to pick a need to reach a crisis number.
URGENT = ["mental-health-services", "university-survivor-services", "uwpd",
          "988-suicide-crisis-lifeline", "crisis-text-line"]


def slug(s):
    s = unicodedata.normalize("NFKD", str(s)).encode("ascii", "ignore").decode()
    s = re.sub(r"[^a-zA-Z0-9]+", "-", s).strip("-").lower()
    return re.sub(r"-{2,}", "-", s)[:48]


# In the sheet, "Here" is a hyperlink.  Pasted out as text it becomes a sentence
# pointing at nothing — "Learn More: Here." — on 16 of the 85 rows, and the card
# already carries that very link.  Dropping the dangling half is presentation,
# not editing: no wording that means anything is changed, and the destination
# survives as the card's own link.
DANGLING = re.compile(
    r"\s*(?:learn|view|read|more)\s*(?:more)?\s*(?:information)?\s*:?\s*here\.?\s*$",
    re.I)
# A phone number written into a description is unreachable — it is not a link and
# a tel: cannot be built from prose.  The first clearly-shaped number is promoted
# to the phone field so it is tappable and searchable; the description keeps it
# too, because trimming someone else's sentence to avoid a repeat is editing.
PHONE_IN_TEXT = re.compile(
    r"(?:^|[^\d])((?:1[-\s.])?(?:\(?\d{3}\)?[-\s.])?\d{3}[-\s.]\d{4})(?!\d)")


def clean_what(text):
    """Squash the sheet's paragraph breaks and drop a dangling link sentence."""
    t = re.sub(r"\s*\n+\s*", " ", str(text or "")).strip()
    t = re.sub(r"\s{2,}", " ", t)
    prev = None
    while prev != t:                       # "Learn More:Here." then a stray "."
        prev = t
        t = DANGLING.sub("", t).strip()
    return t


def main(xlsx, out):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ws = wb["Sheet1"]
    rows = list(ws.iter_rows(values_only=True))
    hdr = [h for h in rows[0] if h is not None]
    needs_cols = [c for c in hdr if c in NEED_LABELS]
    crit_cols = [c for c in hdr if c in CRIT_LABELS]
    assert len(needs_cols) == 22 and len(crit_cols) == 4, (needs_cols, crit_cols)

    items, report, sheet_counts, lifted = [], [], {}, []
    seen_ids = set()
    for raw in rows[1:]:
        d = dict(zip(hdr, raw))
        name = str(d.get("Resource") or "").strip()
        if not name:
            continue
        yes = lambda k: str(d.get(k)).strip().lower() == "yes"
        need = [c for c in needs_cols if yes(c)]
        crit = [c for c in crit_cols if yes(c)]
        for c in needs_cols:
            sheet_counts[c] = sheet_counts.get(c, 0) + (1 if yes(c) else 0)
        for c in crit_cols:
            sheet_counts[c] = sheet_counts.get(c, 0) + (1 if yes(c) else 0)
        added = ADDED.get(name)
        if added and not need and not crit:
            need, crit, why = added
            # CANONICAL ORDER, always the workbook's column order.  ADDED is written
            # in whatever order reads best in the source, and the admin pane rebuilds
            # a row's tags in vocabulary order when it saves — so an untouched row
            # round-tripped through the CSV reported "needs changed" when only the
            # order differed.  A round-trip that changes nothing must say nothing.
            need = [c for c in needs_cols if c in need]
            crit = [c for c in crit_cols if c in crit]
            report.append({"name": name, "needs": need, "criteria": crit, "why": why})
        elif added:
            raise SystemExit(
                "%r is tagged in the workbook now — remove it from ADDED rather "
                "than letting a reading overwrite the owner's own tags." % name)
        rid = slug(name)
        assert rid not in seen_ids, "duplicate id %r" % rid
        seen_ids.add(rid)
        url = str(d.get("Time/Link to Where to Time") or "").strip()
        # One row carries several links separated by commas; the first is the
        # destination and the rest are named in the description already.
        # "Time/Link to Where to Time" is a DUAL-PURPOSE column and three rows use the
        # other half of it: Crisis Text Line, 988 and DAIS carry "24/7", which is the
        # opening hours, not a broken link.  Reading the column as a URL turned those
        # three into invalid addresses and the save validator refused the whole list.
        # A cell that does not look like a URL is hours.
        if re.match(r"https?://", url):
            url = url.split(",")[0].strip()
            hours = ""
        else:
            hours, url = url, ""
        what = clean_what(d.get("Description"))
        phone = PHONES.get(name, "")
        if not phone:
            m = PHONE_IN_TEXT.search(what)
            if m:
                phone = m.group(1).strip()
                lifted.append((name, phone))
        items.append({
            "id": rid,
            "name": name,
            "url": url,
            "hours": hours,
            "what": what,
            "where": re.sub(r"\s+", " ", str(d.get("Location") or "")).strip(),
            "phone": phone,
            "needs": need,
            "criteria": crit,
        })
    curated_ids = set()
    for c in CURATED:
        assert c["id"] not in seen_ids, "curated id collides with a sheet row: %s" % c["id"]
        seen_ids.add(c["id"])
        curated_ids.add(c["id"])
        items.append(dict(c, where="", src="curated"))
    for it in items:
        it.setdefault("src", "workbook")
        if it["id"] in URGENT:
            it["urgent"] = True

    # A need with no resource behind it is not drawn: a heading over an empty
    # room is worse than no heading, which is the rule area sections already
    # follow.  The ones that drop out are named in the report.
    live = lambda col: sum(1 for it in items if col in it["needs"])
    needs = [{"id": c, "label": NEED_LABELS[c], "n": live(c)}
             for c in needs_cols if live(c)]
    dropped = [NEED_LABELS[c] for c in needs_cols if not live(c)]
    crits = [{"id": c, "label": CRIT_LABELS[c],
              "n": sum(1 for it in items if c in it["criteria"])}
             for c in crit_cols]

    data = {
        "title": "Resources",
        "note": "Where to point someone when they need more than peer support. "
                "Pick what someone needs, then narrow it down. The crisis "
                "numbers stay at the top and no filter removes them.",
        "reviewNote": "Wellness & Support owns this list. The tagging came from "
                      "their resource workbook, and anything added or retagged "
                      "here should go back to them so the two stay in step.",
        "publicUrl": "https://www.badgersupports.org/resources/health",
        "provenance": {
            "source": "Resource Referal Master Resource and Control Sheet",
            "owner": "Wellness & Support",
            "imported": "2026-07-28",
            "sheetRows": sum(1 for it in items if it["src"] == "workbook"),
            "curated": sorted(curated_ids),
            "note": "The workbook tags its first 27 rows. The remaining 58 were "
                    "tagged from the description, provider and link each row "
                    "carries; the workbook's own counts are kept below as they "
                    "stood on import.",
            "sheetCounts": sheet_counts,
        },
        "images": "The workbook points at Google-hosted images that need a "
                  "Google session; every one returns 403 to a signed-out "
                  "reader, so the list ships without them.",
        "needs": needs,
        "criteria": crits,
        "items": items,
    }
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write("\n")

    print("wrote %s — %d resources (%d from the sheet, %d carried over)"
          % (out, len(items), data["provenance"]["sheetRows"], len(CURATED)))
    print("needs drawn: %d   not drawn (no resource behind them): %s"
          % (len(needs), ", ".join(dropped) or "none"))
    print("\n--- what was tagged that the sheet left blank (%d rows) ---" % len(report))
    for r in report:
        print("\n%s\n  needs: %s\n  filters: %s\n  why: %s"
              % (r["name"], ", ".join(NEED_LABELS[n] for n in r["needs"]) or "(none)",
                 ", ".join(CRIT_LABELS[c] for c in r["criteria"]) or "(none)", r["why"]))
    print("\n--- phone numbers lifted out of a description so they are tappable (%d) ---"
          % len(lifted))
    for nm, ph in lifted:
        print("  %-42s %s" % (nm, ph))
    print("\n--- counts: the sheet as imported, then as shipped ---")
    for c in needs_cols + crit_cols:
        label = NEED_LABELS.get(c) or CRIT_LABELS[c]
        n = live(c) if c in NEED_LABELS else sum(1 for it in items if c in it["criteria"])
        print("  %-24s sheet %3d   shipped %3d" % (label, sheet_counts[c], n))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
