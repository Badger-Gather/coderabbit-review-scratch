# Badger Supports Intranet Legal Page: Research and Implementation Notes

**Prepared:** August 8, 2026  
**Related draft:** `BSS-Privacy-Terms-Accessibility-2026-08-08.md`

## Bottom Line

The revised legal page is substantially stronger than the existing version because it describes the Website’s observed behavior rather than relying on generic privacy boilerplate. It also separates:

- Friends’ responsibility for the Website and technical infrastructure;
- Badger Supports’ responsibility for organizational content and records;
- the Privacy Notice as a disclosure document;
- the Terms of Use as the contractual agreement; and
- the Accessibility Statement as a commitment and feedback process.

No privacy notice or terms document is “bulletproof.” Enforceability and legal sufficiency depend on the operator’s actual legal identity, actual practices, implementation, assent flow, contracts, security program, and applicable law. The final version should be reviewed by qualified Wisconsin counsel before production use, particularly the liability limit, venue provision, content-rights language, and relationship between Friends and Badger Supports.

## Material Facts Confirmed from the Supplied Website Preview

The folded preview identifies the following production architecture and behavior:

- The public site is intended for `home.badgersupports.org`.
- A Netlify Function at `POST /api` serves the backend, with data stored in Neon Postgres.
- The Website uses a separate Badger Supports password and a role-based account model.
- Browser local storage and session storage hold session information, preferences, interface-shell state, and a rotating remember-me token.
- Selecting **Keep me signed in on this device** creates a token intended to remain valid for up to 30 days.
- Sign-in attempts are logged with account or alias, timestamp, success or failure, general reason, country, region, city, and IP address.
- Sign-in records are currently retained for 12 months. The interface may display only the most recent 100 records; that is a display limit, not a retention limit.
- Full IP-address access is restricted to a super administrator and requires re-entry of that administrator’s password.
- The sign-in process sends a request to `ipapi.co` for country, region, and city, while the deployed server also receives ordinary edge/network information.
- The site currently limits sign-in to connections identified as within the United States.
- The account/roster schema can include role, staffing, volunteer, payroll, Workday ID, scheduled hours, contact, graduation, social profile, photo, and training information.
- Active users appear in a signed-in directory with selected name, email, role, directorate, pronoun, graduation, schedule, and photo fields.
- The Website stores training completions, acknowledgments, optional short notes, announcements, shoutouts, events, content edits, profile photos, and administrative version histories.
- The production acceptance record is append-only and can include the document/version, integrity hash, timestamp, acceptance method, IP address, and user-agent information.
- The production administrative edit log is intended to retain every data-changing action; the preview caps its local demo copy only to avoid browser-storage limits.
- The Website loads Google-hosted fonts.
- The Instagram viewer creates an iframe for `instagram.com` when an `IntersectionObserver` determines the feed is within 600 pixels of the viewport. It first sends a no-cors request to Instagram and then mounts the iframe. A member does not have to click the feed for the connection to occur.
- The code states that the Instagram function does not write a local record of scrolling or whether the embed loaded.
- No conventional advertising pixel or first-party analytics package was identified in the supplied preview.

These facts should be rechecked against the deployable source tree and production configuration because the supplied file is a folded preview rather than the complete backend repository.

## Why the Draft Uses This Structure

### Privacy Notice rather than Privacy Policy

“Privacy Notice” is the clearer title for a user-facing disclosure. A privacy policy can also refer to an internal governance document that assigns responsibilities and controls. The Website should eventually have both:

- this public-facing Privacy Notice; and
- a separate internal privacy, retention, access, incident-response, and vendor-management policy.

### Layered and specific drafting

The Federal Trade Commission advises organizations to collect only information they legitimately need, retain it only as long as necessary, protect it, and honor the privacy promises they make. A vague sentence such as “we may collect technical information” is not adequate for this Website because the actual system records IP addresses, coarse location, failed sign-ins, acceptance evidence, and administrative changes.

The final draft remains flexible by using bounded phrases such as “including,” “may,” and “as reasonably necessary,” but it specifically identifies practices that would be material to an ordinary student user.

### Separate acknowledgment and agreement

The preferred acceptance sentence is:

> I acknowledge that I received the Privacy Notice and agree to the Terms of Use.

That is more accurate than saying a user “agrees to” a privacy notice. The Privacy Notice discloses practices; the Terms create the user’s contractual obligations.

The Seventh Circuit requires reasonably conspicuous notice and an unambiguous act of assent for online terms. The Website’s current unticked checkbox, disabled agreement button, version display, and ability to open the full terms in a dialog are strong features. Keep the checkbox unticked, keep the button disabled until it is checked, and retain a versioned acceptance record. Do not rely only on a footer link or continued browsing.

