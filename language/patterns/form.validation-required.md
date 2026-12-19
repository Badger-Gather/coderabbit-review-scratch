# Pattern `form.validation-required` — Required-field validation

- **Purpose:** a required field was left empty. The message names the field and the fact — nothing more is needed, because nothing is ambiguous.
- **Used in:** schema-form component, every required field.
- **Structure:** (1) the field's label; (2) the requirement. One line, at the field.
- **Default wording:** `{{field_label}} is required.`
- **Variables:** `field_label` (the field's visible label, rendered from the form definition — never retyped, per the dependency pattern R-10), `condition` (conditional requirements only — the condition as stated in the form definition, a form fact, not writer's prose).
- **Tone:** per product; flat and factual at every tone.
- **Product examples:** the field-error pattern itself — summary box, `Label: message` links, error tied to its field — originated on Public and was ported to Connect on 30 November 2026 (decision R-16).
- **Alternatives:** where the requirement is conditional, the condition is part of the message: `{{field_label}} is required when {{condition}}.` The condition is a form-definition fact, not writer's prose.
- **Accessibility:** the message is tied to the field (`aria-describedby`), the field is marked (`aria-invalid`), and the form-level summary repeats the same words with a link to the field. Never conveyed by colour or by an asterisk alone — if an asterisk marks required fields, the form states what it means once, before the first field.
- **Common mistakes:** "This field is required" (which field? — the message must travel with its label when listed in a summary); "Please fill in all fields" as the only message (no field named, no remedy at the point of need); marking the field before the user has interacted with it.
- **Do not use when:** the field has content in the wrong form (use `form.validation-invalid` — the remedy differs); the requirement is a workflow gate, not a field (state the gate at the control it gates, as SPILL's AI-policy check does: "First, answer the check questions above. Agreeing opens once every answer is right.").
- **Review class:** F.
- **Editable layer:** layer 1 only. The sentence is structural; fields supply their labels.
- **Approval:** approved with the language system, 3 December 2026.
