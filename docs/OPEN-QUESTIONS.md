# Open questions and setup the owner holds

Every question here and the owner's set-up are settled (30 October 2026); the program capabilities after the first
wait for the owner's approval.

## Optional questions

1. ~~**The intranet's general "Coordinator" label.**~~ Resolved 9 Oct 2026: it is no SPILL role until a
   super admin ticks one of the six on the person's intranet page, and a role is never worked out from a
   title (a director may edit a title; only a super admin may give a SPILL role). See `DECISIONS.md`.
2. ~~**Should supporters' offer emails include the screened SPILL text?**~~ Resolved 30 Oct 2026: keep it in the email.
3. ~~When a SPILL is sent, should outstanding offers be cancelled automatically?~~ Resolved 30 Oct 2026: the send step
   lists them, ticked; each ticked one is cancelled with the send and its supporter told. Built.
4. ~~Should a revision request extend the response deadline automatically?~~ Resolved 30 Oct 2026: no.
5. ~~Should the legacy Confidential Operations workbook be restricted further or archived?~~ Resolved 30 Oct 2026:
   left as it is.
6. ~~Should flagged SPILLs ever be purge-eligible?~~ Resolved 30 Oct 2026: only when the person purging includes them.
7. ~~**Testimonials carried over from thebadgerspill.com.**~~ Resolved 30 Oct 2026: all eleven kept as historical
   quotes, wording unchanged.
8. ~~**Who reads testimonials and ratings?**~~ Resolved 30 Oct 2026: today's readers.
9. ~~**How long should applications and uploads be kept?**~~ Resolved 30 Oct 2026: kept, like every record.
10. ~~**The Recognize, Respond, Refer Canvas course link.**~~ Resolved 8 Oct 2026: the onboarding form
   links to the course (`canvas.wisc.edu/enroll/38LCA8`) and to the Badger Supports WIN group. If the
   forms were already published in the editor, add both links there too: published text wins.
11. ~~**Keep the Google Forms open for a while?**~~ Resolved 30 Oct 2026: all stay open during the change-over.
12. ~~**Should a new SPILL Response Coordinator have the role's other tools before confirmation?**~~ Resolved
   30 Oct 2026: yes, as today; only real SPILLs wait.
13. ~~**May a Student Supporter be given staff tools?**~~ Resolved 30 Oct 2026: no; Student Supporters keep to their
   own work. Built.

Each ruling is a row in `docs/DECISIONS.md` › *Owner rulings · 30 October 2026*.

## Program capabilities: built, partial, missing (P S5, mapped 25 October 2026)

The owner's prompt P S5 asks for the first *approved* missing capability to be built end to end. Availability date
ranges and the coverage view were approved and built on 30 October 2026; the rest is the map and a proposal. "Built" means it works locally
with fictional data (`npm test`); none of it is a claim about production.

| Capability | State | Evidence (file:line) | Proposed next slice | Status |
|---|---|---|---|---|
| Supporter onboarding and training | built | `/apply/`, `/join/` and My Forms (`netlify/lib/domain/applicants.mjs`), readiness (`readiness.mjs:98`), practice SPILLs (`practice.mjs`), activation with SSID (`membership.mjs:1`), training sessions from Connect (`training.mjs:30`) | — | — |
| Availability | built | one switch per supporter per year (`membership.setAvailability`), and away dates under Your Account that matching and reminders sent by hand respect (`netlify/lib/domain/away.mjs`, migration 034, `test/away-dates.test.mjs`) | — | approved 30 Oct 2026, live 30 Oct |
| Scheduling (shifts, a rota, finals coverage) | partial | Supporters › Coverage: each day for four weeks, how many can take an offer and who is away (`netlify/lib/domain/coverage.mjs`, `test/coverage.test.mjs`); no shifts or rota; Finals only changes the response window (`settings.mjs` › `program.mode`) | — | approved 30 Oct 2026, built (not published) |
| Assignments, coordination and handoffs | built | claim first (`claims.mjs`), offers and approvals (`assignments.mjs`), overrides (`case-override.mjs`), suspension returns work to the Response Coordinators (`suspension.mjs:42`), Today (`work.mjs`) | a written handoff note when a coordinator takes over a SPILL | proposed |
| Resources and search | built (resources owned by Connect) | catalogue from Connect's export (`resources.mjs`), search (`resources.mjs:119`), public Resources page, portal search (`portal/shell.js:490`), Search All Text (`portal/editor/find.js`) | — (resource changes signalled by Connect: Exchange draft 2) | — |
| Safe templates and forms | built | 42 email templates, 4 editable forms, previews and test sends (`site/shared/email-templates.mjs`, `forms.mjs`, `portal/editor/`) | — | — |
| Reports and exports | partial | workbook reports through the Workbook Sync (`reports.mjs:164`), applicants CSV (`netlify/actions/applicants.mjs:121`), audit and sign-in logs (Operations) | a term summary for directors: counts only (SPILLs by week and topic, response times), no text, no names, the same floors as Email Opens | proposed |
| Future program modules (group sessions, mentoring, other programs on the same platform) | missing | — | decide which program first; each would reuse roles, the queue and the editor | proposed |

**Approved first, 30 October 2026:** availability date ranges (DECISIONS › *Away dates*), live. **Approved second, the same
day:** the coverage view (DECISIONS › *Coverage view*), built. The rest stay proposed until the owner approves one; the owner, 2 Nov 2026: none until SPILL opens.

## Setup only the owner can do (not invented here)

All done, by the owner's word on 30 October 2026 (DECISIONS › *Owner set-up: all done*). The list as it stood is
`git show dc2ac4f:docs/OPEN-QUESTIONS.md`. Still the owner's when the site opens: START-HERE › *Owner actions*.
