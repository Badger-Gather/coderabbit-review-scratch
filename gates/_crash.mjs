/* gates/_crash.mjs — the one answer to "did this check throw?", read by both runners.
   =============================================================================
   CONTRACT RULE 9, 4 September 2026: **a crash is a failure.** No runner may classify a check
   that threw as `ok`. This file is that rule, in one place, because both runners have to give
   the same answer and a predicate written twice is a predicate that drifts.

   WHY IT EXISTS AT ALL — the preflight review's finding 4, reproduced before it was fixed:

     gates/rules.mjs was wrapped in try/catch on 3 September so a throw would stop reading as
     DID NOT RUN. The catch turns the throw into `find('P1','crashed',…)` and the file's tally
     still prints — `1 findings (1 P1, 0 P2)`. ops/audit.mjs read that tally, found no P0, no
     `N failed` and no `FAIL` line, and printed

       ok   rules   1 findings (1 P1, 0 P2)

     …and exited 0. None of the content-policy assertions had run. The gate reported green
     having checked nothing, which is the false-green class this repository has already paid
     for three times: `node a.mjs b.mjs c.mjs`, ops/check.mjs resolving its gate directory one
     level too high, and browser_check.mjs dying on its second instruction after the sign-in
     button was relabelled.

   THREE STATES, AND THEY MUST NOT COLLAPSE INTO EACH OTHER.

     ran and found nothing   a tally, no findings          →  ok
     did not run             no tally, and nothing threw   →  DID NOT RUN
     crashed                 something threw               →  CRASHED

   The middle one already had a detector and it was right; what it did NOT have was the third
   state to hand the crash to, so a crash could only be reported as one of the other two — as
   DID NOT RUN when the throw escaped (honest, but it names the wrong cause), and as `ok` when
   the check caught the throw itself (finding 4). Both runners now report all three separately,
   and gates/cal_crash.mjs fails if any two of them ever give the same answer.

   THE TWO SHAPES A CRASH TAKES, and neither is detectable by the other's evidence:

     1. IT ESCAPED. Node prints its own uncaught-exception report — a banner line and at least
        one stack frame indented by exactly four spaces — and the process exits non-zero. The
        stack is the evidence; it is looked for at four-space indentation precisely so that a
        runner ECHOING a child's crash (every echo in this package indents by 5, 6, 8, 11 or 12
        spaces) is not itself read as having crashed.

     2. IT WAS CAUGHT AND FILED. The check wrapped its own body, turned the throw into a finding
        and printed a tally anyway. There is no stack and the exit code is 0, so the only
        evidence is the finding's own code — the convention is `[crashed]`, which gates/rules.mjs
        already used, and `[crash]` and `[threw]` are accepted as the same statement so a check
        that says it a slightly different way is still heard.

   THE EXIT CODE IS DELIBERATELY NOT A TRIGGER, and that is the one non-obvious decision here.
   ops/check.mjs's source checks "set their exit code only when their own tally is non-zero"
   (its own comment, RIG-DEAD-2), so a non-zero exit there means a check that ran and FAILED —
   reporting that as a crash would misname a real finding and teach people to distrust the word.
   Every crash worth catching announces itself in the output, and the output is the result.
   Callers that already read the exit code keep doing so; they pass it in only so the reason
   this file returns can name it.

   WHAT IT STILL CANNOT SEE, stated rather than left to be discovered: a check that catches its
   own exception, prints NEITHER a stack NOR a `[crashed]` finding, and then prints a clean
   tally. Nothing in its output distinguishes that from a clean run. The way that is closed is
   the convention above — a check that catches its own throw files it under `[crashed]` — not by
   guessing here.
*/

/* Node's own frame, at exactly four spaces, and the location must look like a location:
   `    at fn (/path:1:2)`, `    at /path:1:2`, `    at file:///…`, `    at node:internal/…`. */
const STACK_FRAME = /^ {4}at (?:new |async )?(?:[\w$.<>[\]]+ )?\(?(?:\/|file:\/\/|node:|[A-Za-z]:[\\/])/m;

/* The banner above it, and the two shapes a fatal takes when it has no frames to print. */
const FATAL_BANNER = /^(?:[A-Za-z_$][\w$]* ?Error\b|Uncaught\b|throw er;|\s*\^$)/m;

/* A check that caught its own throw and filed it. `[crashed]` is the convention gates/rules.mjs
   set; the other two are accepted so a synonym is still heard rather than silently green. */
const SELF_FILED = /^[ \t]{0,2}P\d+ \[(?:crashed|crash|threw)\]/m;

/**
 * Did this child throw?
 * @param {string} out   everything the check printed, stdout and stderr together
 * @param {number|null} code  its exit code, used only to make the reason specific
 * @returns {{how: 'self-filed'|'uncaught', why: string} | null}
 */
export function crashOf(out, code) {
  const text = String(out == null ? '' : out);
  const exit = (code === null || code === undefined) ? null : Number(code);
  const exited = exit ? ' (it exited ' + exit + ')' : '';

  if (SELF_FILED.test(text)) {
    const first = (text.match(SELF_FILED) || [''])[0].trim();
    return {
      how: 'self-filed',
      why: 'it caught its own exception and filed it under ' +
           (first.match(/\[(\w+)\]/) || [, 'crashed'])[1] +
           ' — everything it had not reached yet went unchecked, so this is not a clean run',
    };
  }
  if (STACK_FRAME.test(text) || FATAL_BANNER.test(text)) {
    const frame = (text.match(/^ {4}at [^\n]*/m) || [''])[0].trim();
    return {
      how: 'uncaught',
      why: 'an exception escaped it' + exited + (frame ? ' — ' + frame.slice(0, 110) : ''),
    };
  }
  return null;
}

export default crashOf;
