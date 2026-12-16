#!/usr/bin/env python3
"""make_compass_route.py — BC-12.9, Choose Your Route: three DRAFT conversations, authored here.

The supplement of 4 October 2026, §5: "Navigate a short fictional conversation where new information changes the
available options … use a few meaningful decisions rather than a long simulation. Allow multiple supported endings,
checking a source, and asking for missing information. Keep scenarios within peer-support boundaries. Practice booking
or messaging controls must remain simulations."

What these are, and what they never are:
  * Ordinary, minimal student situations (master prompt §7) — no names, no health detail, no crisis. Every resource
    named is in the catalog, and every ending that says what a service is or how to start quotes that resource's own
    catalog lines, which are its evidence (`ev`): a catalog change withdraws the conversation until it is rewritten.
  * Each turn offers asking for more, checking a source (the resource's own card, shown in the conversation) or acting.
    New information changes the next turn's choices. Endings: full marks for a supported one — every conversation has
    at least two — half for one that fits but takes the choice from the student (booking for them: practice only,
    nothing is booked), none for one that leaves them where they started or promises what the catalog does not say.
  * Each turn carries a hint: the relevant line of a resource's card, quoted (BC-12.13).
  * Ending ids are neutral (e1, e2 …) so nothing about them gives the judgement away before Check.
  * DRAFTS, never approved here: approval belongs to super admins in Admin › Recognition › Badger Compass.
    `node ops/compass_stamp.mjs` stamps them afterwards. Deterministic: a second run adds 0.

    python3 tools/make_compass_route.py
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "repo/modules/compass-bank.json"
CATALOG = ROOT / "repo/modules/resources.json"
HELP = "Choose what you would do at each turn. Press Check when the conversation ends."


def card_line(items, rid, field, label):
    return "%s — %s: %s" % (items[rid]["name"].strip(), label, items[rid][field].strip())


def routes(items):
    wc, os_, bn, cc = "writing-center", "the-open-seat", "basic-needs-request-purposity", "successworks-career-closet"
    W, O, B, C = (items[r] for r in (wc, os_, bn, cc))
    return [
        {
            "id": "route-writing-help", "rids": [wc], "pairs": [[wc, "fit"]],
            "prompt": "A friend asks for help with an application essay. What do you do?",
            "start": "n1",
            "nodes": {
                "n1": {"say": "Someone in your study group messages you: “My scholarship essay is due Friday and I can't tell if it makes any sense.”",
                       "hint": card_line(items, wc, "best", "Good starting point for"),
                       "choices": [{"id": "a", "text": "Ask what kind of help would be most useful", "to": "n2"},
                                   {"id": "b", "text": "Look up what the Writing Center offers", "to": "n3"},
                                   {"id": "c", "text": "Tell them it's probably fine and to send it in", "to": "e4"}]},
                "n2": {"say": "They reply: “I just want someone to read it and tell me whether it flows.”",
                       "hint": card_line(items, wc, "what", "Helps with"),
                       "choices": [{"id": "a", "text": "Book a Writing Center appointment for them right now", "to": "e3"},
                                   {"id": "b", "text": "Mention the Writing Center: its instructors give feedback on applications, and they can book on its page", "to": "e1"},
                                   {"id": "c", "text": "Offer to rewrite the weak parts for them", "to": "e5"}]},
                "n3": {"say": "You open the Writing Center's card.", "show": wc,
                       "hint": card_line(items, wc, "step", "How to connect"),
                       "choices": [{"id": "a", "text": "Share it, and offer to open the booking page together if they'd like", "to": "e2"},
                                   {"id": "b", "text": "Ask what kind of help they're hoping for first", "to": "n2"},
                                   {"id": "c", "text": "Book an appointment for them right now", "to": "e3"}]},
            },
            "ends": {
                "e1": {"credit": 1, "text": "You asked first, then offered something that fits what they want and left the choice with them. The Writing Center's instructors give feedback on applications; the first step is its booking page."},
                "e2": {"credit": 1, "text": "You checked a reliable source and shared it, with an offer they can take or leave. The Writing Center gives feedback on applications, and the first step is its booking page."},
                "e3": {"credit": 0.5, "text": "The Writing Center fits, but booking for someone takes the choice away from them. Offer to do it together instead. This was practice: nothing was booked."},
                "e4": {"credit": 0, "text": "Reassurance alone leaves them where they started. The Writing Center gives feedback at any stage of an application."},
                "e5": {"credit": 0, "text": "Rewriting someone's essay is not the help a peer offers. The Writing Center's instructors give feedback, and the writing stays theirs."},
            },
            "explain": "Ask or check before you act, offer an option that fits, and leave the choice with them. %s %s" % (W["what"].strip(), W["step"].strip()),
            "ev": [{"rid": wc, "f": ["what", "best", "step"]}],
        },
        {
            "id": "route-groceries", "rids": [os_, bn], "pairs": [[os_, "fit"], [bn, "fit"]],
            "prompt": "A friend says money for food is tight this month. What do you do?",
            "start": "n1",
            "nodes": {
                "n1": {"say": "A friend mentions that money is tight this month and they've been skipping meals to make it to payday.",
                       "hint": card_line(items, os_, "best", "Good starting point for"),
                       "choices": [{"id": "a", "text": "Tell them everyone's broke in college", "to": "e5"},
                                   {"id": "b", "text": "Ask whether they'd like to hear about some options on campus", "to": "n2"},
                                   {"id": "c", "text": "Look up The Open Seat", "to": "n3"}]},
                "n2": {"say": "They say: “Sure, as long as it's nothing complicated.”",
                       "hint": card_line(items, bn, "best", "Good starting point for"),
                       "choices": [{"id": "a", "text": "Mention The Open Seat, the student food pantry for groceries and personal-care items, open to any UW–Madison student", "to": "e1"},
                                   {"id": "b", "text": "Mention the Basic Needs Request, for one specific essential item priced at $80 or less", "to": "e2"},
                                   {"id": "c", "text": "Make a pantry appointment for them right now", "to": "e3"}]},
                "n3": {"say": "You open The Open Seat's card.", "show": os_,
                       "hint": card_line(items, os_, "limits", "Check first"),
                       "choices": [{"id": "a", "text": "Make a pantry appointment for them right now", "to": "e3"},
                                   {"id": "b", "text": "Share it, and offer to look at the booking page together if they'd like", "to": "e4"},
                                   {"id": "c", "text": "Ask whether they'd like to hear about options first", "to": "n2"}]},
            },
            "ends": {
                "e1": {"credit": 1, "text": "You asked before offering, then named something that fits: The Open Seat is UW–Madison's student food pantry, open to any UW–Madison student, and appointments are made on its booking page."},
                "e2": {"credit": 1, "text": "That fits too: the Basic Needs Request is a starting point for food and other basic supplies — one specific item priced at $80 or less."},
                "e3": {"credit": 0.5, "text": "The Open Seat fits, but making the appointment for them takes the choice away. Offer to look at the booking page together instead. This was practice: nothing was booked."},
                "e4": {"credit": 1, "text": "You checked a reliable source and shared it, with an offer they can take or leave. The Open Seat is open to any UW–Madison student; the first step is its booking page."},
                "e5": {"credit": 0, "text": "That can sound as if their worry doesn't matter. The Open Seat, the student food pantry, is open to any UW–Madison student."},
            },
            "explain": "Ask before offering, and offer something that fits. The Open Seat: %s %s The Basic Needs Request: %s" % (O["what"].strip(), O["limits"].strip(), B["best"].strip()),
            "ev": [{"rid": os_, "f": ["what", "best", "step", "limits"]}, {"rid": bn, "f": ["what", "best"]}],
        },
        {
            "id": "route-career-fair-clothes", "rids": [cc, bn], "pairs": [[cc, "fit"], [bn, "fit"]],
            "prompt": "A friend has nothing to wear to a career fair. What do you do?",
            "start": "n1",
            "nodes": {
                "n1": {"say": "A friend has a career fair next week and says they don't own anything they could wear to it.",
                       "hint": card_line(items, cc, "limits", "Check first"),
                       "choices": [{"id": "a", "text": "Look up the SuccessWorks Career Closet", "to": "n3"},
                                   {"id": "b", "text": "Tell them the Career Closet has clothes for any student", "to": "e4"},
                                   {"id": "c", "text": "Ask a little more about what they need", "to": "n2"}]},
                "n2": {"say": "They say they need an outfit for the fair, and that they're in Letters & Science.",
                       "hint": card_line(items, cc, "best", "Good starting point for"),
                       "choices": [{"id": "a", "text": "Mention the SuccessWorks Career Closet, where Letters & Science students choose professional clothes for career fairs", "to": "e1"},
                                   {"id": "b", "text": "Mention the Basic Needs Request, which can cover one clothing item priced at $80 or less", "to": "e2"},
                                   {"id": "c", "text": "Promise them the Career Closet will have something in their size", "to": "e5"}]},
                "n3": {"say": "You open the Career Closet's card.", "show": cc,
                       "hint": card_line(items, cc, "limits", "Check first"),
                       "choices": [{"id": "a", "text": "Share the page and let them check whether they qualify", "to": "e3"},
                                   {"id": "b", "text": "Ask which school or college they're in before suggesting it", "to": "n2"},
                                   {"id": "c", "text": "Tell them to just go — it's for everyone", "to": "e4"}]},
            },
            "ends": {
                "e1": {"credit": 1, "text": "You asked first, so you knew it fits: the Career Closet is for UW–Madison Letters & Science students choosing professional clothing for an interview, career fair, internship or job."},
                "e2": {"credit": 1, "text": "That fits too: the Basic Needs Request covers one specific essential item, such as clothing, priced at $80 or less."},
                "e3": {"credit": 1, "text": "Sharing the page with who it is for lets them decide for themselves. The Career Closet is for UW–Madison Letters & Science students."},
                "e4": {"credit": 0, "text": "The catalog says the Career Closet is for UW–Madison Letters & Science students. Check who a service is for before promising it."},
                "e5": {"credit": 0, "text": "Nothing in the catalog says what the Career Closet has in stock. Offer the option and let them check — never promise what a service will have."},
            },
            "explain": "Check who a service is for before you promise it. The Career Closet: %s %s The Basic Needs Request: %s" % (C["what"].strip(), C["limits"].strip(), B["what"].strip()),
            "ev": [{"rid": cc, "f": ["what", "best", "limits"]}, {"rid": bn, "f": ["what", "best"]}],
        },
    ]


def main():
    bank = json.loads(BANK.read_text())
    items = {it["id"]: it for it in json.loads(CATALOG.read_text())["items"]}
    if any(q.get("adv") == "route" for q in bank["questions"]):
        print("make_compass_route: the bank already carries its route drafts — 0 added")
        return 0
    made = []
    for r in routes(items):
        made.append({
            "id": r["id"], "fmt": "route", "level": "hard", "obj": "fit", "rids": r["rids"], "pairs": r["pairs"],
            "prompt": r["prompt"], "help": HELP, "pick": "route", "start": r["start"], "nodes": r["nodes"], "ends": r["ends"],
            "explain": r["explain"], "ev": r["ev"], "status": "draft", "v": 1, "scn": r["id"], "adv": "route",
        })
    bank["questions"].extend(made)
    BANK.write_text(json.dumps(bank, ensure_ascii=False, indent=1) + "\n")
    print("make_compass_route: %d route drafts added (%d turns, %d endings)" % (
        len(made), sum(len(q["nodes"]) for q in made), sum(len(q["ends"]) for q in made)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
