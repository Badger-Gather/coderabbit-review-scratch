/* GENERATED from docs/CHANGELOG.md by ops/changelog.mjs — do not edit by hand.
 * The [Unreleased] period only: work in progress, kept with the source document and never
 * published (the split, 15 November 2026; ops/artifact.mjs › INTERNAL). */

export const CHANGELOG_UNRELEASED = [
  {
    "heading": "[Unreleased]",
    "intro": [
      "Built and checked in the repository; not yet published."
    ],
    "categories": [
      {
        "name": "Added",
        "bullets": [
          "The Choose Supporters list now shows a Supporter's recent sensitive load: a Supporter who accepted a SPILL on a sensitive topic (the cases.sensitive_topics list; the five sensitive topics where no list is stored) in the last 30 days carries a heart mark with the count beside their name, and pressing it shows the count and the most recent date. A Supporter with no sensitive SPILL in the window shows nothing. The mark is display only — it never holds an offer, never skips a Supporter, and records nothing new; it reads assignments already on file, counts and dates only.",
          "Supporter check-ins after sensitive SPILLs (migration 087): when a SPILL whose primary or secondary topic is on the sensitive-topics list closes — by the final send, by a Coordinator closing it by hand, or by a leadership review closing it — the Coordinator who held it is prompted on Today and on the SPILL's page to check in with each Supporter who accepted it. The list is a setting (cases.sensitive_topics, under Settings › Workflow), seeded with suicide, self-harm, violence, abuse and sexual assault. Recording a check-in stores who recorded it and when, and nothing else.",
          "Confidential concerns (migration 086): any Student Supporter or Coordinator can file a concern about an assignment, a response, or program practices from the portal's More menu, on the Appendix G.6 form — what the concern is about, a description, and the follow-up field (Y, N, or the anonymous option). Concerns go to leadership only: no Coordinator role can read them, the two concern permissions are fixed to the Associate Director's set so a permission change cannot widen them, no email is sent, and nothing is written to the audit log. An anonymous filing stores no name, and the database refuses an anonymous row that carries one. Leadership reads concerns from Leadership Review and marks each handled, which records who and when on the concern itself.",
          "A version number for the site, under the convention recorded at the head of this changelog: package.json carries it, the commit that ships is tagged with it (v1.0.0 names the live state of 28 November 2026), and each publish is recorded in PUBLISHES.md — date, version, commit, Netlify deploy, migration level.",
          "The build stamps every build with its version, commit, build time, deploy context and highest migration. Operations › Health shows the stamp, with the database's own applied migration level beside the build's, so a publish whose migrations have not run shows as only partly applied. The Version History page names the current version at its head.",
          "Two monthly workload caps for matching (migration 085): matching.max_assignments_per_month (seeded 1 — the draft policies' about one assignment per month) and matching.max_sensitive_per_month (seeded 0, no limit — the drafts name no number) sit beside matching.max_open_assignments under Operations › Settings › How offers go out, and in the settings list. Both count the assignments a supporter accepted in the current calendar month; a supporter at a cap is offered no more until the month turns. A sensitive assignment is one whose primary or secondary topic is on the cases.sensitive_topics list, seeded with suicide, self-harm, violence, abuse and sexual assault.",
          "A check keeps the three records in step: the suite fails when package.json, the changelog's newest entry and PUBLISHES.md disagree about the current version."
        ]
      }
    ]
  }
];