### Accessibility target

W3C recommends WCAG 2.2 as the current conformance target, and its accessibility-statement guidance favors describing the standard, conformance status, measures taken, known limitations, technical compatibility, feedback channel, and assessment method. The draft states an **aim** to meet WCAG 2.2 Level AA rather than claiming full conformance without a complete current evaluation.

The Department of Justice’s 2024 Title II rule uses WCAG 2.1 Level AA for state and local governments. That rule does not automatically make Friends or Badger Supports a University unit, but it reinforces WCAG Level AA as an established benchmark. DOJ also states that nonprofits serving the public may fall within Title III’s public-accommodation framework. Counsel should determine the precise legal scope; the Website should pursue accessibility regardless.

## Required Pre-Launch Decisions and Changes

### 1. Change Instagram to click-to-load

This is the strongest recommended technical change. The current embed contacts Meta when a member scrolls near the feed. Meta’s Cookie Policy states that Meta uses cookies when people visit other websites and apps that use Meta Products, and Meta’s Privacy Policy identifies IP and network information among the information it processes.

Recommended implementation:

- Show a static placeholder with an accessible **Load Instagram feed** button.
- State next to the button that loading connects the browser to Meta and is subject to Meta’s privacy and cookie policies.
- Do not prefetch, preconnect, create the iframe, or send the no-cors request before the button is activated.
- Provide an ordinary **Open Instagram in a new tab** link as an alternative.
- Remembering the member’s choice should be optional and explained.

After this change, replace the current-behavior paragraph in the Privacy Notice with:

> The Instagram feed loads only after you select “Load Instagram feed.” When you do, your browser connects directly to Instagram or Meta. Meta may receive your IP address, browser and device information, the page or referring address, cookie or account identifiers available to Meta, and information about your interaction with the embedded content. Meta processes that information under its own privacy and cookie policies.

### 2. Remove or minimize the client-side IP-geolocation request

The Website already receives server-side connection information through its hosting layer. Sending a separate browser request to an IP-geolocation provider expands disclosure and vendor risk.

Recommended order of preference:

1. remove the geographic restriction unless there is a documented security need;
2. if the restriction remains, determine country server-side without a separate browser request;
3. collect only the granularity needed for the decision—country, not city—unless a documented security use requires more; and
4. retain and display location information only according to a written schedule and access rule.

### 3. Self-host the web fonts

The current page requests fonts from Google. Self-hosting the font files would remove an unnecessary third-party request on every page load and simplify the notice. Confirm the font licenses permit self-hosting and preserve required attribution or license files.

### 4. Adopt a written retention schedule

The code establishes a 12-month sign-in rule and 30-day remember token, but several other stores use count limits or potentially indefinite retention. Before launch, assign a retention period or decision rule to at least:

- accounts and inactive rosters;
- profile and payroll-related fields;
- training histories and acknowledgments;
- notice acceptance records;
- administrative edit logs;
- announcements, shoutouts, and events;
- photos and uploads;
- content and site-version histories;
- exports and backups; and
- privacy, security, and accessibility requests.

Retention should follow the FTC’s “keep only what you need” principle. A user-facing notice cannot substitute for an internal deletion process.

### 5. Categorically bar ordinary peer-support participant records

Unless Badger Supports deliberately builds and approves a separate safeguarded process, the intranet should not store participant names, disclosures, case notes, crisis reports, health information, or support histories. This should appear in:

- the Terms;
- administrator and user training;
- form and upload instructions;
- technical validation where possible; and
- the incident-response process for mistakenly submitted information.

The legal draft assumes this “never by design” position.

### 6. Confirm the operator’s legal identity and authority

Before adoption, confirm:

- the exact legal name and status of Friends of Badger Supports;
- who has authority to adopt the Terms on Friends’ behalf;
- who has authority to approve Badger Supports’ organizational portions;
- whether a mailing address should be included;
- whether an agreement between Friends and Badger Supports governs data access, records, security, incident response, continuity, and termination; and
- what happens to the Website and records if either organization dissolves or the relationship ends.

Friends should approve the Website, privacy, technical, and legal provisions. Badger Supports’ authorized student-led body should approve or acknowledge the provisions that assign responsibility for its content and organizational records. The action should be recorded in the appropriate minutes or written consent.

### 7. Conduct vendor and security review

Create and maintain a current provider inventory covering hosting, database, DNS/CDN, email, font delivery, geolocation, embedded media, backups, and any administrative tools. For each provider, record:

