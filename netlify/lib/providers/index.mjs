/* Provider selection (multi-campus Phase 2, W1).
 *
 * Five services came from Badger Supports Connect in the original build: identity/session,
 * roster, resources, training and photos. Each now sits behind a provider, chosen per service
 * in the campus config (campus/<id>.json › providers): "connect" — the original behaviour —
 * or "standalone" — the instance serves itself. A config that names no provider for a service
 * gets connect, so a config written before providers existed builds the same instance.
 *
 * UW–Madison's config selects connect for all five, and the campus validator refuses to build
 * UW–Madison any other way (ops/check-campus-config.mjs), so the standalone code paths are
 * unreachable on the UW instance. The provider tests prove the selection and the routing.
 *
 * The AI-policy sync (the policy document and agreement push, contract §12) and the readiness
 * write-back are not among the five services: they are part of the Connect sync surface, stay
 * on lib/intranet.mjs, and their worker tasks already skip when no intranet credential is
 * configured. A standalone instance keeps its own AI policy as local content, holds its own
 * readiness records, and never attempts those syncs.
 */

import { CAMPUS } from "../../../site/shared/campus.generated.mjs";

export const PROVIDER_SERVICES = Object.freeze(["identity", "roster", "resources", "training", "photos"]);
export const PROVIDER_KINDS = Object.freeze(["connect", "standalone"]);

/* The test seam, mirroring lib/intranet.mjs's setIntranetFetch: a test names the provider
 * selection it is standing in for, before importing a facade (facades choose their
 * implementation as they load). Never set outside tests. */
let testSelection = null;
export function setProviderSelectionForTest(selection) { testSelection = selection || null; }

/* The provider kind for one service under a campus config (default: this instance's). */
export function providerKind(service, cfg = CAMPUS) {
  if (cfg === CAMPUS && testSelection) return PROVIDER_KINDS.includes(testSelection[service]) ? testSelection[service] : "connect";
  const kind = cfg && cfg.providers ? cfg.providers[service] : undefined;
  return PROVIDER_KINDS.includes(kind) ? kind : "connect";
}

export const usesConnect = (service, cfg = CAMPUS) => providerKind(service, cfg) === "connect";
