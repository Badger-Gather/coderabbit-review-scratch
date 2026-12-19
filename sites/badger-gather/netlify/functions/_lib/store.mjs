// Payment-state store, behind an interface. Production truth lives in
// Stripe itself (BACKEND.md); this store exists so the mock pipeline can
// demonstrate the webhook loop — a simulated payment on the mock hosted
// page is visible to the next invoice lookup in the same process.
//
// Interface:
//   getState(number)            -> { status, updatedAt, lastEventType } | null
//   applyEvent(event, apply)    -> { duplicate: boolean }
//        Idempotency lives here: an event id is applied at most once;
//        a repeat delivery is acknowledged without a second effect.
//   applications                -> count of events actually applied
//        (tests use it to prove idempotency).
import fs from "node:fs";

class MemoryStore {
  constructor() {
    this.events = new Map();
    this.states = new Map();
    this.applications = 0;
  }
  getState(number) {
    return this.states.get(number) || null;
  }
  setState(number, state) {
    this.states.set(number, state);
  }
  applyEvent(event, apply) {
    if (this.events.has(event.id)) return { duplicate: true };
    this.events.set(event.id, { type: event.type, at: new Date().toISOString() });
    apply(this);
    this.applications += 1;
    this.persist();
    return { duplicate: false };
  }
  persist() {}
}

// Optional file-backed variant for local runs (PAYMENT_STORE_FILE): the
// same interface, with states and seen event ids kept in one JSON file so
// a harness restart does not lose a simulated payment.
class FileStore extends MemoryStore {
  constructor(file) {
    super();
    this.file = file;
    try {
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      this.events = new Map(Object.entries(data.events || {}));
      this.states = new Map(Object.entries(data.states || {}));
      this.applications = data.applications || 0;
    } catch {
      /* first run: start empty */
    }
  }
  persist() {
    const data = {
      events: Object.fromEntries(this.events),
      states: Object.fromEntries(this.states),
      applications: this.applications,
    };
    fs.writeFileSync(this.file, JSON.stringify(data, null, 2));
  }
}

// One store per function process. Netlify may run each function in its own
// container, so in mock mode this state is demonstration-grade only; with
// the real adapter the provider's record is authoritative.
export function createStore(env = process.env) {
  if (!globalThis.__bgPaymentStore) {
    globalThis.__bgPaymentStore = env.PAYMENT_STORE_FILE
      ? new FileStore(env.PAYMENT_STORE_FILE)
      : new MemoryStore();
  }
  return globalThis.__bgPaymentStore;
}
