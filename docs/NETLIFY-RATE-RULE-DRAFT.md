# Netlify rate rule — draft (START-HERE E3)

Ruled 30 October 2026: turn it on as drafted in the next code batch (START-HERE N1; DECISIONS › *Netlify rate rule
goes on*). Added the same day to `netlify/functions/api.mjs`, with `test/rate-rule.test.mjs`; it takes effect with the
deploy that carries it, and step 3 below checks it. Rebuilt on 30 October 2026; the 25 October draft was lost with its cloud container.

## Why a second layer

SPILL already limits itself (`netlify/lib/ratelimit.mjs`, DECISIONS › *Abuse resistance: the gaps the audit could
show*). Those limits run inside the function, so every refused request still starts the function and asks the
database, which wakes it from sleep. A Netlify rate rule refuses a flood at Netlify's edge first: no function call,
no database. Set looser than SPILL's own limits, it only ever stops traffic SPILL would refuse anyway.

## What the plan allows

From Netlify's documentation (read 30 Oct 2026; links below). The site's plan reads `nf_team_pro` (Netlify connector,
30 Oct 2026).

- Rules written in code work on every plan; Pro allows **5 per project**. Rules made in the Netlify screens need
  Enterprise with HP Edge, so they are out.
- A function's rule goes in its exported `config` (`windowLimit`, `windowSize` in seconds, `aggregateBy`); it cannot go
  in `netlify.toml`. Counting per network address and domain (`["ip", "domain"]`) is on every plan.
- The longest window is **180 seconds**. A refused request gets **HTTP 429**, or is rewritten to a page you name.
- Rules are read at the end of each deploy and listed in its deploy log; an invalid rule does not fail the deploy.
  Blocking can start up to 10 seconds after a client goes over.

## The draft

One rule, on the one function that answers `/api` (`netlify/functions/api.mjs`, whose `config` today is
`{ path: ["/api", "/api/*"] }`):

```js
export const config = {
  path: ["/api", "/api/*"],
  // Netlify's edge refuses a flood before the function or the database sees it. Looser than SPILL's own
  // api.ip ceiling (3,000 per 10 minutes, about 900 per 3 minutes), so it only stops what SPILL would refuse.
  rateLimit: { windowLimit: 1500, windowSize: 180, aggregateBy: ["ip", "domain"] },
};
```

Not covered, on purpose: the pages themselves (Netlify's CDN answers them without the function) and the two timers
(`sync.mjs`, `worker.mjs`), which Netlify calls itself.

## Risks

- **Shared campus addresses.** Many students can share one network address. 1,500 requests in 3 minutes from one
  address is far above a busy evening, but a launch-day crowd behind one address was not measured (unverified).
- **What a refused person sees.** SPILL's own refusals carry a readable message and `Retry-After`. Netlify's 429 comes
  without SPILL's message, and how the homepage and portal show it was not tested (unverified). A rewrite to a static
  page would need that page's words to be editable, like every other word on the site.
- **It counts every `/api` request**, the cached public reads included, which SPILL's own `api.ip` does not (it
  counts posts). That is why the draft sits well above it.

## Decisions for the owner

| Decision | Options (recommended first) |
|---|---|
| Turn the rule on? | **(Recommended) Yes, as drafted, in the next code batch.** It is on the current plan and only refuses floods SPILL would refuse anyway. · **Not yet.** Wait until real traffic after launch shows what a busy address looks like. · **Lower limit.** Tighter protection, more risk to shared addresses. |
| What a refused request gets | **(Recommended) Netlify's 429.** Nothing new to build. · **A rewrite to an editable "busy" page.** Needs a new page and its text. |

## Turning it on, checking it, turning it off

1. A session adds the `rateLimit` line above to `netlify/functions/api.mjs` with a test that reads the config, and
   commits it.
2. The owner publishes with the laptop deploy as usual.
3. Check: the deploy log lists the rate limiting rule as valid (Netlify › Deploys › that deploy › Deploy log).
4. Turn off: a session removes the line and the owner deploys again (Netlify documents no switch for code rules; this
   is inferred).

## Sources

- Netlify, *Rate limiting*: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/ (read 30 Oct 2026)
- SPILL's own limits: `netlify/lib/ratelimit.mjs › LIMITS`; DECISIONS › *Abuse resistance: the gaps the audit could show*.