- purpose and data categories;
- account owner and administrator;
- contractual terms and data-processing terms;
- data location and subprocessors where material;
- authentication and access controls;
- retention and deletion method;
- security and breach-notification commitments; and
- exit or migration process.

Wisconsin Statutes § 134.98 imposes breach-notification requirements on covered entities that maintain qualifying personal information. The precise application and response process should be reviewed with counsel. A legal page stating that reasonable safeguards are used must be backed by an actual security and incident-response program.

### 8. Complete an accessibility evaluation

The code contains automated and custom accessibility gates, which are useful but not sufficient for a full conformance claim. Before launch, test representative workflows with:

- keyboard only;
- at least one desktop screen reader;
- mobile screen reader where feasible;
- browser zoom to 200% and text spacing;
- reflow at 320 CSS pixels;
- high contrast or forced-colors mode;
- reduced motion;
- form errors, dialogs, and focus return;
- the acceptance gate;
- the Instagram alternative; and
- uploaded documents and images.

Record the pages, browsers, assistive technologies, dates, findings, owners, and remediation status. Publish known limitations that materially affect access.

### 9. Preserve the assent evidence

Keep:

- the exact accepted document;
- version number and effective date;
- a stable integrity hash;
- account identifier;
- acceptance timestamp;
- assent method;
- the acceptance-screen wording and layout for that version; and
- a reasonable security record associated with the event.

Do not silently edit an already accepted version. Any material change should create a new version and require new acceptance. The button label should continue to make the legal consequence explicit.

### 10. Establish a request and escalation process

The `admin@badgersupports.org` address should have:

- at least two authorized maintainers for continuity;
- documented routing for privacy, security, access, records, and accessibility requests;
- identity-verification rules;
- response and escalation targets;
- a decision log for denied or limited requests; and
- a handoff plan when administrators change.

This keeps Nicholas or any one person from becoming the sole privacy or accessibility backstop.

## Research Sources

- Federal Trade Commission, [Protecting Personal Information: A Guide for Business](https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business)
- Federal Trade Commission, [Privacy and Security](https://www.ftc.gov/business-guidance/privacy-security)
- Wisconsin Legislature, [Wis. Stat. § 134.98—Notice of unauthorized acquisition of personal information](https://docs.legis.wisconsin.gov/statutes/statutes/134/98)
- U.S. Court of Appeals for the Seventh Circuit, [Domer v. Menard, Inc., No. 23-2672 (7th Cir. 2024)](https://law.justia.com/cases/federal/appellate-courts/ca7/23-2672/23-2672-2024-09-03.html)
- U.S. Court of Appeals for the Seventh Circuit, [Sgouros v. TransUnion Corp., 817 F.3d 1029 (7th Cir. 2016)](https://law.justia.com/cases/federal/appellate-courts/ca7/15-1371/15-1371-2016-03-25.html)
- W3C Web Accessibility Initiative, [Developing an Accessibility Statement](https://www.w3.org/WAI/planning/statements/)
- W3C, [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
- U.S. Department of Justice, [Guidance on Web Accessibility and the ADA](https://www.ada.gov/resources/web-guidance/)
- U.S. Department of Justice, [Title II Web Accessibility Rule Fact Sheet](https://www.ada.gov/resources/2024-03-08-web-rule/)
- UW–Madison, [Consistent Help and Accessibility Statements](https://it.wisc.edu/learn/make-it-accessible/fundamentals/consistent-help/)
- Meta, [Privacy Policy](https://www.facebook.com/privacy/policy/)
- Meta, [Cookies Policy](https://www.facebook.com/privacy/policies/cookies/)
- Instagram Help Center, [Embed an Instagram post or profile](https://help.instagram.com/620154495870484/)
- University Health Services, [Call for Help](https://www.uhs.wisc.edu/call-for-help/)
- 988 Suicide & Crisis Lifeline, [Official website](https://988lifeline.org/)

## Counsel Review Items

Ask reviewing counsel to focus on:

- Friends’ exact legal name, status, and authority;
- whether Badger Supports can and should be named as a contracting party;
- allocation of records and data responsibilities between the two organizations;
- copyright and ownership of works created by student employees, volunteers, Friends, or third parties, including work created with University or student-fee resources;
- enforceability and appropriateness of the $100 liability cap and narrow misuse provision;
- governing-law and Dane County venue provisions;
- employment, volunteer, and student-organization implications;
- Wisconsin breach-notification and record-disposal obligations;
- any applicable federal or other-state privacy requirements;
- treatment of minors, international access, and sensitive information;
- accessibility obligations under Titles I, II, or III of the ADA and any University requirements; and
- the relationship among Website terms, Badger Supports governing documents, University rules, ASM/GSSF requirements, and other agreements.

