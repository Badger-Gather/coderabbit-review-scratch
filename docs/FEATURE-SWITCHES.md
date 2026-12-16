# Feature switches — the register

Every switch that can turn behaviour on or off is entered here, with an owner.
Owner ruling, 28 November 2026 (item 7 of the GitHub practices review; the full
rule is in DECISIONS.md at the same date).

- A **release** switch hides unfinished work. It is entered here before the
  work that carries it ships, with a removal date, and it is deleted by that
  date — code, setting and this row together.
- An **ops** or **permissioning** switch is long-lived by design. It carries
  "standing" and a review date six months out; by that date its owner looks at
  it again and either keeps it with a new date or removes it.
- The check gate reads this table and reports, naming the switch, when a
  switch has no owner, a release switch has no removal date, or any date has
  passed. Checks report; they never block (owner ruling, 28 November 2026,
  23:50) — the report is what gets the switch fixed.

Adding a switch anywhere in the site without a row here is the defect this
register exists to catch; the gate can only check the rows it is given, so the
row is part of adding the switch.

| Switch | Kind | Owner | Remove by | Review by | Where it lives |
| --- | --- | --- | --- | --- | --- |
| Google sign-in | permissioning | Nicholas Sinn | standing | 2027-05-28 | The site settings switch the sign-in door reads; Google is the normal door, the password a quiet fallback |
| Volunteer email sender | ops | Nicholas Sinn | standing | 2027-05-28 | Event settings; starts off, and a director switches it on |
| Seasonal themes | ops | Nicholas Sinn | standing | 2027-05-28 | seasonal-themes/THEME-REGISTRY.md; a theme is switched on for its season and off after it |
