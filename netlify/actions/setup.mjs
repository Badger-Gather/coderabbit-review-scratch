/* SETUP — the wizard's three actions (multi-organisation Phase 3, 30 November 2026).
 *
 * The state, the steps and the gate live in netlify/lib/setup.mjs; this file is only the
 * wire. setupState is a director's read (the pane is the operator's screen, and the router
 * already keeps everybody but the operator out of a closed instance entirely); the two
 * writes are the operator's alone (tier super, which on a fresh instance is the account the
 * config names). setupGoLive carries the edit log's `_log`, as every act that changes who
 * can use the site does.
 */
import { setupState, confirmSetupStep, goLive } from "../lib/setup.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error, extra = {}) => ({ ok: false, error, ...extra });

export const setupRoutes = {
  setupState: {
    tier: "admin",
    async run() {
      return ok(await setupState());
    },
  },
  setupConfirmStep: {
    tier: "super",
    async run({ body, session }) {
      const r = await confirmSetupStep(String(body.step || ""), session && session.u);
      return r.ok ? ok(r) : no(r.error, r);
    },
  },
  setupGoLive: {
    tier: "super",
    async run({ session }) {
      const r = await goLive(session && session.u);
      if (!r.ok) return no(r.error, r);
      return ok({ ...r, _log: { target: "setup:state", summary: "Instance opened — setup complete", prev: { live: false }, next: { live: true } } });
    },
  },
};
