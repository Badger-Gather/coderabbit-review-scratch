import { sql } from "./db.mjs";

export const HIRING_CYCLE_FORMS = ["staff-application", "volunteer-application", "recommendation-letter"];
export const CYCLE_ID_RE = /^hc-[0-9a-f]{12}$/;

export async function hiringConfig() {
  const state = (await sql`SELECT version FROM hiring_cycle_state WHERE id=TRUE`)[0];
  const cycles = await sql`SELECT id,label,created_at,updated_at FROM hiring_cycles ORDER BY created_at DESC,id`;
  const windows = await sql`SELECT id,cycle_id,form,starts_at,ends_at FROM hiring_intake_windows ORDER BY starts_at,id`;
  const stored = await sql`SELECT form,owner FROM hiring_form_defaults`;
  const history = await sql`SELECT kind,target,version,changed_at,changed_by,previous,next FROM hiring_cycle_history
    WHERE kind IN ('save','activate','default') ORDER BY id DESC LIMIT 10`;
  return {
    version: state?.version || 0,
    cycles: cycles.map(c => ({ id: c.id, label: c.label, createdAt: new Date(c.created_at).toISOString(), updatedAt: new Date(c.updated_at).toISOString() })),
    windows: windows.map(w => ({ id: w.id, cycleId: w.cycle_id, form: w.form, startsAt: new Date(w.starts_at).toISOString(), endsAt: w.ends_at ? new Date(w.ends_at).toISOString() : null })),
    /* The stored half of each hiring form's default owner (migration 047): the username as
       saved, never yet checked against who may read the form now. publicsite.mjs shapes it
       for the screen (hiringDefaults there); a form nobody has set reads as empty. */
    defaults: HIRING_CYCLE_FORMS.map(form => ({ form, owner: (stored.find(d => d.form === form) || {}).owner || "" })),
    history: history.map(h => ({ kind: h.kind, target: h.target, version: h.version, at: new Date(h.changed_at).toISOString(), by: h.changed_by,
      previous: h.previous, next: h.next })),
  };
}

/* The routine and its history are one statement. The outer INSERT also makes
   this write visible to the existing automatic Change History recorder. */
export async function changeHiringCycle(operation, data, actor) {
  const rows = await sql`
    WITH change AS MATERIALIZED (SELECT hiring_cycle_change(${operation},${JSON.stringify(data)}::jsonb,${actor}) AS result),
    audit AS (
      INSERT INTO hiring_cycle_history(kind,target,version,changed_by,previous,next)
      SELECT ${operation},result->>'target',(result->>'version')::integer,${actor},result->'previous',result->'next'
        FROM change WHERE (result->>'ok')::boolean
      RETURNING id
    ) SELECT result FROM change`;
  return rows[0]?.result || { ok: false, problem: "missing" };
}
