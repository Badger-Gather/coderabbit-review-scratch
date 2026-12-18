/* Registry actions (multi-campus Phase 5, W2). Views of an instance record
 * are audited like every console view; registration is an act under the
 * admin's name; a status refresh is a signed instruction, so it is one of
 * the acts verified by the admin's passkey (21 November 2026), and it is
 * refused for UW–Madison, whose record is read-only (spec, W9). */

import { audit } from "./audit.mjs";
import { listInstances, getInstance, registerInstance, registryFieldsFromConfig, assertActionable, listDeliveries } from "./registry.mjs";
import { readStatus } from "./instance-client.mjs";
import { requireVerification } from "./passkeys.mjs";

export const REGISTRY_ACTIONS = {
  "console.instances.list": {
    auth: "ready",
    run: async ({ db, admin }) => {
      const out = await listInstances(db);
      await audit(db, { adminName: admin.name, action: "console.instances_viewed", details: { count: out.instances.length } });
      return out;
    },
  },
  "console.instances.get": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      const deliveries = await listDeliveries(db, instance.id, { limit: 25 });
      await audit(db, { adminName: admin.name, action: "console.instance_viewed", target: instance.id, details: {} });
      return { instance, deliveries: deliveries.deliveries };
    },
  },
  "console.instances.register": {
    auth: "ready",
    run: async ({ db, admin, body }) => {
      let config = body.config;
      if (typeof config === "string") {
        try { config = JSON.parse(config); } catch { config = null; }
      }
      const fields = registryFieldsFromConfig(config);
      const instance = await registerInstance(db, {
        ...fields,
        baseUrl: String(body.baseUrl || ""),
        kind: body.kind === "local" ? "local" : "netlify",
      }, { actor: admin.name, source: "config" });
      return { instance };
    },
  },
  "console.instances.refresh": {
    auth: "ready",
    run: async ({ db, admin, body, headers }) => {
      const instance = await getInstance(db, String(body.instanceId || ""));
      assertActionable(instance);
      await requireVerification(db, admin, "console.instances.refresh", body, headers);
      const { health } = await readStatus(db, instance, { admin });
      return { health, instance: await getInstance(db, instance.id) };
    },
  },
};
