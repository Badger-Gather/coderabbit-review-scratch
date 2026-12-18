/* The program zone from the campus config (multi-campus Phase 1, W3): the zone every day
 * boundary, morning email and deadline display uses is the campus config's, and the day-boundary
 * helpers give the same answer in a second zone — the full second-zone run of the suite is the
 * staging-campus proof (W9), where the generated module is the example campus's. */

import test from "node:test";
import assert from "node:assert/strict";
import { PROGRAM_TZ, localDay, localHour, programYearLabel } from "../site/shared/time.mjs";
import { CAMPUS } from "../site/shared/campus.generated.mjs";
import { programTime } from "../netlify/lib/morning.mjs";

test("the program zone is the campus config's zone", () => {
  assert.equal(PROGRAM_TZ, CAMPUS.timeZone);
  assert.equal(PROGRAM_TZ, "America/Chicago");
});

test("the morning hour is read in the program zone", () => {
  // 2026-10-14T14:30:00Z is 09:30 in America/Chicago (CDT).
  const m = programTime(new Date("2026-10-14T14:30:00Z"));
  assert.equal(m.day, "2026-10-14");
  assert.equal(m.hour, 9);
});

test("day boundaries follow the zone they are given, not one fixed zone", () => {
  // 2026-10-14T04:30:00Z is Oct 14 in New York (00:30 EDT) and Oct 13 in Chicago (23:30 CDT).
  const instant = new Date("2026-10-14T04:30:00Z");
  assert.equal(localDay(instant, "America/New_York"), "2026-10-14");
  assert.equal(localDay(instant, "America/Chicago"), "2026-10-13");
  assert.equal(localHour(instant, "America/New_York"), 0);
  assert.equal(localHour(instant, "America/Chicago"), 23);
  assert.equal(localDay(instant), localDay(instant, CAMPUS.timeZone));
});

test("the program year turns at the campus's academic-year start month", () => {
  assert.equal(programYearLabel(new Date("2026-08-15T12:00:00Z")), "2026-27");
  assert.equal(programYearLabel(new Date("2026-06-15T12:00:00Z")), "2025-26");
});
