# Badger SPILL

Use the shared version-history procedure in a checkout of [nicholas-badgersupports/badger-spill](https://github.com/nicholas-badgersupports/badger-spill). The production deployment record identifies this repository, the `main` branch and `badgerspill.org`. Confirm the working copy and current production target each time.

## Find the source of record

1. Start with the repository instructions and documentation map. Trace any existing version-history page back to the editable source; identify its schema, ordering, audience and validation command. Check release notes, tags, previous names and the queue or handoff record linked by the instructions. Record the actual paths for the next maintainer. The source file and existing check could not be identified from the deployment record.
2. Check historical handoffs for work that never reached production. Public's [repository instructions](https://github.com/nicholas-badgersupports/badgersupports/blob/8e7e2208f81ac2077b58d33e7040f8258cc18e50/AGENTS.md) identify `Admin/Handoffs/Exchange/to-spill/` as the shared laptop inbox. The November 5–6 review identifies a separate `SPILL-QUEUE-BUILD` handoff for the first-load maintenance screen. The November 6 decision approved that change for later implementation. Require separate implementation and publication evidence before including it under a released date.
3. Reconcile the website's history separately from the earlier history of the student peer-support program. Introduce an earlier form or platform only when a dated record establishes what users could do and how it relates to this website.

## Write SPILL entries

- Follow Keep a Changelog in the editable source. Put pending work under Unreleased. Use Added, Changed, Deprecated, Removed, Fixed and Security as applicable. Within each category, identify who is affected when experiences differ for people submitting or receiving support, Student Supporters, coordinators or administrators. Preserve the recorded role names and permissions. Explain any change to anonymity, routing, required forms, training or access, with the action expected from the affected group.
- For shared features, record each side where it belongs. For example, SPILL supplies a person's form-completion status; Connect displays it. The supplied Connect example says form answers and uploads stay in SPILL. Check both implementations before adding fields, eligibility rules or claims about what others can see.
- Use aggregate descriptions of data preserved, transferred or deleted. Keep submissions, correspondence, names, account identifiers and incident details out of both the public history and the review evidence.

## Evidence and gate

The [November 6 production deploy](https://app.netlify.com/projects/badgerspill/deploys/6aee361e19e47f9aaee46c2e) links revision [c11c326](https://github.com/nicholas-badgersupports/badger-spill/commit/c11c32613cb685361bee20039f610f0cb91acc6c) to publication at 20:19 UTC. Its subject identifies the form-status change. Use the deployment to establish when the revision was live, then inspect the implementation and relevant settings to establish availability to each audience.

Attach the shared gate to SPILL's existing maintainer review or release check after identifying the authoritative source and native validation. Historical evidence and unresolved coverage belong in the maintainer review. If the source is unavailable, hold the run open and return the reconciled draft with its coverage limits. Use SPILL's existing permissions for approval and publication.
