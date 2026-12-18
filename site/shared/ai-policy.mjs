/* THE BADGER SPILL AI POLICY, as the intranet publishes it (Connect › SPILL › Badger SPILL AI Policy,
 * module spill-ai-policy, notice document "spill-ai-use"). The owner, 10 October 2026: "all Student Supporters [have]
 * to agree to the Badger SPILL AI policy which you can find in the intranet … if you agree on SPILL it also
 * clears it on the intranet".
 *
 * The text is the intranet's, word for word, so an agreement here is an agreement to the document the intranet
 * holds. `intranetSha256` is the hash the intranet records for this version (netlify/lib/builtin-notice.mjs
 * there); SPILL sends it with each agreement and the intranet records it only when it matches its current
 * version. When the intranet publishes a new version, change this file (text, version, hash) in the same
 * release: everyone is asked to agree again, because an agreement is to one version.
 *
 * Fixed text, not editable in Website & Email: what people agree to can't change underneath their agreement. */

import { subCampusText } from "./campus-defaults.mjs";

const RAW_AI_POLICY = {
  docId: "spill-ai-use",
  title: "Badger SPILL — Generative Artificial Intelligence",
  version: "1.0",
  effective: "2026-09-01",
  updated: "September 1, 2026 · Version 1.0",
  intranetSha256: "68ea33e596120eebafd976f79fabd5d05e3765fe7e9b6faa3957d203d2b0ba39",
  intranetUrl: "https://home.badgersupports.org/#/module/spill-ai-policy",
  sections: [
    { id: "human-written", tone: "rules", heading: "1. Human-Written Peer Support",
      html: "<p><strong>1. Peer authorship</strong></p><ul><li>Each response shall be written by the assigned Student Supporter.</li><li>Each response shall reflect the Student Supporter’s own reading, judgment, wording, and care.</li><li>Student Supporters shall use their own voice and prioritize clarity and care over polished or perfect writing.</li></ul><p><strong>2. Response quality</strong></p><ul><li>Responses shall be specific to the circumstances described by the Spiller and shall avoid generic language.</li><li>Responses shall be accurate, shall account for possible bias, and shall not include invented information.</li><li>Student Supporters shall not claim knowledge, experience, or certainty they do not have.</li></ul><p><strong>3. Use of Artificial Intelligence &amp; Large Language Models</strong></p><ul><li>Every Spill response shall be written without generative artificial intelligence.</li><li>AI-generated or AI-revised content shall not be included in a response, even after it is reviewed or edited by a Student Supporter.</li><li>A Student Supporter who is unsure whether a tool uses generative artificial intelligence shall ask a SPILL Response Coordinator before using it for SPILL work.</li></ul>" },
    { id: "response-writing", tone: "rules", heading: "2. Response Writing and Resource Referrals",
      html: "<p><strong>1. Writing the response</strong></p><ul><li>Generative artificial intelligence shall not be used to brainstorm, outline, draft, rewrite, summarize, evaluate, or suggest wording.</li><li>Responses shall use the SPILL response method: Acknowledge, Reflect, Support, and Refer.</li><li>Responses shall use warm, clear, and specific language focused on the Spiller.</li></ul>" },
    { id: "integrity-privacy", tone: "rules", heading: "3. SPILL Integrity & Privacy",
      html: "<ul><li>No Spill or portion of a Spill may be entered into generative artificial intelligence, including after redaction.</li><li>Ordinary spellcheck and approved accessibility tools may be used when they do not generate substantive content.</li><li>A generative feature that activates during SPILL work shall be stopped without entering or accepting additional content.</li></ul>" },
    { id: "resources", tone: "info", heading: "4. Finding and sharing resources",
      html: "<ul><li>Student Supporters shall begin resource research with the Badger Supports Resource Finder.</li><li>An ordinary web search may be used to find an official webpage. Google AI Overviews and similar AI-generated answers shall not be used as sources.</li><li>Lived experience may guide consideration of a resource’s fit, but current services, eligibility, hours, and contact information shall be verified through the Resource Finder and the resource’s official webpage.</li></ul>" },
    { id: "learning", tone: "info", heading: "5. Supporter Learning and Accountability",
      html: "<p><strong>1. Support before submission</strong></p><ul><li>Student Supporters may use the SPILL Procedure and Student Supporter Guide or the Resource Finder.</li><li>They may ask a SPILL Response Coordinator for feedback on their own draft.</li><li>They may return a Spill without explanation or penalty.</li></ul><p><strong>2. Mistakes and review</strong></p><ul><li>If a generative feature is activated accidentally, the Student Supporter shall stop its use immediately.</li><li>Concerns about possible AI use shall be addressed privately, with an opportunity for the Student Supporter to explain their writing process.</li><li>A concern shall not be substantiated solely by writing style or an AI-detection score.</li></ul>" },
    { id: "correction", tone: "rules", heading: "6. Correction and development",
      html: "<ul><li>Responses determined to be AI-assisted shall be rewritten without AI or reassigned before it is sent.</li><li>A first good-faith mistake should ordinarily be addressed through coaching and additional practice.</li><li>Knowing, repeated, or serious privacy or safety concerns shall follow applicable Governing Board policy.</li></ul>" },
  ],
};

/* The campus’s own names stand in its copy of the document (multi-campus Phase 1, W6); at
 * UW–Madison the text is the document as written. */
export const AI_POLICY = subCampusText(RAW_AI_POLICY);
