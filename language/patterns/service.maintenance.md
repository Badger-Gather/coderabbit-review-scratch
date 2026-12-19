# Pattern `service.maintenance` — Scheduled maintenance

- **Purpose:** a planned interruption is announced before it happens. The wording states what will be unavailable, when, for how long if that is a fact, and what is unaffected.
- **Used in:** site banner (environment layer, generated — never hand-typed per page); email where the audience is administrators.
- **Structure:** (1) what is unavailable; (2) the window, with dates written out and the timezone named; (3) what still works; (4) where status will be posted.
- **Default wording:** `{{product_name}} will be unavailable on {{maintenance_date}} from {{start_time}} to {{end_time}} {{timezone_label}} for planned maintenance. {{unaffected_line}}`
- **Variables:** `product_name`, `maintenance_date` (written out), `start_time`, `end_time`, `timezone_label` (registry: "Central time"), `unaffected_line` (one sentence naming what still works — or the explicit fact that nothing else is affected).
- **Tone:** corporate or product tone; advance notice is a fact delivered early, not an apology campaign.
- **Product examples:** none of the three products has a documented maintenance notice — recorded as **[new]**. The generation rule (one notice, every page, from configuration) follows SPILL's practice-portal marking model: a notice can never be forgotten on one page or left behind on another (proposal §7.1, layer 4).
- **Alternatives:** a short-notice variant drops slot 3 only where nothing is unaffected — it must then say the whole service is unavailable, plainly.
- **Accessibility:** a banner is announced politely once per page, is dismissible only where dismissal cannot hide a current outage, and never relies on colour; the same facts exist as static content on a status or help page for anyone who missed the banner.
- **Common mistakes:** "We will be performing maintenance" with no window; an end time that is a hope stated as a fact (if the end is not known, slot 2 gives the start and says updates will be posted at the named place); leaving the banner up after the window (a V4 falsehood the generation rule prevents).
- **Do not use when:** the interruption is unplanned (use `service.interruption` — different facts, different first line); only one feature is affected and the rest of the service is up (name the feature in slot 1 and keep the banner off unaffected areas where the system can scope it).
- **Review class:** O.
- **Editable layer:** layer 4 (environment notices) — generated from configuration; the wording is this layer-1 pattern.
- **Approval:** approved with the language system, 3 December 2026.
