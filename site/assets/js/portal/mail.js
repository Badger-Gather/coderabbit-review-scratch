/* Portal screens: Tools › Mail › Mail Queue (#/mail). The queue itself is ops.js › renderQueue; this page puts it under the
 * Mail tabs (mail-tabs.js) beside Reminders. Held mail stands in the queue's own Held fold (the combine, 3 December 2026),
 * and #/held lands here on it (?view=held) for whoever may open the queue. #/ops/queue, where it used to be, still opens it. */

import { t, page } from "./ui.js";
import { mailTabs } from "./mail-tabs.js";
import { renderQueue } from "./ops.js";

async function renderMail(ctx, _groups, params) {
  page(t("portal.mail.heading"), mailTabs(ctx, "queue"), ...(await renderQueue(ctx, params)));
}

export const routes = [
  { pattern: /^\/mail$/, render: renderMail, caps: ["ops.queue"], live: ["mail"] },
  { pattern: /^\/ops\/queue$/, render: (c, _g, params) => c.show(`#/mail${String(params) ? `?${params}` : ""}`), caps: ["ops.queue"] },
];
