// Register Interest emails — designed, templated messages, one template
// per event, built to the kit language system's email standards
// (language/EMAIL.md): functional identifier-bearing subjects, the
// outcome as the opening line, a why-you-received-this line, one shared
// footer defined once, and a version on every template. A template
// decides what a message says; it never decides who receives it or when
// it is sent — that is the handler's job.
//
// In mock mode the handler renders these to the outbox fixture as full
// messages (to, reply-to, subject, preheader, body) so exactly what
// would be sent can be read. The production transport is a config
// switch (EMAIL_TRANSPORT — BACKEND.md); the templates do not change.

// The shared footer piece (§6): defined once, drawn by every template.
function footer() {
  return [
    "—",
    "Badger Gather LLC",
    "Questions about Badger Gather: hello@badgergather.example",
  ];
}

function render(blocks) {
  return blocks
    .map((b) => (b.type === "data" ? b.rows.map(([k, v]) => `${k}: ${v}`).join("\n") : b.text))
    .join("\n\n");
}

export const TEMPLATES = {
  // Notification to the Badger Gather mailbox for each new enquiry.
  enquiryNotification: {
    id: "register-interest-notification",
    version: "1.0",
    variables: ["organization", "name", "email", "product", "message"],
    build(s) {
      const subject = `New register interest — ${s.organization} (${s.product})`;
      const blocks = [
        { type: "p", text: `${s.organization} registered interest in ${s.product}. Reply to this email to answer them — the reply goes to ${s.name} at ${s.email}.` },
        {
          type: "data",
          rows: [
            ["Organization", s.organization],
            ["Name", s.name],
            ["Email", s.email],
            ["Product", s.product],
            ["Message", s.message || "(none)"],
          ],
        },
        { type: "p", text: "You received this because someone registered interest on the Badger Gather website." },
        ...footer().map((text) => ({ type: "p", text })),
      ];
      return { subject, preheader: `${s.name} at ${s.organization} — ${s.product}`, body: render(blocks) };
    },
  },
  // Confirmation to the enquirer.
  enquiryConfirmation: {
    id: "register-interest-confirmation",
    version: "1.0",
    variables: ["organization", "name", "product"],
    build(s) {
      const subject = "We received your register interest — Badger Gather";
      const blocks = [
        { type: "p", text: `We received your register interest for ${s.organization} — ${s.product}.` },
        { type: "p", text: "What happens next: we reply with questions, then a written quote if there is a fit. Registering interest is a conversation, not a contract." },
        { type: "p", text: "No action is required from you. If anything changes, reply to this email." },
        { type: "p", text: "You received this because you registered interest on the Badger Gather website." },
        ...footer().map((text) => ({ type: "p", text })),
      ];
      return { subject, preheader: `For ${s.organization} — what happens next`, body: render(blocks) };
    },
  },
};

// Render both messages for one submission. `mailbox` is the Badger Gather
// notification address (NOTIFY_EMAIL at go-live; the site's published
// contact address until then).
export function renderEnquiryEmails(submission, env = process.env) {
  const mailbox = env.NOTIFY_EMAIL || "hello@badgergather.example";
  const n = TEMPLATES.enquiryNotification;
  const c = TEMPLATES.enquiryConfirmation;
  const nm = n.build(submission);
  const cm = c.build(submission);
  return [
    {
      template: n.id, version: n.version,
      to: mailbox, replyTo: submission.email,
      subject: nm.subject, preheader: nm.preheader, body: nm.body,
    },
    {
      template: c.id, version: c.version,
      to: submission.email, replyTo: mailbox,
      subject: cm.subject, preheader: cm.preheader, body: cm.body,
    },
  ];
}
