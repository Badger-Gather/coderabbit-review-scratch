# Feature switches — the register (template)

Copy this file to `docs/FEATURE-SWITCHES.md` in a site and enter every
switch that can turn behaviour on or off, with an owner. Modelled on
SPILL's register (`docs/FEATURE-SWITCHES.md` there) and its gate.
Owner ruling, 28 November 2026.

- A **release** switch hides unfinished work. It is entered here before
  the work that carries it ships, with a removal date, and it is deleted
  by that date — code, setting and this row together.
- An **ops** or **permissioning** switch is long-lived by design. It
  carries "standing" and a review date six months out; by that date its
  owner looks at it again and either keeps it with a new date or
  removes it.
- The gate (`gates/check-switch-register.mjs`, run by
  `gates/run-gates.mjs`) reads this table and reports, naming the
  switch, when a switch has no kind, no owner, or no removal/review
  date, or any date has passed. Checks report; they never block — the
  report is what gets the switch fixed.

Adding a switch anywhere in the site without a row here is the defect
this register exists to catch; the gate can only check the rows it is
given, so the row is part of adding the switch. Per-campus settings are
each campus's own; this register covers the switches the platform
itself carries.

| Switch | Kind | Owner | Remove by | Review by | Where it lives |
| --- | --- | --- | --- | --- | --- |
| Example Mode | ops | Site owner | standing | 2027-06-30 | Settings; replace this example row with the site's first real switch |
