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

Adding a switch anywhere in the portal without a row here is the defect this
register exists to catch; the gate can only check the rows it is given, so the
row is part of adding the switch. Per-campus settings are each campus's own;
this register covers the switches the platform itself carries.

| Switch | Kind | Owner | Remove by | Review by | Where it lives |
| --- | --- | --- | --- | --- | --- |
| Development Mode | ops | Nicholas Sinn | standing | 2027-05-28 | Portal Settings; while on, mail delivers only to whoever pressed send and test items are marked |
| Break Mode | ops | Nicholas Sinn | standing | 2027-05-28 | Portal Settings wizard; pauses intake while the service is on a break |
| Decline Pause | ops | Nicholas Sinn | standing | 2027-05-28 | Portal Settings wizard; three declines pause a supporter |
| Strike Recording | ops | Nicholas Sinn | standing | 2027-06-02 | Portal Settings; off by default — when on, a supporter who accepts a SPILL, misses the response deadline and does not notify earns a strike, and reaching the set count emails coordinators an alert (never an automatic suspension or pause) |
| Leadership Applications | ops | Nicholas Sinn | standing | 2027-05-28 | Portal Settings wizard; opens and closes leadership applications |
| Alumni Sign-Ups | ops | Nicholas Sinn | standing | 2027-05-28 | Portal Settings wizard; opens and closes alumni sign-ups |
