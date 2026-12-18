/* The onboarding pack (multi-campus Phase 5, W7). Bringing a campus up is a
 * list, not a memory: the steps provisioning cannot do alone, each checked
 * by a named admin as it stands done. The pack is versioned here; a campus's
 * registry record carries the version it is being onboarded under, and an
 * item once checked stays checked when the wording is read again.
 *
 * Two items are placeholders by the spec's own ruling: the licence agreement
 * and the fee schedule are counsel's and Nicholas's documents, not the
 * build's. The pack names them as steps whose documents live outside the
 * console; checking one attests the document is in place and records nothing
 * of its text. */

export const PACK_VERSIONS = {
  "1": [
    { id: "config", label: "Campus config written and validated (domains, time zone, program name)", kind: "fact" },
    { id: "provisioned", label: "Instance provisioned from the current release and registered in the console", kind: "fact" },
    { id: "domain", label: "Campus domain pointed at the instance and answering", kind: "fact" },
    { id: "mail-route", label: "Mail route chosen and set: the campus's own transport, or the central mail route", kind: "fact" },
    { id: "keys-pinned", label: "The centre's public key pinned in the campus config (centralDisable.centreKey)", kind: "fact" },
    { id: "first-admin", label: "First campus admin created by the campus, signed in with their own account", kind: "fact" },
    { id: "checks-green", label: "All seven setup checks green on the instance (config, mail, sign-in, test SPILL, disable, platform, doors)", kind: "fact" },
    { id: "test-spill", label: "A test SPILL walked end to end on the campus instance", kind: "fact" },
    { id: "disable-drill", label: "Central disable drill: an instruction from the console applied, and a campus lift refused", kind: "fact" },
    { id: "backup-verified", label: "First backup taken and its restore verified in the console", kind: "fact" },
    { id: "licence", label: "Licence agreement in place (document held outside the console — counsel's)", kind: "placeholder" },
    { id: "fees", label: "Fee schedule in place (document held outside the console — counsel's)", kind: "placeholder" },
    { id: "go-live", label: "Go-live signed off by a named platform admin", kind: "attest" },
  ],
};

export const CURRENT_PACK_VERSION = "1";

export function packItems(version = CURRENT_PACK_VERSION) {
  const items = PACK_VERSIONS[version];
  if (!items) throw new Error(`unknown onboarding pack version ${version}`);
  return items;
}
