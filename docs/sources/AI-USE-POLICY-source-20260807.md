# Badger Supports AI Use Policy and Guidelines — SOURCE TEXT

**Provided by Nicholas on 7 August 2026, as the content for the new mandatory AI training.**

**TRANSCRIBE THIS VERBATIM.** Site rule 10 governs: authored content is not ours to rewrite. It is
reproduced below exactly as supplied, including its numbering quirks (the "1. / 2." restarts and the
indented "2." under Prohibited Uses are in the original). If the organisation later revises it, that
revision goes through the site's editor with the original kept and a visible marker — not by editing
this file.

---

Badger Supports AI Use Policy and Guidelines


Purpose and Rationale

Badger Supports recognizes the potential of artificial intelligence (AI) and large language models to improve workflow efficiency, particularly for student leaders managing academic and organizational responsibilities. While AI can be a helpful tool for brainstorming, organizing, or accelerating work, it presents distinct risks when used in ways that compromise the authenticity, warmth, and student-centered tone of the organization.

Badger Supports is rooted in human connection, community care, and the lived experiences of students. AI-generated materials, especially when misused, can appear impersonal or misleading. To maintain the integrity of our voice, and to avoid confusion or misrepresentation of our work, the following guidelines govern the appropriate use of AI.


General Principles

1. Transparency and Accountability
   * AI may be used for brainstorming, drafting, or organizing ideas, but the final product must always be your own.
   * All final drafts (communications, materials, or posts) must be personally written or substantially revised by a Badger Supports member.
2. First Draft, Last Draft Rule
   * If AI is used at any stage of content creation, the first and last drafts must be the product of your own thinking. AI should assist, not replace, your voice, insight, or creativity.


Prohibited Uses

1. Image and Visual Representation
   * AI must never be used to generate photographs, representations of Badger Supports events, peer-support groups, or people associated with the organization.
   * All visual documentation must reflect real, lived experiences, captured by Badger Supports or its members.
   * AI-generated imagery may not be used in promotional content, slideshows, or storytelling materials that depict organizational life.

   2. Graphic Design
   * Logos, branded visuals, flyers, and design templates must be created or adapted manually using approved tools. AI-generated designs are prohibited to maintain consistent branding and quality.
   * Exceptions may apply when using AI to support technical adjustments (e.g., background removal, color correction), but these edits must enhance—not fabricate—real images.


Permitted Uses (with Caution)

   1. Writing Support
   * AI may be used to outline ideas, draft agendas, or rephrase logistical content (e.g., meeting summaries, policy documents).
   * When using AI in this way, you must revise, personalize, and align the tone with Badger Supports' values: supportive, student-centered, and human.

      2. Brainstorming and Research
      * AI may be used to gather examples, outline strategies, or support creative planning (e.g., event ideas, fundraising messages).
      * Members should critically assess any content generated to ensure accuracy, tone, and relevance.


Tone and Brand Voice

      * Badger Supports values communication that is personal, empathetic, and community-driven. AI-generated content often lacks nuance, emotional depth, and authenticity.
      * Any use of AI must be accompanied by thoughtful editing that reinforces warmth, clarity, and respect for our audience.


Policy Administration

      * Applies to all members, leaders, and contributors to Badger Supports.
      * Violations may result in requests to revise content, removal of improperly generated materials, or review by the management team.
      * When in doubt, ask: Does this sound like a real person, writing for real students?

---

## Notes for whoever builds the training

- **Nicholas named the address `ai.badgersupports.org`.** Nobody has confirmed whether that address
  exists, what is on it, or whether the training should live there or on the intranet with that
  address pointing at it. **Ask him before building anything that assumes an answer.**
- The acknowledgement should reuse the existing acceptance machinery, not a new one — but that
  machinery is currently hard-wired to one document (`NOTICE_DOC_ID = "legal"`,
  `netlify/lib/builtin-notice.mjs:10`; `acceptNotice` takes no document id from the caller,
  `netlify/actions/content.mjs:186-190`). The `acceptances` and `notice_versions` tables already
  have a `doc_id` column, so the schema is ready and the code is not. **Generalising that constant
  is the load-bearing change, and it should be done deliberately, because it touches a gate members
  have already accepted against.**
- Adding the requirement itself is nearly free: `adminAddRequirement`
  (`netlify/actions/training.mjs:304-341`) already defaults `assign` to `{everyone: true}`.
- Nothing in this policy may be reworded to fit a screen. If it does not fit, the screen changes.
