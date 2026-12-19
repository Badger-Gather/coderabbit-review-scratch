// Webhook event application, shared by the webhook endpoint and the mock
// hosted page's simulate-payment action. Idempotency is delegated to the
// store: an event id is applied at most once, so a provider retry (or a
// double click on the mock page) has no second effect.
export function processEvent(store, event) {
  const object = event?.data?.object || {};
  const number = object.number;
  if (!number) return { duplicate: false, applied: false };
  return store.applyEvent(event, (s) => {
    if (event.type === "invoice.paid") {
      s.setState(number, {
        status: "paid",
        updatedAt: new Date().toISOString(),
        lastEventType: event.type,
      });
    } else if (event.type === "invoice.payment_failed") {
      s.setState(number, {
        status: "payment_failed",
        updatedAt: new Date().toISOString(),
        lastEventType: event.type,
      });
    }
  });
}
