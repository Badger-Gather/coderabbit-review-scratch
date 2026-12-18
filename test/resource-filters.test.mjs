/* The Resources page's filter groups (site/shared/resource-filters.mjs): Connect's Cost, Eligibility, Availability,
 * Access and Location, combined as Connect combines them, every word an editable key; and `availability` kept from
 * the export only when Connect sends it (netlify/lib/domain/resources.mjs › projectResource). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { RESOURCE_FILTERS, NOT_SPECIFIED, passesFilters, offeredFilters } from "../site/shared/resource-filters.mjs";
import { FIELD_BY_KEY } from "../site/shared/registry.mjs";
import { projectResource } from "../netlify/lib/domain/resources.mjs";
import { sha256Hex, canonicalJson } from "../netlify/lib/crypto.mjs";

const res = (id, { cost, audience, availability, modality, campus } = {}) =>
  ({ id, name: id, cost: cost ? { code: cost, note: null } : null, audience: audience || [], availability, modality: modality || [], location: campus ? { campus } : null });
const CATALOG = [
  res("uhs", { cost: "free", audience: ["students"], availability: ["24_7", "weekdays"], modality: ["in_person", "phone"], campus: "on_campus" }),
  res("text-line", { cost: "free", audience: ["general_public"], availability: ["24_7"], modality: ["text"], campus: "national" }),
  res("gym", { cost: "paid", audience: ["undergraduates", "graduate_students"], availability: ["evenings"], modality: ["in_person"], campus: "on_campus" }),
  res("tutoring", { cost: "unknown", audience: ["students"], availability: ["semester_schedule"], modality: ["virtual"], campus: "on_campus" }),
  res("clinic", { cost: "varies", audience: ["faculty_staff"], modality: ["chat"], campus: "madison_community" }),
];
const pick = (spec) => Object.fromEntries(Object.entries(spec).map(([g, ids]) => [g, new Set(ids)]));
const ids = (spec) => CATALOG.filter((r) => passesFilters(r, pick(spec))).map((r) => r.id);

test("any option within a group, every group across them", () => {
  assert.deepEqual(ids({}), CATALOG.map((r) => r.id), "nothing pressed shows everything");
  assert.deepEqual(ids({ cost: ["paid", "varies"] }), ["gym", "clinic"]);
  assert.deepEqual(ids({ cost: ["free"], when: ["always"] }), ["uhs", "text-line"]);
  assert.deepEqual(ids({ cost: ["free"], when: ["always"], where: ["national"] }), ["text-line"]);
  assert.deepEqual(ids({ how: ["text"] }), ["text-line", "clinic"], "Text or Chat takes either");
  assert.deepEqual(ids({ how: ["online"] }), ["tutoring"], "Online is Connect's `virtual`");
});

test("Not Specified means none of the group's options, not an empty field", () => {
  // `semester_schedule` answers none of 24/7, Weekdays, Evenings, Weekends, so it is reachable through Not Specified.
  assert.deepEqual(ids({ when: [NOT_SPECIFIED] }), ["tutoring", "clinic"]);
  assert.deepEqual(ids({ cost: [NOT_SPECIFIED] }), ["tutoring"], "Connect's `unknown` cost is not one of the options");
  assert.deepEqual(ids({ who: [NOT_SPECIFIED] }), ["clinic"]);
  assert.deepEqual(ids({ cost: ["paid", NOT_SPECIFIED] }), ["gym", "tutoring"]);
  // Location has no Not Specified: pressing it anyway matches nothing rather than everything.
  assert.deepEqual(ids({ where: [NOT_SPECIFIED] }), []);
  // Every resource is reachable through every group but Location (whose every resource carries one of its three).
  for (const g of RESOURCE_FILTERS.filter((x) => x.notSpecified)) {
    const all = new Set(ids({ [g.id]: [...g.options.map((o) => o.id), NOT_SPECIFIED] }));
    assert.equal(all.size, CATALOG.length, `${g.id}: every resource is under some option`);
  }
});

test("only options some resource carries are offered, and a group none of whose options is carried is not shown", () => {
  const offered = Object.fromEntries(offeredFilters(CATALOG).map((o) => [o.group.id, o]));
  assert.deepEqual(offered.cost.options.map((o) => o.id), ["free", "varies", "paid"], "nobody is Free for Students or Reduced Cost");
  assert.equal(offered.cost.none, true);
  assert.equal(offered.where.none, false);
  // Until Connect sends `availability`, there is no Availability group at all.
  const without = offeredFilters(CATALOG.map(({ availability, ...r }) => r));
  assert.equal(without.some((o) => o.group.id === "when"), false);
  assert.deepEqual(without.map((o) => o.group.id), ["cost", "who", "how", "where"]);
  assert.deepEqual(offeredFilters([]), []);
});

test("every heading and option is an editable word", () => {
  for (const g of RESOURCE_FILTERS) {
    assert.equal(FIELD_BY_KEY[`panel.resources.f.${g.id}`].default, g.label);
    for (const o of g.options) assert.equal(FIELD_BY_KEY[`panel.resources.${g.id}.${o.id}`].default, o.label);
  }
  assert.equal(FIELD_BY_KEY["panel.resources.none"].default, "Not Specified");
});

test("availability is kept only when Connect sends some, so its absence changes no stored revision", () => {
  const sent = { id: "x", name: "X", cost: { code: "free", note: null }, modality: ["phone"], audience: ["students"] };
  const before = projectResource(sent);
  assert.equal("availability" in before, false);
  assert.equal(sha256Hex(canonicalJson(projectResource({ ...sent, availability: [] }))), sha256Hex(canonicalJson(before)));
  assert.deepEqual(projectResource({ ...sent, availability: ["24_7", "", "weekdays"] }).availability, ["24_7", "weekdays"]);
  assert.equal("availability" in projectResource({ ...sent, availability: "24_7" }), false, "only a list is read");
});
