/* Registry actions (Connect multi-organisation Phase 5). Views of an
 * instance record are audited like every console view; registration is an
 * act under the admin's name; a status refresh is a signed instruction, so
 * it is one of the acts verified by the admin's passkey, and it is refused
 * for a closed instance — one whose config pins no centre key — before
 * anything is signed (registry.mjs, assertActionable). */

import { audit } from "./audit.mjs";
import { listInstances, getInstance, registerInstance, registryFieldsFromConfig, registeredFieldsHash, assertActionable, listDeliveries } from "./registry.mjs";
import { readStatus } from "./instance-client.mjs";
import { requireVerification } from "./passkeys.mjs";

export const REGISTRY_ACTIONS = {
  "centre.instances.list": {
    auth: "ready",
    run: async ({ db, admin }) => {
      const out = await listInstances(db);
      await audit(db, { adminName: admin.name, action: "centre.instances_viewed", details: { count: out.instances.length } });
      return out;
    },
  },
  "centre.instances.get": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const deliveries = await listDeliveries(db, instance.id, { limit: 25 });
      await audit(db, { adminName: admin.name, action: "centre.instance_viewed", target: instance.id, details: {} });
      return { instance, deliveries: deliveries.deliveries };
    },
  },
  "centre.instances.register": {
    auth: "ready",
    run: async ({ db, admin, body, headers }) => {
      let config = body.config;
      if (typeof config === "string") {
        try { config = JSON.parse(config); } catch { config = null; }
      }
      const fields = registryFieldsFromConfig(config);
      const registered = {
        ...fields,
        baseUrl: String(body.baseUrl || ""),
        kind: body.kind === "local" ? "local" : "netlify",
      };
      /* A verified act (fix round): registration writes the registry the
       * console acts on, so it runs only inside a request carrying a fresh
       * passkey assertion bound to the instance the config names, its
       * address and its kind — the fields are read first, so the verified
       * parameters are the ones that will be registered. Fix round 2: the
       * assertion also binds the canonical hash of the full field set
       * below (registeredFieldsHash over the very object registerInstance
       * will store), so a config carrying different registered fields
       * under the same organisation id does not validate. */
      await requireVerification(db, admin, "centre.instances.register",
        { ...body, instanceId: fields.id, configHash: registeredFieldsHash(registered) }, headers);
      const instance = await registerInstance(db, registered, { actor: admin.name, source: "config" });
      return { instance };
    },
  },
  "centre.instances.refresh": {
    auth: "ready",
    run: async ({ db, admin, body, headers, fetchImpl }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      await requireVerification(db, admin, "centre.instances.refresh", body, headers);
      const { health } = await readStatus(db, instance, { admin, fetchImpl });
      return { health, instance: await getInstance(db, instance.id) };
    },
  },
};
