/* SCENARIO LIBRARY — Testing Mode Set 1 (24 November 2026).
 *
 * Fictional SPILLs seeded at every meaningful state of the case pipeline (SC-01…SC-26, audit
 * §6 Sets 1–5), plus the practice and people scenarios (SC-27…SC-32, §6 Sets 6–7, built in
 * Set 3), loaded by the one existing "Load fictional data" action (ruling D2: no second
 * load) and removed by the same switch-off cleanup as every other test case: every scenario
 * case is an is_test case created through recordIntake, and everything on it is written by the
 * real domain functions (screening, matching, responses, packages, questions, leadership), so
 * clearFictional already knows how to delete all of it.
 *
 * Each case carries a marker — a case_events row, event 'scenario_seeded', details
 * { scenario: 'SC-01' } — so per-scenario reset can find exactly the cases a scenario seeded
 * (some scenarios seed more than one case: SC-05's duplicate collapses to one, SC-13's two
 * prior declines live on their own cases, all marked SC-13).
 *
 * States that need time to pass (expiry, staggered deadlines, a nearly-due draft) are reached
 * by passing backdated `now`/`at` inputs to the same domain functions, never by editing a
 * status column. Mail moves the way it moves in Testing Mode: the queue is claimed in capture
 * mode and each message is recorded sent (or, for SC-16, failed) through recordResult, which
 * is what runs the send hooks that turn approved offers into offered ones, a queued package
 * into a sent one, and a failed offer into dispatch_failed.
 *
 * Content is fictional, in a SPILLer's own voice, on fictional addresses
 * (fictional.spiller.scNN@…). Nothing in a message body labels itself fictional; the
 * catalogue, the markers and the addresses carry that.
 */

import { SpillError } from "../netlify/lib/errors.mjs";
import { caseEvent } from "../netlify/lib/audit.mjs";
import { loadPrincipal } from "../netlify/lib/people.mjs";
import { SCENARIO_GUIDES } from "./scenario-guides.mjs";
import { claim, recordResult, enqueue, holdWatch } from "../netlify/lib/mail/queue.mjs";
import { recordIntake, saveScreening, clearCase, flagCase, setCoordinator } from "../netlify/lib/domain/cases.mjs";
import { propose, approveDispatch, accept, decline, expireAssignment } from "../netlify/lib/domain/assignments.mjs";
import { saveDraft, submitResponse, requestRevision, approveResponse, markNotUsable } from "../netlify/lib/domain/responses.mjs";
import { compose, approve as approvePackage, send as sendPackage, previewProof } from "../netlify/lib/domain/packages.mjs";
import { ask, answer } from "../netlify/lib/domain/questions.mjs";
import { assignReviewer, recordConsult, socLinkOpened, close as closeReview } from "../netlify/lib/domain/leadership.mjs";
import { openPause, applyClear } from "../netlify/lib/domain/pauses.mjs";
import { applyBounce } from "../netlify/lib/domain/inbound.mjs";
import { applyExport } from "../netlify/lib/domain/resources.mjs";
import { fixtureExport, FIXTURE_RESOURCES } from "./fixtures.mjs";

/* ---------- people (fixture emails from ops/fixtures.mjs) ---------- */

const RC_EMAIL = "jordan.rivera@example.org";        // Response Coordinator
const AD_EMAIL = "priya.natarajan@example.org";      // Associate Director
const ALEX = "alex.moreno@example.org";
const BLAKE = "blake.oneill@example.org";
const CHARLIE = "charlie.nguyen@example.org";
const DANA = "dana.walsh@example.org";
const EMERY = "emery.santos@example.org";
const FINLEY = "finley.adeyemi@example.org";
const GRAY = "gray.lindqvist@example.org";
const WREN = "wren.nakamura@example.org";
const HOLLIS = "hollis.park@example.org";

const spiller = (id) => `fictional.spiller.${id.toLowerCase().replace("-", "")}@wisc.edu`;
const hoursAgo = (h) => new Date(Date.now() - h * 3600000);
const hoursAhead = (h) => new Date(Date.now() + h * 3600000);

/* ---------- shared steps ---------- */

async function ctx(db) {
  const cache = new Map();
  const person = async (email) => {
    if (!cache.has(email)) {
      const row = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0];
      if (!row) throw new Error(`scenario seed: fixture person missing: ${email}`);
      cache.set(email, await loadPrincipal(db, row.id));
    }
    return cache.get(email);
  };
  return { person, rc: await person(RC_EMAIL), ad: await person(AD_EMAIL) };
}

const freshCase = async (db, caseId) => (await db.query(`SELECT * FROM cases WHERE id = $1`, [caseId])).rows[0];
const assignmentsOf = async (db, caseId) => (await db.query(`SELECT * FROM assignments WHERE case_id = $1 ORDER BY slot, created_at`, [caseId])).rows;
const assignmentFor = async (db, caseId, email) => {
  const p = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0];
  return (await db.query(`SELECT * FROM assignments WHERE case_id = $1 AND person_id = $2 ORDER BY created_at DESC LIMIT 1`, [caseId, p.id])).rows[0];
};

/* Move queued mail the way Testing Mode does: claim in capture mode, file in the test mailbox,
 * record the result — the send hooks do the state changes. `fail(message)` marks a delivery
 * failure instead; the queue's own retry/backoff runs, and the loop steps its clock forward so
 * a message that must fail for good (SC-16) reaches the domain's failure path in one seed. */
async function flushMail(db, { now = new Date(), fail = null } = {}) {
  let clock = now.getTime();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "scenario-seed", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      const failed = !!(fail && fail(m, o));
      if (!failed) {
        await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
          [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      }
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: failed ? "failed" : "sent",
        gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test-mailbox.invalid>`,
        error: failed ? "fictional delivery failure" : "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("scenario seed: mail did not settle");
}

async function mark(db, scenarioId, caseId, index) {
  await caseEvent(db, caseId, "scenario_seeded", { actorKind: "system", details: { scenario: scenarioId } });
  // Scenario cases sort after the two long-standing fictional SPILLs in created_at order, so
  // anything that picks "the first test SPILL" keeps picking one of those, as it did before.
  await db.query(`UPDATE cases SET created_at = NOW() + ($2 * INTERVAL '1 second') WHERE id = $1`, [caseId, 120 + index * 30]);
}

async function intake(db, scenario, { address, message, now, nonce = null }, index) {
  const r = await recordIntake(db, { address, message, nonce, isTest: true, now: now || new Date() });
  if (r.duplicate || !r.caseId) throw new Error(`scenario seed: intake for ${scenario.id} came back a duplicate`);
  await mark(db, scenario.id, r.caseId, index);
  return r.caseId;
}

async function screen(db, c, caseId, { urgency = "Non-Urgent", primary, secondary = null, screenedText, reviewed = true }) {
  const kase = await freshCase(db, caseId);
  const body = screenedText !== undefined ? screenedText : (await db.query(
    `SELECT body FROM case_messages WHERE case_id = $1 AND kind = 'original' ORDER BY version LIMIT 1`, [caseId])).rows[0].body;
  return saveScreening(db, c.rc, { caseId, version: kase.version, urgency, primaryTopic: primary, secondaryTopic: secondary, screenedText: body, reviewed });
}

async function cleared(db, c, scenario, content, { primary, secondary = null, now }, index) {
  const caseId = await intake(db, scenario, content, index);
  const s = await screen(db, c, caseId, { primary, secondary });
  await clearCase(db, c.rc, { caseId, version: s.version });
  return caseId;
}

/* Propose to the named supporters, approve the dispatch, and let the mail hooks offer them. */
async function offer(db, c, caseId, emails, { at = null } = {}) {
  const ids = [];
  for (const e of emails) ids.push((await c.person(e)).personId);
  let kase = await freshCase(db, caseId);
  const p = await propose(db, c.rc, { caseId, version: kase.version, personIds: ids });
  kase = await freshCase(db, caseId);
  await approveDispatch(db, c.rc, { caseId, version: kase.version, assignmentIds: p.created.map((a) => a.id) });
  await flushMail(db, at ? { now: at } : {});
  return assignmentsOf(db, caseId);
}

async function acceptAs(db, c, assignment, at) {
  const supporter = await c.person((await db.query(`SELECT email FROM people WHERE id = $1`, [assignment.person_id])).rows[0].email);
  return accept(db, supporter, { assignmentId: assignment.id, at: at || hoursAgo(10) });
}

async function submitAs(db, c, assignment, body, at) {
  return submitResponse(db, { assignmentId: assignment.id, actorId: assignment.person_id, body, source: "portal", at: at || hoursAgo(9) });
}

async function approveLatestResponse(db, c, assignment) {
  const r = (await db.query(`SELECT id FROM responses WHERE assignment_id = $1 ORDER BY version DESC LIMIT 1`, [assignment.id])).rows[0];
  await approveResponse(db, c.rc, { responseId: r.id });
  return r.id;
}

/* A case taken all the way to an approved package. Returns { caseId, pkg }. */
async function toPackage(db, c, scenario, content, { primary, secondary = null, writers, resources = [] }, index) {
  const caseId = await cleared(db, c, scenario, content, { primary, secondary }, index);
  const asg = await offer(db, c, caseId, writers.map((w) => w.email));
  const responseIds = [];
  for (const w of writers) {
    const a = await assignmentFor(db, caseId, w.email);
    await acceptAs(db, c, a);
    const resp = await submitAs(db, c, a, w.response);
    await approveResponse(db, c.rc, { responseId: resp.id });
    responseIds.push(resp.id);
  }
  const kase = await freshCase(db, caseId);
  const pkg = await compose(db, c.rc, { caseId, version: kase.version, responseIds, resources: resources.map((resourceId) => ({ resourceId })) });
  return { caseId, pkg };
}

async function approvePkg(db, c, caseId, pkg) {
  const kase = await freshCase(db, caseId);
  await approvePackage(db, c.rc, { packageId: pkg.id, contentHash: pkg.content_hash, caseVersion: kase.version, previewToken: previewProof(c.rc, pkg) });
}

const pad = (text, target, filler) => {
  let out = text;
  while (out.length < target) out += filler;
  return out.slice(0, target).trimEnd();
};

/* ---------- content ---------- */

const SC01_MESSAGE = `Hi, I'm Maya and I'm a freshman in Sellery Hall. I feel kind of embarrassed writing this but I haven't made any close friends here.

My roommate goes home most weekends and I usually just sit in our room watching Netflix or looking at everyone's stories of them going out. I got a bunch of people's snaps during welcome week but we never actually hung out. I eat alone at the dining hall most nights. I thought the first snow would be fun but it just made me miss home.

Is it too late to make friends in November? My number is 608-555-0147 if that matters.`;

const SC02_MESSAGE = `i failed my chem exam :(`;

const SC03_PARAGRAPHS = [
  `Sorry in advance this is probably going to be really long. I don't really know who else to tell all of this to.`,
  `My parents are getting divorced. My mom told me in September over the phone and I have been trying to act like everything is normal since then. I knew they weren't doing great but I didn't think this would happen while I was in college. I was making dinner with my roommates when she called and I just went back out and ate with them afterward like nothing happened.`,
  `My mom calls me almost every night now and most of the time it's about something my dad did or asking me what I think she should do. I love my mom and want to be there for her but sometimes I'm sitting at College Library trying to do homework and end up outside talking to her for an hour. Then I feel horrible because I was annoyed the entire time. My dad barely talks about it. He just sends me reels and asks how school is going. It is so weird.`,
  `Thanksgiving is coming up and apparently I'm supposed to figure out how to split my time between them. My younger brother keeps texting me asking what is happening and I don't know either. I'm the oldest so everyone asks me. I used to be excited about going home and now I keep checking if I can change my bus ticket.`,
  `School is also going terribly. I got a 58 on an exam I actually thought went okay. I have a paper that was due two weeks ago. Every time I open the Google Doc I stare at it and then go on my phone. I keep saying I'll email my professor tomorrow and then tomorrow comes and I'm even more embarrassed. My advisor emailed to check in and I haven't replied. I literally know what I should be doing in almost every part of my life and I'm not doing it.`,
  `My living situation is also not great. I live with two girls I met through a roommate Facebook group and we got along really well at first. One of them basically moved her boyfriend in without asking. He showers here, eats our food, is in the living room when I get home from work. I finally said something in the apartment group chat and now I feel like both of them think I'm being dramatic. They went to Target together the other day and seeing them come back with Starbucks made me want to cry. I know how stupid that sounds. We used to do those things together.`,
  `I'm working more because my dad's hours got cut and I'm worried about asking my parents for money. They haven't actually told me I need to pay for more but I can tell money is stressful right now. I feel guilty every time I buy coffee or go out even though it's not like a $6 coffee is going to fix anything. I pick up shifts whenever someone asks. I'll get home exhausted and then somehow stay up until 2 or 3 scrolling TikTok because it's the only time nobody needs anything from me. Then I wake up late and miss class.`,
  `My best friend from home is having a really good semester. She joined a bunch of clubs and started dating someone. When we FaceTime I mostly let her talk because I don't want to ruin her mood. I miss her so much and I also get weirdly jealous whenever I see her posting with her new friends. I hate that I feel that way. I muted her story for a week and felt like a terrible friend.`,
  `Here are the things I keep saying I'll do:
- email my professors
- answer my advisor
- tell my mom I can't talk every night
- ask my roommates if we can sit down and talk
- go to tutoring
- call my friend and actually tell her how I'm doing`,
  `I haven't done any of them. I keep watching videos about burnout and people pleasing and family boundaries and sometimes I think they're helpful but mostly I just end up feeling like I'm doing everything wrong. Everyone online has a name for what's happening to them and a five step plan to fix it. I made an entire Notion page for getting my life together and then didn't open it again.`,
  `I cried in the library bathroom tonight and went back upstairs to finish a discussion post. Then someone from my class asked if I was going to the game this weekend and I said maybe. I don't think anybody in my life knows how bad things have gotten because I've only told everyone a little bit. My roommates know about the paper, my friend knows about my parents, my mom knows I'm working a lot. Nobody knows all of it.`,
  `I don't really need somebody to give me a schedule or tell me to go to office hours. I know those things exist. I think I just want to hear from someone who has had stuff happening at home while they're supposed to keep being a normal college student. I don't know how to ask my mom to call less without making her feel like she has nobody. I don't know what to say to my professors this late. I don't know if I should look for a sublet for spring or if that would make things worse.`,
  `I just really miss how things felt in August. I keep thinking if I could have one normal week I'd catch up on everything but every week something else happens. Sorry this was so long. Thank you if you actually read it.`,
];
const SC03_MESSAGE = SC03_PARAGRAPHS.join("\n\n");

const SC04_MESSAGE = `🚨 UW STUDENT EXCLUSIVE 🚨

You have been selected for a $500 student rewards gift card! Limited spots available. Verify your student account and submit the processing fee to claim your reward. Offer expires in 24 hours.

Reply STOP to unsubscribe.`;

const SC06_MESSAGE = `I transferred from a community college this fall and honestly miss my old school. I know I'm lucky to be at Madison but I'm a junior who feels like a freshman except nobody else is looking for friends.

People talk about stuff everyone apparently knows about UW and I just pretend I know what they're talking about. I'm constantly trying to be more outgoing than I actually am. I get home exhausted and I'm not even doing that much socially.`;

const SC07_MESSAGE = `idk what's going on with me but i've barely slept for like 3 weeks. i'll be awake until 3 or 4 and then get up at 6 for work. everything feels weird and i can't focus.

i've also been getting really anxious about going back to my apartment. nothing happened there that i know of but sometimes i sit in my car for an hour because i can't make myself go inside. yesterday i drove around instead of going home.

my friends think i'm just busy. i'm starting to scare myself a little with how different i feel lately.`;

const SC08_MESSAGE = `I'm first gen and my parents are VERY invested in how I'm doing here. My sister mentioned one of my exam grades and now every call turns into an argument. My dad said he might not pay for spring if I keep getting grades like this.

I'm supposed to go home for Thanksgiving and I feel sick thinking about it. I know my parents are going to bring it up in front of everyone. I wish I could stay in Madison but I don't feel like I can tell them that.`;

const SC09_MESSAGE = `Someone I was really close with in high school died over the summer and I just found out last week through an Instagram post. We hadn't talked in a while. Nothing happened, we just stopped talking after graduation.

I keep looking at our old messages and thinking about all the times I meant to reach out. I feel weird being this upset when there were people way closer to them. I've had to leave lecture twice this week because I started crying. I don't know what to do with all of this.`;

const SC10_MESSAGE = `My grandpa died in October and I thought I was handling it pretty well until recently. I used to call him on my walk back from class. Sometimes I still take my phone out to call him before remembering.

Nobody here knew him. My friends are supportive but I don't think they understand why I'm still having a hard time a month later. Sometimes I'll randomly get really sad in the middle of doing something normal. Has anyone else lost someone while away at school?`;

const SC11_MESSAGE = `My manager cut my hours from 20 to 9 a week and I have no idea how I'm paying rent next month. I've applied to other campus jobs but haven't heard back.

My friends keep asking me to go out and I keep making excuses because I literally can't afford it. I have some savings but not enough. I've typed an email asking my manager for more shifts about six times and haven't sent it. Has anyone dealt with this before? I'm embarrassed to ask for help with money.`;

const SC12_MESSAGE = `I swear friendship breakups are worse than actual breakups sometimes. My best friend here got really close with someone from her lab and I found out through an Instagram story that they went out with our other friends without me.

I haven't said anything because I don't want to sound possessive. I've just been matching her energy and now we barely talk. We have all the same friends so I can't really distance myself without losing everyone else too. I miss her but I don't want to beg someone to be my friend.`;

const SC13_MESSAGE = `does anyone else study really hard for an exam and then completely blank when they actually take it?

i can do practice exams at home and explain stuff to my friends. then i sit down for the real exam and suddenly can't remember basic things. it's happened in two different classes now. i've tried office hours and timed practice and everything.

i'm so tired of people telling me to study more. i feel anxious days before every exam now.`;

const SC13_PRIOR_1 = `Everyone in my stats study group finishes the homework in like 45 minutes and it takes me three hours. I like stats but I'm starting to feel stupid.`;
const SC13_PRIOR_2 = `I have a history paper due tomorrow and I've spent two hours changing the title of my Google Doc instead of writing it lol. I did the readings. I just can't start the actual essay.`;

const SC14_MESSAGE = `My older brother died in August right before I came back to Madison. He was 26. We were really close and I still have his texts pinned on my phone. Sometimes I read them when I miss him.

I've only told my roommate. People ask how my summer was and I don't know how to answer without making things awkward. I'm getting through school but I feel like part of me is still back in August. I just wanted to tell someone about him.`;

const SC15_MESSAGE = `Got rejected from the internship I really wanted. I'd made it to the final interview and everyone kept telling me it sounded like I had it. I stopped applying elsewhere which was probably dumb.

Opening LinkedIn rn is the worst thing I could do to myself but I keep doing it. Everyone is excited to announce something and I'm excited to announce another rejection email. I'm a senior and people keep telling me AI is going to make entry-level jobs harder to find. I don't even know where to start again.`;

const SC16_MESSAGE = `I live with five other people and our house is gross. There are dishes that have been in the sink for a WEEK. Every time I say something in the group chat someone reacts with a thumbs up and nothing happens.

I've started eating dinner on campus because I don't want to use our kitchen. We had a house meeting in September and it worked for maybe a week. How do you have this conversation without becoming the annoying roommate? We're all supposed to be friends.`;

const SC17_MESSAGE = `I'm a first gen student and I feel like everyone else just knows how college works. I got my financial aid summary and I don't know what half of it means. My parents don't understand it either. I've been googling things and getting different answers.

I know I can go to the financial aid office but I'm embarrassed that I'm already in college and don't know the difference between some of these things. Has anyone gone there with really basic questions before?`;

const SC17_DRAFT = `Hey! I'm also first gen and I remember trying to figure out my aid offer with my mom. We had no clue which parts were loans and which were money I didn't have to pay back. I felt like everyone else had gotten a lesson on this that I missed.

I was nervous to go to the financial aid office too. The person I met with was really patient with me, even when I asked the same question twice. I can't speak for every appointment, but mine felt a lot less intimidating than I expected.

I brought my aid summary and a few questions on my phone. Having something to look at helped when I got nervous and forgot what I'd wanted to ask. One thing I wish I'd asked at my first appointment was whether`;

const SC18_MESSAGE = `I started going by a different name sophomore year. Most professors have been great about it but one keeps using my old name even though I've emailed him and talked to him after class. It's a big lecture and every time it happens I feel like everyone is looking at me.

I don't know if he's doing it on purpose or not. I'm tired of correcting him. Part of me wants to send another email and part of me just wants to stop going to lecture.`;

const SC18_STRONG = `I'm sorry you're dealing with this. Having to correct someone repeatedly sounds exhausting, especially in front of a whole lecture hall. It's understandable that you're tired of it, regardless of whether he means to do it.

I've had a professor repeatedly mispronounce my name. That's not the same situation, but I remember worrying about whether I'd have to correct him every time I raised my hand. It made me participate less. Eventually I sent a short follow-up email, and in that particular class it helped.

I hope you know that wanting to be addressed by your name isn't asking for too much. Whether you decide to contact him again or look for support elsewhere, you deserve to feel comfortable going to class.`;

const SC18_WEAK = `Hey, thanks for sharing, that sounds really tough. I'm sure he doesn't mean anything by it. Try not to let it get to you — the semester will be over soon. You got this!`;

const SC19_MESSAGE = `I got my paper back and the grade was fine but my professor left SO many comments. One of them was basically that I'm defending an opinion I haven't really thought through. Which is probably fair but I've been thinking about it for two weeks.

I always thought writing was something I was good at. Now I'm second guessing everything I write. How do you get better at taking feedback without making it about your entire personality?`;

const SC19_RESPONSE = `Honestly the fix is pretty easy. You should write down all the arguments against your thesis first and then prove them wrong. Figure out what your professor wants and give her that. That's how I got my grades up.

I'd also decide your thesis before you do the reading so you don't waste time. If you do those two things you should be fine. I have an outline template if you want it.`;

const SC20_MESSAGE = `My roommate has friends over in our dorm until like 2 or 3 am on weeknights. I've asked her twice to stop and both times she apologized and went right back to doing it. I have an 8:50 and I'm so tired all the time.

I bought earplugs but I feel like I shouldn't need earplugs every night in my own room. I don't want to involve our House Fellow yet because that might make things awkward. I don't know what else to say to her.`;

const SC20_RESPONSE = `Hey, I had basically the same roommate situation last year. Just text me at 608-555-0199 or email blake.oneill.personal@example.com and I'll tell you what I did. I don't check this site much so don't bother going through the official process again. We can talk directly and figure it out.`;

const SC21_MESSAGE = `Has anyone taken a semester off and not regretted it? I'm a junior and doing fine academically but I'm so tired of school. I got an opportunity to work with a farm program this spring and I'm actually excited about it.

My parents hear 'drop out', my advisor is worried about graduation requirements, and my friends don't want me to leave. I feel like everyone is answering based on what they would do. I'm scared I'll regret leaving but also scared I'll regret staying.`;

const SC22_MESSAGE = `I joined a research lab this semester and I'm pretty sure I'm the only sophomore there. Everyone is super nice but I understand maybe half of what's going on in lab meetings. I'll spend the whole meeting trying to think of something smart to say and then not say anything.

My PI asked if I was finding my footing and I said yes even though I have no clue what I'm doing most of the time. I was so excited when I got this position and now I feel like they made a mistake hiring me.`;

const SC22_RESP_A = `Hi! I was the only undergrad in my lab for a year and I remember feeling like everybody else had read papers I hadn't even heard of. It was hard to enjoy being there when I was constantly worrying about how I sounded.

For me things got easier when I had one small project that I understood pretty well. A grad student asked me a question about it one day and I actually knew the answer! It took a while before I felt like I belonged there.

I don't know what your PI expects, but being new and still learning doesn't mean you were a bad hire. You got the position for a reason, and you don't have to know everything right now.`;

const SC22_RESP_B = `I'm a senior who's been in a lab since sophomore year. I totally relate to replaying meetings afterward. Once I asked a grad student how long it took her to understand what was going on, and she told me she felt lost for most of her first semester too. That made a big difference for me.

I started asking small questions about figures I didn't understand. Sometimes other people were confused too! It didn't fix the imposter syndrome immediately, but it made meetings less stressful. I hope you give yourself some credit for showing up and learning.`;

const SC23_MESSAGE = `I'm a second-year grad student and I'm falling behind on everything except my TA responsibilities. My students get grades back on time and I answer their emails. Meanwhile my own seminar paper is due in three weeks and I have a folder full of PDFs and no draft.

I love teaching because at least I feel competent doing it. Other people in my cohort are presenting at conferences already and I'm just trying to get through the week. My advisor keeps asking how it's going and my answers keep getting more vague. Would love to hear from another grad student who's dealt with this.`;

const SC23_RESP_A = `I'm in my third year and relate to this a lot. Grading has a clear endpoint and my own research rarely feels finished. I used to put all my own work off until after teaching, and by then I was tired.

Something that helped me was writing with a friend twice a week. We just sat together with our documents open. I also started sending my advisor short updates, even when I hadn't made much progress. It took some of the dread out of her emails. Your experience makes sense to me, and I hope you're able to make some room for your own work too.`;

const SC23_RESP_B = `Thanks for sharing this. I also enjoy teaching, which made it hard to notice how much time I was giving it. I felt guilty if my students waited for an email but somehow let my own paper sit for weeks.

I started reserving an hour before checking email for my own writing. Some mornings I only got a few sentences down, but that was still more than before. It was helpful to remember that my work deserved time just as much as my students' work did. I hope you can find something that works for your schedule.`;

const SC24_MESSAGE = `My dad lost his job in September after 19 years and my mom has basically been treating me like her therapist since then. I'm the oldest and I live three hours away but somehow everyone calls me about everything. She tells me things about my dad and then tells me not to tell him she told me.

I love them but I'm 20. I don't know how to help them figure out their marriage or finances. Every time my phone rings at night I get stressed before I even look at it. How do you set boundaries when your family is actually going through something difficult?`;

const SC24_RESP_A = `I went through something similar when my mom lost her job my junior year. I wanted to be available whenever she needed me, but I was getting to the point where I dreaded seeing her name on my phone. I felt guilty about that for a long time.

What helped me was agreeing on a time to talk each week. I still called and listened, but I didn't have to drop everything at night. It didn't go perfectly at first. I hope you know it's possible to care about your parents and also need time for yourself.`;

const SC24_RESP_B = `The part about getting stressed before even looking at your phone really stood out to me. That sounds tiring. I used to feel like I had to be ready for a serious conversation whenever my mom called.

In my family it helped to talk while we were walking the dog. It gave us a natural time to end the call, which felt less awkward than me having to say I needed to go. It might look different for you. I hope there's someone in Madison you feel comfortable talking to as well.`;

const SC24_RESP_C = `Hi, I'm sorry you're having to deal with this on top of school. It sounds like you're being put in the middle of things you never signed up for.

My parents went through a rough time when I was a sophomore. I remember feeling responsible for making everybody feel better even though I couldn't really change what was happening. It took me a while to realize I didn't need to have an answer every time somebody called. Sometimes all I had to offer was a little time to listen. You're allowed to have your own needs in this too.`;

const SC25_MESSAGE = `This is probably such a dumb thing to write about but I failed my driving test for the third time. I'm a senior and still don't have my license. Everyone else got theirs in high school and I hate telling people I don't have one.

I keep seeing jobs I want to apply for after graduation and wondering how I'd get there. I don't need parking tips, trust me I've heard them all. I know it's not that deep but for some reason this is the thing making me feel like I'm failing at being an adult.`;

const SC25_RESP_A = `This doesn't sound dumb to me. I didn't learn to swim until I was 21, and for years I made up excuses whenever friends wanted to go to the pool. The embarrassment ended up being a bigger deal than learning to swim itself.

When I finally told a friend, she barely reacted. That helped me realize I'd been judging myself a lot more than she was. I'm glad you wrote about this. There's no age by which you're supposed to have everything figured out.`;

const SC25_RESP_B = `I failed my driving test twice, both times on the same thing. It was frustrating because I'd done it fine in practice. I had to remind myself that the test was about a particular skill, not whether I was a capable person.

I get why you're also worried about jobs. I didn't have a car at my first job and had to work out transportation separately. It wasn't ideal, but there were options I hadn't considered. I hope the next test goes well, whenever you decide you're ready.`;

const SC26_MESSAGE = `I don't know if people usually submit these when they're doing well but I wanted to. I transferred here and spent most of September crying and wishing I'd stayed at my old school.

I started going to this club on Tuesdays and now I actually have people who text me asking if I'm coming. I have a Tuesday thing lol. I still have bad days but I don't dread being here anymore. Just wanted to say that somewhere :)`;

const SC26_RESP = `This was so nice to read! I remember how good it felt when I went from showing up to club meetings alone to having people save me a seat. It took longer than I'd hoped, but those small things made campus feel more like home.

I'm really glad you've found a group and that things are getting better. Thanks for sharing the good news with us.`;

/* SC-26's feedback: a small review queue of its own, not one row repeated. Each testimonial
 * is its own text on its own topic, at its own length, in its own month, the way real
 * submissions arrive; the ratings vary with them. Until 30 November 2026 the seed inserted
 * the same single testimonial on every build and nothing ever cleared it (the rows are
 * unlinkable by design, so the case clear could not reach them), so the queue filled with
 * identical copies — eight stood in production, all with the same words and the same month. */
const SC26_TESTIMONIALS = [
  { monthsAgo: 0, body: "It was nice to hear from another student who understood what transferring felt like. I didn't feel judged for having a hard time making friends." },
  { monthsAgo: 0, body: "My supporter got what it's like to fail a class you need for your major. I stopped feeling like I was the only one." },
  { monthsAgo: 1, body: "I wrote at like 1am because my roommate situation had gotten so bad I was sleeping in the library some nights. Both responses actually read what I wrote — one of them had lived in a house with five people too and knew exactly how the group chat thing goes. Things are not fixed but we had a house meeting and the dishes thing is better. I didn't think writing it out would help but it did." },
  { monthsAgo: 2, body: "I'm first gen and my financial aid summary might as well have been in another language. The person who wrote back had been through the same thing with their mom and explained which parts were loans in a way that finally made sense. I still had to call the aid office, but I knew what to ask." },
  { monthsAgo: 3, body: "Short version: it helped to hear I wasn't behind everyone else in my research lab. I ask questions in meetings now." },
];
const SC26_RATINGS = [
  { rating: 5, monthsAgo: 0 }, { rating: 4, monthsAgo: 0 }, { rating: 5, monthsAgo: 1 },
  { rating: 3, monthsAgo: 2 }, { rating: 4, monthsAgo: 3 },
];

/* ---------- Set 3 content: practice, people, pipeline (SC-27…SC-32) ---------- */

const MORGAN = "morgan.lee@example.org";   // Membership Coordinator
const CASEY = "casey.kim@example.org";      // Technical Coordinator
const TAYLOR = "taylor.brooks@example.org"; // Operations Coordinator
const HARPER = "harper.quinn@example.org";
const INDIGO = "indigo.reyes@example.org";
const JULES = "jules.bennett@example.org";
const ROBIN = "robin.newcomer@example.org";
const NOOR = "noor.haddad@example.org";
const NOOR_FIXTURE = { sub: "sub_fx_noor", email: NOOR, name: "Noor Haddad", preferredName: "Noor", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };
const TOBI = "tobi.aldana@example.org";
const PAX = "pax.meredith@example.org";
const PAX_FIXTURE = { sub: "sub_fx_pax", email: PAX, name: "Pax Meredith", preferredName: "Pax", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9010", comfort: { "adjusting-to-college": 2, "loneliness-and-isolation": 1 } } };
const TOBI_FIXTURE = { sub: "sub_fx_tobi", email: TOBI, name: "Tobi Aldana", preferredName: "Tobi", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };

const SC27_FAMILY = `I'm a sophomore and my parents still think I'm pre-med. I dropped a class I was failing in October and then switched from bio to history. I actually love history but I haven't told them any of this. My dad still tells people I'm going to be a doctor.

Every Sunday I basically make up what I did that week. My little sister knows and I feel bad asking her to keep it from them. I know I have to tell them eventually and I'm dreading going home. Has anyone had to tell their parents that their plans changed?`;

const SC27_ACADEMIC = `failed my ochem final and failed the class. it's a prereq for basically everything else i need. my parents think i had a good semester and i haven't told anyone yet. i keep opening the enrollment page for next semester and closing it.`;

const SC27_GRIEF = `My grandma died at the end of October. She was 87 and had been sick for a while, so a lot of people have said at least we had time to prepare. I know they're trying to help but it doesn't really make me feel better.

My parents worked evenings when I was little so I'd go to her house after school almost every day. When I left for Madison she packed me this huge tin of cookies and told me to call her every Sunday. I did, most weeks.

I still think of things to tell her. I got an interview last week and opened our messages without thinking. I even took a picture of the first snow because I thought she'd like it. Then I remembered. That happens a few times a day.

My friends are really kind but none of them met her. I don't know how to explain why I'm still sad without telling them my whole childhood. It's easier to just not bring it up.

I've also been avoiding my mom's calls. I know she's grieving too and I feel terrible about that. When we do talk we end up talking about groceries or school or something random because neither of us wants to start crying.

My grades are okay. I'm still going to work. I just really miss having her there for the small things. I don't know if anyone else has experienced this but I'd like to hear from someone who has.`;

const PRAC_RESP_HARPER = `Hey! I'm first gen too and I remember feeling embarrassed about not understanding my financial aid letter. My parents wanted to help but it was all new to them as well.

When I finally met with someone at the financial aid office, she went through my letter with me and explained the things I didn't understand. I brought a few questions on my phone so I wouldn't forget them. I can't promise everyone's appointment will be the same, but I was really glad I went. You're not expected to know all of this already.`;

const PRAC_RESP_INDIGO = `I remember how stressful it was when my hours got cut last spring. I was doing the math every time my friends asked me to grab food, and I didn't want to tell anyone why I kept saying no.

I eventually emailed my manager and asked if I could pick up shifts people dropped. I got a few extra hours back. My manager also told me about a campus emergency grant that covered the rest of my rent for that month. I didn't even know it existed.

It's understandable to feel uncomfortable asking for help. I hope you're able to find some support. Having your hours cut isn't a personal failure.`;

const PRAC_RESP_JULES = `It's frustrating when feedback on something you're proud of makes you question whether you're good at it at all. I can see why that comment stuck with you even though the grade was okay.

I got a similar comment once about writing like I was cross-examining a witness. I was really defensive at first because I thought making a strong argument was the whole point. Later I noticed I was ignoring things that didn't fit my argument, and I started changing the way I read my sources. I still catch myself doing it sometimes.

It changed how I felt about writing first, then how I wrote. I wonder whether there was any part of your professor's feedback that you found useful, even if it hurt to read.`;

const PRAC_FEEDBACK_DRAFT_JULES = `Good opening and specific reflection at the end. The middle paragraph spends a little too long on your experience; shorten it and connect it more directly to the student's concern about their confidence. Make sure the witness example is clearly about your own paper.`;

const PRAC_FEEDBACK_INDIGO = `Nearly ready. Please revise the emergency grant paragraph so it doesn't imply the same funding will be available to this student. You can share your own experience and note that current options can be checked. No other changes needed.`;
const PRAC_FEEDBACK_INDIGO_FIRST_DRAFT = "First draft of feedback. Too much summary, not enough detail about what to change. Need to reread before sending.";

const PRAC_FEEDBACK_HARPER = `Approved. You answered the student's actual question, shared a relevant experience and avoided promising what their appointment will be like. Nice work.`;

const SC29_NEW = [
  { ref: "AP-FXMILO01", name: "Milo Ferreira", pronouns: "he/him", email: "milo.ferreira@example.org", session: 1, daysAgo: 2, outcome: "declined",
    why: "My House Fellow mentioned SPILL to me because a lot of people on our floor come to my room to talk. I enjoy being there for my friends, but I don't always know what to say and sometimes I jump straight to advice. I'd like to learn how to listen better and know when something is beyond what I can help with.",
    resource: "I would share the UHS 24/7 mental health crisis line. I didn't know students could call outside regular office hours until someone told me about it my freshman year." },
  { ref: "AP-FXNINA01", name: "Nina Petrova", pronouns: "she/her", email: "nina.petrova@example.org", session: 2, daysAgo: 4, outcome: "withdrawn",
    why: "I'm a first-year grad student and a lot of people in my cohort are new to Madison. I'd like to get involved outside my department. I also like the written format because it gives me time to think about what I want to say.",
    resource: "The Madison Public Library downtown. I go there sometimes when I need to get out of the campus bubble. It's nice to have somewhere to spend time that doesn't revolve around school." },
  { ref: "AP-FXOMAR01", name: "Omar Haddad", pronouns: "he/him", email: "omar.haddad@example.org", session: 1, daysAgo: 6, outcome: "no_show",
    why: "I work about 20 hours a week in a dining hall. Sometimes students who come in near closing end up talking to me about their day or something they're worried about. I'd like to learn how to be supportive without taking on things I'm not equipped to handle.",
    resource: "The campus food pantry. I didn't know it existed my freshman year and I wish I had. I'd encourage people to look up the current hours and how to access it." },
];

const SC32_ANSWERS = {
  alex: { area: ["Response Coordinator"],
    why: "I've been a Student Supporter for two years and I've enjoyed learning how to write better responses. I'd like to help newer supporters work through feedback and make sure we're getting responses back to students on time without rushing them.",
    supporter_experience: "I've answered a little over 40 SPILLs. Early on I tried too hard to reassure people or come up with a solution. I've gotten better at actually listening to what they're asking for. I've also learned to let a coordinator know early if I'm uncomfortable with a topic.",
    feedback: "During an approved training exercise, another supporter wrote a response that was mostly advice. I asked her to look at what the student was asking for and which parts of her response addressed it. We talked through a couple changes together.",
    falling_behind: "I'd check what is overdue and reach out privately to see what's going on. If they need help, I'd work with the coordinator team to arrange coverage and adjust their workload. I'd also document what we agreed to.",
    confidentiality: "I wouldn't share SPILL content outside the authorized people and systems. If someone asks about a case they aren't assigned to, I would not discuss it. I'd follow the reporting process if I noticed a potential confidentiality issue.",
    anything_else: "I'm consistently available on Sunday evenings." },
  blake: { area: ["Membership Coordinator"],
    why: "I like organizing things and working with spreadsheets. I manage the roster for my club sport and have some experience tracking training requirements. I'd like to help make onboarding easier for new supporters.",
    supporter_experience: "I've been supporting for about a year and a half. I've learned to read the whole SPILL before deciding how to respond and to be realistic about how much time I have. I used to feel bad declining offers during exam weeks.",
    feedback: "One of my peers was having trouble keeping track of onboarding forms. I helped him make a checklist with the due dates and where to find each form. He got everything submitted the next week.",
    falling_behind: "I'd check their membership record and then send a private message about the specific requirement or deadline. Depending on what they need, I'd offer help finding the form, a pause, or coordinate coverage for outstanding work.",
    confidentiality: "Both student submissions and membership records should be treated as confidential. I'd only access information necessary for my role and ask before sharing anything I'm unsure about.",
    anything_else: "" },
  charlie: { area: ["Technical Coordinator"],
    why: "I'm a CS student and have used the portal as a supporter for two years. I'd like to work on making the forms and response tools easier to use. I also enjoy troubleshooting and helping people when they run into technical issues.",
    supporter_experience: "My first responses were usually written in one sitting and weren't always great. A coordinator suggested I reread the submission before sending anything, which helped a lot. Now I usually take a break between drafting and reviewing.",
    feedback: "In a CS discussion, a student in my group gave feedback that was accurate but came across as harsh. I showed him a couple examples and explained how I had interpreted them. We discussed how to make the comments more useful without changing the technical point.",
    falling_behind: "I'd first check whether the portal is showing the correct deadline and whether the draft or notification was saved properly. If it isn't a technical issue, I'd let the appropriate coordinator know so they can help with the workload.",
    confidentiality: "I'd follow least-privilege access and use test data for troubleshooting whenever possible. I wouldn't open confidential records unless necessary and authorized for the issue, and I'd document any access as required.",
    anything_else: "I have a list of portal bugs I've noticed as a supporter, without any student information in it." },
  dana: { area: ["Operations Coordinator"],
    why: "I'm interested in the scheduling and communication side of SPILL. I usually handle logistics for group projects and events in my other org. I think I'd be good at keeping track of deadlines and making sure people know what's expected.",
    supporter_experience: "I've supported for a year. I didn't realize how many campus resources I didn't know about until training. I've also gotten better at taking on a realistic number of assignments instead of accepting every offer.",
    feedback: "At my part-time job a coworker kept double-booking shifts. I asked her about it privately and learned her bus schedule had changed. We worked out a different shift arrangement with our supervisor.",
    falling_behind: "I'd look at the deadlines and assignments first to see what's actually outstanding. Then I'd reach out and coordinate coverage if needed. I'd also check whether something in our process made it hard for them to keep up.",
    confidentiality: "I would keep schedules, membership records and SPILL information in the approved systems and only discuss them with people authorized to access them.",
    anything_else: "I'm still figuring out my finals schedule. Could I revisit my availability before making a final commitment?" },
  emery: { area: ["Response Coordinator"],
    why: "I want to help with response reviews. The feedback I've received as a supporter has been really helpful, especially when a coordinator points out a specific part of my draft I could improve. I'd like to do that for other people.",
    supporter_experience: "I've been a supporter for three semesters. My first few responses were mostly summaries and suggestions. I'm more comfortable now acknowledging what someone is feeling without immediately trying to fix it.",
    feedback: "During practice training I reviewed a response that was kind but could have been written to almost anyone. I suggested adding a few details from the practice SPILL and connecting the response to what the student actually said.",
    falling_behind: "I'd check in with them privately, see what is getting in the way, and agree on a manageable next step. If an assignment needs to be covered, I'd work with the team to arrange that.",
    confidentiality: "I would keep both submitted SPILLs and supporter drafts confidential. Feedback should only be shared through the appropriate review process.",
    anything_else: "" },
  gray: { area: ["Operations Coordinator"],
    why: "I currently help schedule a student job with about 40 employees, and I think a lot of that experience would transfer to this role. I enjoy keeping schedules and records up to date and making sure responsibilities are clear.",
    supporter_experience: "I've been supporting for two years. Last spring I was the only available supporter for a particular topic for a while. It helped that the coordinators knew my availability and limits. I try to keep my profile current for that reason.",
    feedback: "Two new hires at my campus job kept having issues with their register counts. I watched the process with them and realized the refund steps were confusing. I made a short guide with my supervisor and it helped.",
    falling_behind: "I'd check the queue regularly, follow up on overdue items, and arrange coverage with the appropriate coordinator before deadlines become a bigger issue. I'd update the shared record so the next person knows what happened.",
    confidentiality: "I'd limit access to schedules and membership records as well as case information. I wouldn't discuss someone's availability or suspension outside the appropriate team.",
    anything_else: "My spring schedule is finalized and I can start immediately if appointed." },
};

const APPLICANT_ACTOR = MORGAN;

async function practiceVersionBySlug(db, slug) {
  const r = (await db.query(
    `SELECT v.id FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id
      WHERE s.slug = $1 AND v.published ORDER BY v.version DESC LIMIT 1`, [slug])).rows[0];
  if (!r) throw new Error(`scenario seed: practice scenario not published: ${slug}`);
  return r.id;
}

/* Claim queued mail and fail one attempt's assignment message every time, the queue's own
 * retry path: flushMail's loop, with the failure aimed at a single practice attempt. */
async function flushMailFailingPractice(db, attemptId) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "scenario-seed", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) return;
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind, practice_attempt_id FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      const failed = o.kind === "practice_assignment" && o.practice_attempt_id === attemptId;
      if (!failed) {
        await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
          [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
      }
      await recordResult(db, { id: m.id, attempt: m.attempt, outcome: failed ? "failed" : "sent",
        gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test-mailbox.invalid>`,
        error: failed ? "fictional delivery failure" : "" });
    }
    clock += 2 * 3600000;
  }
  throw new Error("scenario seed: practice mail did not settle");
}

const attemptByCommand = async (db, commandId) =>
  (await db.query(`SELECT * FROM practice_attempts WHERE command_id = $1 ORDER BY created_at DESC LIMIT 1`, [commandId])).rows[0];

/* The deletion discipline clearFictional uses for fixture practice work, scoped to a set of
 * attempts: unlink the mail, then feedback, drafts, responses, then the attempts. */
async function deletePracticeAttempts(db, attempts) {
  if (!attempts.length) return;
  await db.query(`UPDATE outbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
  await db.query(`UPDATE inbound_messages SET practice_attempt_id = NULL WHERE practice_attempt_id = ANY($1)`, [attempts]);
  await db.query(`DELETE FROM recommendation_sets WHERE practice_attempt_id = ANY($1)`, [attempts]);
  await db.query(`DELETE FROM practice_feedback WHERE attempt_id = ANY($1)`, [attempts]);
  await db.query(`DELETE FROM practice_drafts WHERE attempt_id = ANY($1)`, [attempts]);
  await db.query(`DELETE FROM practice_responses WHERE attempt_id = ANY($1)`, [attempts]);
  await db.query(`UPDATE practice_attempts SET previous_attempt_id = NULL WHERE id = ANY($1)`, [attempts]);
  await db.query(`DELETE FROM practice_attempts WHERE id = ANY($1)`, [attempts]);
}

/* ---------- Set 4 content: mail and reminders (SC-33, SC-34) ---------- */

const SC34_MESSAGE = `i actually cannot get anything done anymore 😭

i go to college library to study and somehow spend 2 hours on tiktok. i've made notion templates, downloaded apps, deleted tiktok and redownloaded it, watched study routine videos INSTEAD OF STUDYING.

the weird part is i work 20 hours a week and always show up on time. my grades are still okay and i like my roommates. it's just my own work that i can't start. i need to lock in so badly but idk how.`;

/* SC-33's four messages, found again by the dedupe keys the seed itself used — the rows are
 * the scenario's, whatever a reviewer did to their states in between. */
const SC33_KEYS = ["scenario-sc-33:held", "scenario-sc-33:failed", "scenario-sc-33:uncertain", "scenario-sc-33:suppressed"];
const sc33Rows = async (db) => (await db.query(`SELECT * FROM outbound_messages WHERE dedupe_key = ANY($1)`, [SC33_KEYS])).rows;
const sc33Delete = async (db) => {
  const ids = (await sc33Rows(db)).map((r) => r.id);
  if (!ids.length) return;
  await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [ids]);
  await db.query(`DELETE FROM test_mailbox WHERE message_id = ANY($1)`, [ids]);
  await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [ids]);
};

/* Claim the queue in capture mode the way flushMail does, but settle two named messages
 * their own way: one recorded failed until the queue gives up on it, one recorded
 * uncertain. Everything else is filed in the test mailbox and recorded sent, as usual. */
async function flushMailTrouble(db, { failId, uncertainId }) {
  let clock = Date.now();
  for (let i = 0; i < 40; i++) {
    const claimed = await claim(db, { max: 200, worker: "scenario-seed", capture: true, inline: true, now: new Date(clock) });
    if (!claimed.messages.length) {
      const left = (await db.query(`SELECT status FROM outbound_messages WHERE id = ANY($1)`, [[failId, uncertainId]])).rows;
      if (left.every((r) => r.status === "failed" || r.status === "uncertain")) return;
    }
    for (const m of claimed.messages) {
      const o = (await db.query(`SELECT kind FROM outbound_messages WHERE id = $1`, [m.id])).rows[0] || {};
      if (m.id === uncertainId) {
        await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "uncertain", error: "the transport did not report back" });
      } else if (m.id === failId) {
        await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "failed", error: "fictional delivery failure" });
      } else {
        await db.query(`INSERT INTO test_mailbox (message_id, kind, to_address, subject, html, text_body) VALUES ($1,$2,$3,$4,$5,$6)`,
          [m.id, o.kind || "", m.to, m.subject, m.html, m.text]);
        await recordResult(db, { id: m.id, attempt: m.attempt, outcome: "sent",
          gmailMessageId: `test-${m.id}`, gmailThreadId: `test-thread-${m.id}`, rfcMessageId: `<${m.id}@test-mailbox.invalid>` });
      }
    }
    clock += 2 * 3600000;
  }
  throw new Error("scenario seed: SC-33 mail did not settle");
}

/* A guided scenario (Set 4, N7): no seeded records — the row is its marker and its
 * instruction line. It is always present and counts as covered; it has nothing to reset. */
const guided = (def) => ({ kind: "guided", guided: true, status: "guided",
  async seeded() { return true; },
  async clear() {},
  async build() {},
  async live() { return { liveStatus: "guided", link: null, actAsEmail: null }; },
  ...def });

/* ---------- Gaps build (24 November 2026): membership & training gaps, SC-39…SC-47 ----------
 * The people these scenarios need, created by the builds themselves the way SC-28 and SC-30
 * create theirs — through applyIntranetPerson, then marked fixture — and never added to
 * FIXTURE_PEOPLE: the light load's own people stay exactly the fixtures, and these arrive
 * only with the scenario load. Supporter SSIDs continue the fixture range (#9001–#9010). */

const SOFIA = "sofia.marino@example.org";      // SC-39: one requirement short of activation
const ELIAS = "elias.ford@example.org";        // SC-40: declined a practice SPILL
const RUTH_C = "ruth.callahan@example.org";    // SC-40: an attempt cancelled by a coordinator
const DEVON = "devon.achebe@example.org";      // SC-40: an attempt still queued
const GRETA = "greta.lindholm@example.org";    // SC-41: renewal required
const NADIA = "nadia.rahman@example.org";      // SC-43: waiting for Connect
const FELIX = "felix.wagner@example.org";      // SC-44: corrected by hand
const SANA = "sana.iqbal@example.org";         // SC-45: confirmed SPILL Admin
const THEO = "theo.lindgren@example.org";      // SC-45: a confirmation declined
const JUNE = "june.castellano@example.org";    // SC-45: a confirmation revoked
const MARCO = "marco.ruiz@example.org";        // SC-46: suspended mid-work
const INGRID = "ingrid.voss@example.org";      // SC-46: centrally disabled
const TOMAS = "tomas.herrera@example.org";     // SC-46: switched off on Connect
const CAROL = "carol.whitaker@example.org";    // SC-46: removed on Connect
const KIT = "kit.almeida@example.org";         // SC-47: a leadership draft
const RUTH_O = "ruth.osei@example.org";        // SC-47: a declined application
const BEN = "ben.kowalski@example.org";        // SC-47: a withdrawn application
const ANA = "ana.beltran@example.org";         // SC-47: interest only
const CHRIS = "chris.yamada@example.org";      // SC-47: an appointment carried to active
const PAT = "pat.sullivan@example.org";        // SC-47: onboarding assigned, incomplete

const SOFIA_FIXTURE = { sub: "sub_fx_marino", email: SOFIA, name: "Sofia Marino", preferredName: "Sofia", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };
const ELIAS_FIXTURE = { sub: "sub_fx_ford", email: ELIAS, name: "Elias Ford", preferredName: "Elias", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };
const RUTH_C_FIXTURE = { sub: "sub_fx_callahan", email: RUTH_C, name: "Ruth Callahan", preferredName: "Ruth", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };
const DEVON_FIXTURE = { sub: "sub_fx_achebe", email: DEVON, name: "Devon Achebe", preferredName: "Devon", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], trainee: { complete: true } };
const GRETA_FIXTURE = { sub: "sub_fx_lindholm", email: GRETA, name: "Greta Lindholm", preferredName: "Greta", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"] };
const FELIX_FIXTURE = { sub: "sub_fx_wagner", email: FELIX, name: "Felix Wagner", preferredName: "Felix", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"] };
const SANA_FIXTURE = { sub: "sub_fx_iqbal", email: SANA, name: "Sana Iqbal", preferredName: "Sana", pronouns: "she/her", spillRoles: ["SPILL Technical Coordinator", "SPILL Admin"] };
const THEO_FIXTURE = { sub: "sub_fx_lindgren", email: THEO, name: "Theo Lindgren", preferredName: "Theo", pronouns: "he/him", spillRoles: ["SPILL Response Coordinator"] };
const JUNE_FIXTURE = { sub: "sub_fx_castellano", email: JUNE, name: "June Castellano", preferredName: "June", pronouns: "she/her", spillRoles: ["SPILL Admin"] };
const MARCO_FIXTURE = { sub: "sub_fx_ruiz", email: MARCO, name: "Marco Ruiz", preferredName: "Marco", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9021", comfort: { "adjusting-to-college": 2, "relationships": 1, "loneliness-and-isolation": 1 } } };
const INGRID_FIXTURE = { sub: "sub_fx_voss", email: INGRID, name: "Ingrid Voss", preferredName: "Ingrid", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9022", comfort: { "academic-stress": 2, "adjusting-to-college": 1 } } };
const CAROL_FIXTURE = { sub: "sub_fx_whitaker", email: CAROL, name: "Carol Whitaker", preferredName: "Carol", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9024", comfort: { "loneliness-and-isolation": 2, "family": 1 } } };
const KIT_FIXTURE = { sub: "sub_fx_almeida", email: KIT, name: "Kit Almeida", preferredName: "Kit", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9025", comfort: { "adjusting-to-college": 1, "academic-stress": 2 } } };
const RUTH_O_FIXTURE = { sub: "sub_fx_osei", email: RUTH_O, name: "Ruth Osei", preferredName: "Ruth", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9026", comfort: { "relationships": 2, "family": 1 } } };
const BEN_FIXTURE = { sub: "sub_fx_kowalski", email: BEN, name: "Ben Kowalski", preferredName: "Ben", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9027", comfort: { "adjusting-to-college": 2, "loneliness-and-isolation": 1 } } };
const ANA_FIXTURE = { sub: "sub_fx_beltran", email: ANA, name: "Ana Beltran", preferredName: "Ana", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9028", comfort: { "identity": 2, "adjusting-to-college": 1 } } };
const CHRIS_FIXTURE = { sub: "sub_fx_yamada", email: CHRIS, name: "Chris Yamada", preferredName: "Chris", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9029", comfort: { "adjusting-to-college": 2, "academic-stress": 1, "family": 1 } } };
const PAT_FIXTURE = { sub: "sub_fx_sullivan", email: PAT, name: "Pat Sullivan", preferredName: "Pat", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9030", comfort: { "loneliness-and-isolation": 1, "relationships": 2 } } };
const JAMIE = "jamie.okafor@example.org";      // MT-11: a supporter who turned his own offers off (created by SC-30's build, as Pax is)
const JAMIE_FIXTURE = { sub: "sub_fx_okafor", email: JAMIE, name: "Jamie Okafor", preferredName: "Jamie", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9031", comfort: { "adjusting-to-college": 2, "academic-stress": 1 } } };

const MIRA = "mira.solberg@example.org";       // SC-19: a family-topic supporter the scenario seeds itself
const MIRA_FIXTURE = { sub: "sub_fx_solberg", email: MIRA, name: "Mira Solberg", preferredName: "Mira", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9032", comfort: { "family": 2, "relationships": 1 } } };
const ELLIS = "ellis.hart@example.org";        // SC-19: a family-topic supporter the scenario seeds itself
const ELLIS_FIXTURE = { sub: "sub_fx_hart", email: ELLIS, name: "Ellis Hart", preferredName: "Ellis", pronouns: "they/them", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9033", comfort: { "family": 1, "loneliness-and-isolation": 1 } } };

/* ---------- Gaps build, Set 2 (24 November 2026): inbound, forms, mail — SC-48…SC-54 ---------- */

const OWEN = "owen.delgado@example.org";       // SC-48: accepts his offer by email
const MARTA = "marta.kowalska@example.org";    // SC-48: declines hers by email
const OWEN_FIXTURE = { sub: "sub_fx_delgado", email: OWEN, name: "Owen Delgado", preferredName: "Owen", pronouns: "he/him", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9035", comfort: { "adjusting-to-college": 2, "relationships": 1 } } };
const MARTA_FIXTURE = { sub: "sub_fx_kowalska", email: MARTA, name: "Marta Kowalska", preferredName: "Marta", pronouns: "she/her", spillRoles: ["SPILL Student Supporter"], supporter: { ssid: "#9036", comfort: { "adjusting-to-college": 1, "relationships": 2 } } };
const CLEO = "cleo.marchetti@example.org";      // SC-54: a Membership Coordinator, for the digest copy
const CLEO_FIXTURE = { sub: "sub_fx_marchetti", email: CLEO, name: "Cleo Marchetti", preferredName: "Cleo", pronouns: "she/her", spillRoles: ["SPILL Membership Coordinator"] };

const SC48_MESSAGE = `okay so my roommate and i signed our lease as friends and it was fine until october. her boyfriend is over basically every night now. he showers here, eats food i bought, and apparently has a key?? i never agreed to live with a third person.

when i brought it up she said i was being territorial and now neither of them talks to me when i'm home. i stay at the library until it closes because i don't want to go back. i'm exhausted and my grades are getting worse. i don't want to blow up the friendship or go to the leasing office. how do people actually handle this?`;

const SC49_FLAGGED_REPLY = `hi, sorry, replying to my confirmation email because i haven't heard anything since and i'm kind of freaking out. did something go wrong with my spill? am i in trouble? i just wanted someone to read it. what happens now?`;

const SC51_WHY = `I volunteered at a crisis text line back home last year and learned a lot about listening and staying within my role. I'm new to Madison and would like to get involved here. I like the idea of supporting other students in writing and would like training in peer support specifically.`;
const SC51_RESOURCE = `The campus food pantry and the Office of Student Assistance and Support. I would share their official information with students who are having trouble paying for groceries or other necessities.`;

const PNG_1PX = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
/* The smallest file the upload check reads as a PDF (its first bytes are what it
 * goes by): for a published form question that takes a PDF and nothing else. */
const PDF_MIN = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF", "utf8").toString("base64");

/* SC-60's three bug reports, in their reporters' own words. */
const SC60_OPEN = "When I open an email on page 2 of the mailbox and go back, it takes me to page 1 instead of where I was. Happens every time.";
const SC60_FIXED = "I was saving a response on a slow Wi-Fi connection and the button kept spinning. It ended up saving twice and a paragraph disappeared from my draft.";
const SC60_DISMISSED = "My offer said I had two days left when it was due tomorrow. Update: my laptop date was wrong, sorry!";

const pidOf = async (db, email) => (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0]?.id || null;

/* One of the gaps build's people, created the fixtures' way. A person who already stands
 * is left exactly as they are — the scenario's own build drives their state from there. */
async function ensureScenarioPerson(db, fx) {
  const existing = await pidOf(db, fx.email);
  if (existing) return existing;
  const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
  const { person } = await applyIntranetPerson(db, { ...fx, active: true, profileVersion: "fixture" }, { source: "fixture" });
  await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [person.id]);
  const { AI_POLICY } = await import("../site/shared/ai-policy.mjs");
  await db.query(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT DO NOTHING`,
    [person.id, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256]);
  return person.id;
}

/* An activated supporter, the fixtures' own way: the supporters row, an Active year, and
 * the comfort answers (SC-30's Pax block, shared by every gaps scenario that needs one). */
async function ensureScenarioSupporter(db, fx) {
  const personId = await ensureScenarioPerson(db, fx);
  const yearLabel = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
  await db.query(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,'2025-09-01T15:00:00Z') ON CONFLICT DO NOTHING`, [personId, fx.supporter.ssid]);
  await db.query(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
                  VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [personId, yearLabel]);
  for (const [topic, score] of Object.entries(fx.supporter.comfort || {})) {
    await db.query(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES ($1,$2,$3,$4,NOW(),'fixture') ON CONFLICT DO NOTHING`,
      [personId, topic, score, score === 2 ? "Very Comfortable" : score === 1 ? "Somewhat Comfortable" : "Not Comfortable"]);
  }
  return personId;
}

/* A trainee carrying the fixtures' evidence set for their def. */
async function ensureScenarioTrainee(db, fx) {
  const personId = await ensureScenarioPerson(db, fx);
  const { seedTraineeEvidence } = await import("./fixtures.mjs");
  await seedTraineeEvidence(db, fx);
  return personId;
}

const SC46_MESSAGE = `i don't really know how to start this. my best friend since freshman year just stopped talking to me around october. we lived on the same floor, have the same major, our families have met. there wasn't even a fight. she just stopped replying and now we see each other in lecture and don't talk.

i keep rereading our texts trying to figure out what i did. i've drafted a message asking her what's wrong like nine times but haven't sent it. sometimes i think if she wanted to be my friend she'd make an effort. other times i worry something's going on with her and i'm making it about me.

i don't want someone to tell me she's a terrible person. i just miss her and i don't know if we're even friends anymore.`;

const SC46_DRAFT = `Hey, I'm sorry. Losing a friendship without knowing why can be really confusing. It sounds like you care about her a lot, and I understand why you keep going back to those messages.

A friend stopped responding to me last year and I spent a lot of time trying to figure out what I'd done. Eventually I sent a short message saying I missed her and hoped she was okay. I can't know what's going on with your friend, but I do know how hard it can be to sit with that uncertainty. One thing that helped me was`;

/* SC-47's leadership answers, in the SC-32 shape (the template's own questions). */
const SC47_DRAFT_ANSWERS = {
  area: ["Membership Coordinator"],
  why: "I really enjoyed my supporter training and would like to help run it for new volunteers. I think I'd be good at answering questions and keeping track of onboarding. Still working on the rest of this application.",
};
const SC47_ANSWERS = {
  ruth: {
    area: ["Response Coordinator"],
    why: "I'm interested in reviewing responses because the feedback I've gotten as a supporter has made a big difference. I'd like to learn how to give other supporters specific and encouraging feedback.",
    supporter_experience: "I've been supporting for a year and a half and answered 31 SPILLs. I used to write really long responses, and I've learned that being specific is usually more helpful than adding another paragraph.",
    feedback: "During a practice exercise I gave feedback by rewriting a couple of sentences. The coordinator explained that it would be more useful to describe why they weren't working. I've tried to keep that in mind since.",
    falling_behind: "I'd check in early if a response is overdue, ask about their availability, and help arrange coverage if they're dealing with exams or something else that week.",
    confidentiality: "I wouldn't share a student's submission or confirm who has used SPILL. If I recognized someone in a submission, I'd stop and contact a coordinator through the appropriate process.",
    anything_else: "I work Sunday and Tuesday evenings, so I would need to plan around those shifts.",
  },
  ben: {
    area: ["Membership Coordinator"],
    why: "I had a really good onboarding experience and I want to help make that consistent for new supporters. I'm interested in organizing training and following up with applicants.",
    supporter_experience: "I've supported for two years and answered about 40 SPILLs. I'm a slower writer but I try to be thorough. Most of my recent feedback has been about not overthinking my drafts.",
    feedback: "A trainee in my group was worried her practice response was too short. I pointed out the part I thought was really effective and suggested she focus on what was missing rather than adding more words.",
    falling_behind: "When I fell behind during midterms, my coordinator reached out and helped me make a plan. I'd try to do the same, with a clear follow-up date.",
    confidentiality: "I don't share SPILL information outside authorized systems or conversations. That includes whether a particular person submitted one.",
    anything_else: "I am withdrawing this — no. (Left as written; Ben withdrew the application after sending it.)",
  },
  chris: {
    area: ["Membership Coordinator"],
    why: "I almost stopped volunteering during onboarding because I couldn't find a form and was embarrassed to ask again. A coordinator followed up with me and helped me finish. I'd like to make it easier for other people to get started.",
    supporter_experience: "I've been a supporter for two years and answered a little over 50 SPILLs. I've learned that shorter submissions can be just as difficult to respond to as longer ones. I'm more comfortable asking for guidance now.",
    feedback: "During approved practice reviews I try to point out one thing that worked and one specific thing to improve. I find that more useful than just telling someone their response needs work.",
    falling_behind: "I'd privately ask what's getting in the way and agree on a next step. If they need a break, I'd help them work through the process and arrange any necessary coverage.",
    confidentiality: "I'd keep all submissions and identifying information within the authorized review process and follow the confidentiality procedures if anything is disclosed improperly.",
    anything_else: "I'm available to start on the effective date of the appointment. My winter schedule is set.",
  },
  pat: {
    area: ["Operations Coordinator"],
    why: "I've helped keep track of training deadlines and noticed a few broken links in the portal. I'd like to take on more responsibility for the systems and communication that keep things organized.",
    supporter_experience: "I've been a supporter for a year and answered around 20 SPILLs. I take some time to draft responses, but I've gotten good feedback about making them clear and finding relevant resources.",
    feedback: "In a practice review I focused too much on the structure of a response and missed a really thoughtful sentence. The trainee pointed it out and I realized I hadn't paid enough attention to the actual content.",
    falling_behind: "I'd check what is overdue and contact the person with a specific offer of help. I'd document the plan and follow up when we agreed to.",
    confidentiality: "I would only access or share case information as needed for my authorized duties. I would not discuss cases socially or use private information in other tools.",
    anything_else: "I'm available over winter break and most of the summer.",
  },
};
const SC47_NOTE_1 = "Strong sample response, especially the second paragraph. I'd like to ask how he would review a submission he personally disagrees with before making a recommendation.";
const SC47_NOTE_2 = "Agreed. He listed evenings only; if appointed, confirm that availability with him and record it.";

const SC63_MESSAGE = `i moved off campus this semester into a house with people i found on the housing facebook page and somehow i feel more alone than i did in the dorms. everyone has their own schedule and their own friends and i'm just kind of... there. i eat dinner at like 5 by myself most nights because nobody's home yet. i keep thinking about transferring closer to home but i don't actually want to leave madison. idk. i just want to feel like someone would notice if i wasn't around`;

const SC63_RESPONSE = `thank you for writing this out. i lived in a house like that my sophomore year and i remember the eating dinner alone at 5 thing exactly — it's a weird kind of lonely because people are right there, just not for you. what ended up helping me a little was leaving my door open when i was just hanging out in my room. it sounds small but people started stopping in. no pressure to try that, just what happened for me. for what it's worth, i noticed this. i'm glad you said something`;

const SC64_MESSAGE = `I'm a sophomore and I switched my major this fall from engineering to English and I feel like a completely different person than the one who got here last year. My old friends were all engineering people and we just don't talk anymore. My parents keep saying it's probably a phase. I sit in these English classes where everyone already seems to know each other and I'm just quiet in the back. I don't regret switching. I just didn't expect it to be this lonely.`;

const SC64_STRONG = `Switching and losing the people who came with the old major is its own kind of grief, and it makes sense that it hurts even though you don't regret it. I changed my major junior year and for a while I felt like I had no group — too new in the new classes, too far out of the old ones. The part that surprised me was that the quiet-in-the-back feeling faded once I started going to the same discussion section every week and staying a couple of minutes after. It wasn't fast. Your parents calling it a phase doesn't make it one. You made a real decision and it's okay that it costs something.`;

const SC64_WEAK = `Hey, thanks for sharing. Changing majors is super common, I wouldn't stress about it too much. Your engineering friends will come back around and you'll make new friends in English before you know it. Just give it time!`;

const SC64_MID = `I switched majors too, from biology to history, so some of this sounds familiar. The lonely part was the worst for me — eating lunch alone and not having anyone to text about classes. It helped me to join one club connected to my new major, not for my resume, just so I'd see the same people every week. I'm not saying that fixes it. I just wanted you to know somebody else has sat in the back of those classes feeling like a stranger.`;

const SC65_MESSAGE = `i got offered a spring internship in chicago and i can't decide if i should take it. it's a really good opportunity and everyone keeps telling me it's obvious i should go, but i'd have to sublet my room and leave mid year and my girlfriend is upset about it. it doesn't feel obvious to me at all. i keep going back and forth every single day. has anyone else had to pick between a good opportunity and actually being here for their life`;

const SC66_MESSAGE = `my grandma basically raised me and she just got put on hospice back home in ohio. my family keeps saying stay at school and focus but i feel sick every time i sit down in class. i don't want to fall behind but i also don't want to be sitting in a lecture hall if something happens. i haven't told any of my professors because i don't know what i'd even say. i don't really know what i'm asking. i just needed to say it somewhere`;

const SC67_MESSAGE = `second semester senior here. all my friends are interviewing and getting job offers and i'm genuinely happy for them but i feel like i'm watching my life here end in slow motion. i keep going to the same coffee shop and doing my same routine and it just makes me sad now. i don't know how to do this last semester without spending the whole thing dreading may`;

const SC67_RESP_A = `I'm a senior too and I know that slow-motion feeling — like every normal thing is also a last thing. Something that's helped me is letting a routine be sad and good at the same time instead of trying to fix the sad part. I still go to my coffee shop. Some days it just hurts a bit and that's where I am. You're not doing this semester wrong by dreading May. A lot of us are. I hope you get some ordinary days that don't feel like anything at all — those have been the best ones for me.`;

const SC67_RESP_B = `Thank you for trusting us with this. Watching friends land jobs while you wait is a lonely spot even when you're happy for them — both things can be true and it doesn't make you a bad friend. When my older sister graduated she told me she spent her whole last semester grieving early and then wished she'd let herself enjoy more of it. I'm not there yet, so I can't say she's right. Just passing it on because it stuck with me. Whatever this semester turns into, you don't have to have it figured out by May.`;

const SC68_MESSAGE = `i'm the first person in my family to go to college and i just found out i might not graduate on time because of one class i didn't know i needed. my advisor said i can take it this summer but my family already booked flights for may and told basically everyone back home i'm graduating. i haven't told them yet. every time my mom calls and asks about graduation plans i feel like i'm lying to her`;

const SC68_RESP_A = `That phone call dread is real, and it doesn't make you a liar — it makes you someone who doesn't want to disappoint people who are proud of you. I was the first in my family too, and I had a semester where I was sure I'd messed everything up and couldn't say it out loud for weeks. When I finally told my parents, the thing they cared about most was that I'd been carrying it alone. One summer class is a detour, not a failure. Your family booked those flights because they love you, not because of a date.`;

const SC68_RESP_B = `Thank you for writing this. I keep thinking about how heavy it must be to hold good news in one hand — you got here, first in your family — and this one class in the other. For what it's worth, taking a class in summer and walking in May are both still graduating. A lot of students find out about a missing requirement late; advisors see it every year. I'm not going to tell you when to tell your family, that's yours. But you deserve support while you decide, not just after.`;

/* ---------- the scenarios ---------- */

export const SCENARIOS = [
  {
    id: "SC-01", name: "First snow, empty dorm", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Unset", status: "awaiting_screening",
    verifies: "A fresh SPILL waits unscreened, with three identifiers showing in its message. Open the case: press the scenario name in this row. The case page opens at the Screen step. The student signed the message Maya, named Sellery Hall, and gave a phone number, 608-555-0147. Steps: 1. Read the original message on the Screen step. The identifier warnings name all three: the name, the hall, and the phone number. 2. While the case is open for screening it is claimed in your name. Open Cases in a second window: the case shows your claim, and another coordinator cannot screen it at the same time. 3. Finish in Remove Identifying Details and Clear It for Supporters to prove the warnings clear once the identifiers are out. Reset: press Reset scenario on this row and confirm. The screened work is removed and the fresh unscreened SPILL returns.",
    content: { address: spiller("SC-01"), message: SC01_MESSAGE },
    async build(db, c, i) { await intake(db, this, { ...this.content, now: hoursAgo(49) }, i); },
  },
  {
    id: "SC-02", name: "Two lines", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Unset", status: "awaiting_screening",
    verifies: "A one-line SPILL screens the same way as a long one. Open the case: press the scenario name in this row. The whole message reads: i failed my chem exam:( Steps: 1. On the Screen step, check the identifier warnings. None stand, because the message names nobody and no place. 2. In Choose Urgency and Topic, set an urgency and the topic Academic Stress. 3. In Clear It for Supporters, clear the SPILL. It moves on to the Offer to Supporters step like any other SPILL. Reset: press Reset scenario on this row and confirm. The cleared work is removed and the unscreened one-line SPILL returns.",
    content: { address: spiller("SC-02"), message: SC02_MESSAGE },
    async build(db, c, i) { await intake(db, this, this.content, i); },
  },
  {
    id: "SC-03", name: "The whole semester", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Unset", status: "awaiting_screening",
    verifies: "A very long SPILL, about 5,000 characters over many paragraphs, waits unscreened. Open the case: press the scenario name in this row. Steps: 1. On the Screen step, read the original message from the top to the end. The full text stands on the page, and the page stays usable at this length. 2. Screen it the usual way: urgency and topic in Choose Urgency and Topic, identifiers in Remove Identifying Details, then Clear It for Supporters. Reset: press Reset scenario on this row and confirm. The screened work is removed and the long unscreened SPILL returns.",
    content: { address: spiller("SC-03"), message: SC03_MESSAGE },
    async build(db, c, i) { await intake(db, this, this.content, i); },
  },
  {
    id: "SC-04", name: "Spam offer", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Unset", status: "awaiting_screening",
    verifies: "A spam message sits in the SPILL inbox dressed as a gift-card offer. Open the case: press the scenario name in this row. Steps: 1. On the case Overview, press Mark as Junk and choose the reason Spam. The case leaves the work lists at once. 2. Open Cases and press the Junk tab. The case stands there with its reason. 3. Press Restore on the case. It returns to the unscreened list, ready to screen. Reset: press Reset scenario on this row and confirm. The case returns unjunked, exactly as loaded.",
    content: { address: spiller("SC-04"), message: SC04_MESSAGE },
    async build(db, c, i) { await intake(db, this, this.content, i); },
  },
  {
    id: "SC-05", name: "Sent twice", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Unset", status: "awaiting_screening",
    verifies: "The same SPILL was submitted twice and only one case stands. The SPILLer used the address fictional.spiller.sc05@wisc.edu and sent the same message twice with the same receipt code. Steps: 1. Press the scenario name in this row. One case opens. No second case stands for this SPILL. 2. Open the case History. The second submission is recorded there as a duplicate and refused. 3. Open the Test Mailbox card on this page (Operations › Development) and press Check for New Emails. One receipt email stands for the address. It confirms one SPILL, not two. Note: the scenario is loaded in this finished state, so the two submissions cannot be sent again from here. Reset: press Reset scenario on this row and confirm. The one case, its history, and the one receipt return.",
    content: { address: spiller("SC-01"), message: SC01_MESSAGE },
    async build(db, c, i) {
      const r1 = await recordIntake(db, { address: this.content.address, message: this.content.message, nonce: "scenario-sc-05", isTest: true });
      if (r1.duplicate || !r1.caseId) throw new Error("scenario seed: SC-05 first submission was refused as a duplicate");
      await mark(db, this.id, r1.caseId, i);
      const r2 = await recordIntake(db, { address: this.content.address, message: this.content.message, nonce: "scenario-sc-05", isTest: true });
      if (!r2.duplicate) throw new Error("scenario seed: SC-05 second submission was not deduped by the nonce receipt");
    },
  },
  {
    id: "SC-06", name: "Half screened", workflow: "Intake and screening",
    viewAs: ["Response Coordinator"], urgency: "Uncertain", status: "awaiting_screening",
    verifies: "A SPILL was screened only halfway, and the portal refuses to clear it until the missing parts are done. Open the case: press the scenario name in this row. The Screen step stands part done: the urgency is left as Uncertain, no primary topic is chosen, and the identifiers have not been reviewed. Steps: 1. Press the clear action in Clear It for Supporters. The portal refuses. 2. Read the refusal. It names the three missing items: a settled urgency, a primary topic, and the identifier review. 3. Fill in all three and clear the SPILL, to prove the refusal was the missing items. Reset: press Reset scenario on this row and confirm. The half-screened state returns, with the same three items missing.",
    content: { address: spiller("SC-06"), message: SC06_MESSAGE },
    async build(db, c, i) {
      const caseId = await intake(db, this, this.content, i);
      await screen(db, c, caseId, { urgency: "Uncertain", primary: null, reviewed: false });
    },
  },
  {
    id: "SC-07", name: "Not sleeping", workflow: "Urgency, flagging, leadership",
    viewAs: ["Associate Director", "Response Coordinator"], urgency: "Urgent", status: "flagged",
    verifies: "A flagged SPILL waits for a leadership review that has not started. Jordan Rivera, the Response Coordinator, flagged this case Urgent. Steps: 1. Press the scenario name in this row. The case page opens. 2. Read the Leadership Review section. The review reads not started: no consultation is recorded, and the standard-of-care link has not been opened. 3. Nothing on the case moves the review forward until a leader opens it. Reset: press Reset scenario on this row and confirm. The flagged case returns with the review still not started.",
    content: { address: spiller("SC-07"), message: SC07_MESSAGE },
    async build(db, c, i) {
      const caseId = await intake(db, this, { ...this.content, now: hoursAgo(26) }, i);
      const s = await screen(db, c, caseId, { urgency: "Urgent", primary: "family", secondary: "loneliness-and-isolation" });
      await flagCase(db, c.rc, { caseId, version: s.version, reason: "Reports severe sleep disruption for three weeks and distress about returning home. Hold for leadership review before supporter access.", urgency: "Urgent" });
    },
  },
  {
    id: "SC-08", name: "Review under way", workflow: "Urgency, flagging, leadership",
    viewAs: ["Associate Director"], urgency: "Urgent", status: "flagged",
    verifies: "A leadership review is under way and cannot be closed until a disposition is chosen. Priya Natarajan, the Associate Director, claimed this review. Steps: 1. Press the scenario name in this row. The case page opens. 2. Read the Leadership Review section. Priya's name stands as the reviewer. The consultation reads In progress, with the contact UHS advisor on call. The standard-of-care link reads opened. 3. Try to close the review without choosing a disposition. The portal refuses and asks for a disposition first. Reset: press Reset scenario on this row and confirm. The review returns to in progress, claimed by Priya, with no disposition chosen.",
    content: { address: spiller("SC-08"), message: SC08_MESSAGE },
    async build(db, c, i) {
      const caseId = await intake(db, this, this.content, i);
      const s = await screen(db, c, caseId, { urgency: "Urgent", primary: "family", secondary: "academic-stress" });
      await flagCase(db, c.rc, { caseId, version: s.version, reason: "Escalating family conflict and threatened loss of tuition support; leadership review opened to assess distress and safety concerns.", urgency: "Urgent" });
      const review = async () => (await db.query(`SELECT * FROM leadership_reviews WHERE case_id = $1`, [caseId])).rows[0];
      await assignReviewer(db, c.ad, { caseId, version: (await review()).version, personId: c.ad.personId });
      await recordConsult(db, c.ad, { caseId, version: (await review()).version, status: "in_progress", contact: "UHS advisor on call", outcome: "" });
      await socLinkOpened(db, c.ad, { caseId });
    },
  },
  {
    id: "SC-09", name: "Closed flagged", workflow: "Urgency, flagging, leadership",
    viewAs: ["Associate Director"], urgency: "Urgent", status: "closed_flagged",
    verifies: "A leadership review is closed and its case is read-only. Steps: 1. Press the scenario name in this row. The case page opens. 2. Read the Leadership Review section. The consultation reads completed, and the disposition reads Referred to campus support services. 3. Try to change anything on the case. Every control is read-only, because the case stands closed as flagged. Reset: press Reset scenario on this row and confirm. The closed case and its finished review return.",
    content: { address: spiller("SC-09"), message: SC09_MESSAGE },
    async build(db, c, i) {
      const caseId = await intake(db, this, this.content, i);
      const s = await screen(db, c, caseId, { urgency: "Urgent", primary: "family", secondary: "grief-and-loss" });
      await flagCase(db, c.rc, { caseId, version: s.version, reason: "Reports recent bereavement and distress interfering with class attendance. Held for leadership review.", urgency: "Urgent" });
      const review = async () => (await db.query(`SELECT * FROM leadership_reviews WHERE case_id = $1`, [caseId])).rows[0];
      await recordConsult(db, c.ad, { caseId, version: (await review()).version, status: "completed", contact: "UHS advisor on call", outcome: "Consult completed. Campus support options and a follow-up route were discussed." });
      await closeReview(db, c.ad, { caseId, version: (await review()).version, disposition: "Referred to campus support services", note: "Leadership review closed after consultation." });
    },
  },
  {
    id: "SC-10", name: "Needs matches", workflow: "Matching and offers",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A cleared SPILL has no offers yet, and its matching panel starts empty. The case was screened and cleared with the topics Family and Loneliness and Isolation. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Offer to Supporters step. The matching panel stands empty. No supporter has been proposed yet. 3. Generate the proposals. The ranked list of supporters for these topics appears, ready to send. Reset: press Reset scenario on this row and confirm. The case returns cleared, with the matching panel empty again.",
    content: { address: spiller("SC-10"), message: SC10_MESSAGE },
    async build(db, c, i) { await cleared(db, c, this, this.content, { primary: "family", secondary: "loneliness-and-isolation" }, i); },
  },
  {
    id: "SC-11", name: "Offers out", workflow: "Matching and offers",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Three offers stand out on one SPILL, each with the deadline its own send earns. The offers went to Alex Moreno (supporter ID 9001), Blake O'Neill (supporter ID 9002), and Finley Adeyemi (supporter ID 9006). They were sent at different times. Each deadline follows its own send: the decision hours from the policy the offer was approved under, moved to 8:00 AM when that would land in the small hours — so offers sent a few hours apart can show the same 8:00 AM deadline. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Track Decisions step. Three offers stand at Offered. 3. Compare each deadline with its own send time: the decision hours on, or 8:00 AM when the hours would end in the small hours. Reset: press Reset scenario on this row and confirm. All three offers return, still unanswered.",
    content: { address: spiller("SC-11"), message: SC11_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "academic-stress", secondary: "family" }, i);
      // One dispatch at a time, each claimed at a different hour, so the three decision
      // deadlines land staggered instead of sharing one dispatch time.
      const ids = [];
      for (const e of [ALEX, BLAKE, FINLEY]) ids.push((await c.person(e)).personId);
      let kase = await freshCase(db, caseId);
      const p = await propose(db, c.rc, { caseId, version: kase.version, personIds: ids });
      const offsets = [-1, 2, 5];
      for (let k = 0; k < p.created.length; k++) {
        kase = await freshCase(db, caseId);
        await approveDispatch(db, c.rc, { caseId, version: kase.version, assignmentIds: [p.created[k].id] });
        await flushMail(db, { now: hoursAhead(offsets[k] - 1) });
      }
    },
  },
  {
    id: "SC-12", name: "One said no", workflow: "Matching and offers",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "One offer was declined, one was accepted, and one is still out. The offers went to Alex Moreno (supporter ID 9001), Blake O'Neill (supporter ID 9002), and Charlie Nguyen (supporter ID 9003). Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Track Decisions step. Alex's offer reads Declined. Blake's reads Accepted, from about six hours ago. Charlie's still reads Offered. 3. Open the Offer to Supporters step. An Alternate proposal for Alex's empty slot stands filled in, not yet sent. Reset: press Reset scenario on this row and confirm. The three offers return in the same states.",
    content: { address: spiller("SC-12"), message: SC12_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "relationships" }, i);
      await offer(db, c, caseId, [ALEX, BLAKE, CHARLIE]);
      const alex = await assignmentFor(db, caseId, ALEX);
      await decline(db, await c.person(ALEX), { assignmentId: alex.id });
      const blake = await assignmentFor(db, caseId, BLAKE);
      await acceptAs(db, c, blake, hoursAgo(6));
    },
  },
  {
    id: "SC-13", name: "Two declines deep", workflow: "Matching and offers",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A supporter's third decline in a row pauses their offers and sends the pause email. Finley Adeyemi is a Student Supporter, supporter ID 9006. Finley already declined offers on two earlier test SPILLs, and one fresh offer stands open on this scenario's SPILL. Steps: 1. Press View on this row. The portal reloads signed in as Finley. 2. Open Home. The fresh offer stands under My Assignments. 3. Open the assignment. Under Will You Respond?, press Decline, then confirm. That is the third decline in a row. 4. Sign out, then sign back in as yourself. Open Operations, then Settings, then Declines. Finley's row reads 3 under In a row now and Paused under Offers. 5. Open Operations, then Development. Find the Test Mailbox card and press Check for New Emails. The pause email to Finley stands there. Press Open to read it. The pause and the email come from ruling D9: three declines in a row pause a supporter's offers. Reset: press Reset scenario on this row and confirm. Finley's two earlier declines and the fresh offer return, and the pause is gone.",
    content: { address: spiller("SC-13"), message: SC13_MESSAGE },
    async build(db, c, i) {
      // Two earlier test SPILLs the same supporter was offered and declined.
      for (const [n, message] of [[1, SC13_PRIOR_1], [2, SC13_PRIOR_2]]) {
        const priorId = await cleared(db, c, this, { address: `fictional.spiller.sc13prior${n}@wisc.edu`, message }, { primary: "academic-stress" }, i);
        await offer(db, c, priorId, [FINLEY]);
        const a = await assignmentFor(db, priorId, FINLEY);
        await decline(db, await c.person(FINLEY), { assignmentId: a.id });
      }
      const caseId = await cleared(db, c, this, this.content, { primary: "academic-stress", secondary: "adjusting-to-college" }, i);
      await offer(db, c, caseId, [FINLEY]);
    },
  },
  {
    id: "SC-14", name: "Nobody for this topic", workflow: "Matching and offers",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "No supporter covers this SPILL's topic, so matching comes back empty. The cleared case carries the topic Grief and Loss. Wren Nakamura (supporter ID 9009) is the only supporter who answered that topic at all, and the answer was Not Comfortable. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Offer to Supporters step and generate the proposals. The list comes back empty. 3. Open the Coverage view for the topic. Grief and Loss shows no available supporter, and Wren's Not Comfortable answer stands as the reason. Reset: press Reset scenario on this row and confirm. The cleared case returns, still with nobody to offer it to.",
    content: { address: spiller("SC-14"), message: SC14_MESSAGE },
    async build(db, c, i) { await cleared(db, c, this, this.content, { primary: "grief-and-loss" }, i); },
  },
  {
    id: "SC-15", name: "Offer expired", workflow: "Matching and offers",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "An offer expired unanswered, and a replacement stands proposed. Dana Walsh (supporter ID 9004) was offered this SPILL three days ago and never answered, so the offer deadline passed. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Track Decisions step. Dana's offer reads Expired. 3. Open the Offer to Supporters step. Gray Lindqvist (supporter ID 9007) stands proposed as the Replacement for Dana's slot, not yet sent. Reset: press Reset scenario on this row and confirm. Dana's expired offer and Gray's unsent proposal return.",
    content: { address: spiller("SC-15"), message: SC15_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "family", secondary: "academic-stress" }, i);
      await offer(db, c, caseId, [DANA], { at: hoursAgo(72) });
      const dana = await assignmentFor(db, caseId, DANA);
      await expireAssignment(db, dana.id, new Date());
      const kase = await freshCase(db, caseId);
      await propose(db, c.rc, { caseId, version: kase.version, personIds: [(await c.person(GRAY)).personId] });
    },
  },
  {
    id: "SC-16", name: "Offer never arrived", workflow: "Matching and offers",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "The offer email failed every retry, so the supporter never saw the offer. Blake O'Neill (supporter ID 9002) was offered this SPILL. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Track Decisions step. Blake's assignment reads Dispatch Failed. It is not an unanswered offer: the email never arrived. 3. Open Operations, then Development, and find the Mail Queue card. The offer email stands in the Failed group, and one automatic resend stands scheduled on the assignment. Reset: press Reset scenario on this row and confirm. The failed dispatch and its scheduled resend return.",
    content: { address: spiller("SC-16"), message: SC16_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "academic-stress", secondary: "family" }, i);
      const ids = [(await c.person(BLAKE)).personId];
      let kase = await freshCase(db, caseId);
      const p = await propose(db, c.rc, { caseId, version: kase.version, personIds: ids });
      kase = await freshCase(db, caseId);
      await approveDispatch(db, c.rc, { caseId, version: kase.version, assignmentIds: p.created.map((a) => a.id) });
      await flushMail(db, { fail: (m, o) => o.kind === "assignment_offer" });
      const a = await assignmentFor(db, caseId, BLAKE);
      if (a.status !== "dispatch_failed") throw new Error(`scenario seed: SC-16 assignment is ${a.status}, not dispatch_failed`);
    },
  },
  {
    id: "SC-17", name: "Draft at revision 3", workflow: "Responses and review",
    viewAs: ["Student Supporter"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A supporter's saved draft stands at revision 3, restored in full. Emery Santos (supporter ID 9005) accepted this SPILL and saved the response draft three times. Alex Moreno (9001), Charlie Nguyen (9003), Dana Walsh (9004), and Gray Lindqvist (9007) were also offered the SPILL and have not answered. Steps: 1. Press View on this row. The portal reloads signed in as Emery. 2. Open Home, then My Assignments, and open the assignment. 3. The draft stands restored in the editor, at revision 3. It is the long version, about being the first in the family to apply for financial aid. 4. Open the same assignment in a second window and save a change there first. This window's next save is then refused as out of date, instead of overwriting the newer draft. Reset: press Reset scenario on this row and confirm. The draft returns at revision 3.",
    content: { address: spiller("SC-17"), message: SC17_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "loneliness-and-isolation", secondary: "family" }, i);
      // The full initial batch of five offers, as a real case's first round is: the other
      // four are still deciding, which is what puts the case at the responses stage
      // (awaiting_responses) its draft belongs to, instead of back at needs_matches.
      await offer(db, c, caseId, [EMERY, ALEX, CHARLIE, DANA, GRAY]);
      const a = await assignmentFor(db, caseId, EMERY);
      await acceptAs(db, c, a, hoursAgo(20));
      const emery = await c.person(EMERY);
      await saveDraft(db, emery, { assignmentId: a.id, body: SC17_DRAFT.slice(0, 300) });
      await saveDraft(db, emery, { assignmentId: a.id, body: SC17_DRAFT.slice(0, 520), revision: 1 });
      await saveDraft(db, emery, { assignmentId: a.id, body: SC17_DRAFT, revision: 2 });
    },
  },
  {
    id: "SC-18", name: "Two in, one writing", workflow: "Responses and review",
    viewAs: ["Response Coordinator", "Student Supporter"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Two responses are in and one supporter is still writing. Alex Moreno (supporter ID 9001) submitted a strong response. Blake O'Neill (supporter ID 9002) submitted a short, generic one. Charlie Nguyen (supporter ID 9003) accepted and has not submitted. Steps: 1. Press the scenario name in this row. The case page opens at the Review Responses step. The case stands in the review queue. 2. Read Alex's response, then Blake's. The difference in length and detail is the point of the scenario. 3. Use Blake's response to exercise review: send it back with feedback, or mark it Not Usable. 4. Check Charlie's assignment on the Track Decisions step. It reads Accepted, with no response yet. Reset: press Reset scenario on this row and confirm. Both submitted responses and Charlie's open assignment return.",
    content: { address: spiller("SC-18"), message: SC18_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "identity" }, i);
      await offer(db, c, caseId, [ALEX, BLAKE, CHARLIE]);
      const alex = await assignmentFor(db, caseId, ALEX);
      await acceptAs(db, c, alex); await submitAs(db, c, alex, SC18_STRONG);
      const blake = await assignmentFor(db, caseId, BLAKE);
      await acceptAs(db, c, blake); await submitAs(db, c, blake, SC18_WEAK);
      const charlie = await assignmentFor(db, caseId, CHARLIE);
      await acceptAs(db, c, charlie);
    },
  },
  {
    id: "SC-19", name: "Sent back", workflow: "Responses and review",
    viewAs: ["Student Supporter"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A response was sent back, and the supporter can read the feedback and resubmit. Dana Walsh (supporter ID 9004) wrote the response. Gray Lindqvist (9007), Wren Nakamura (9009), Mira Solberg (9032), and Ellis Hart (9033) were also offered the SPILL and have not answered. Steps: 1. Press View on this row. The portal reloads signed in as Dana. 2. Open Home, then My Assignments. The assignment reads Sent Back. 3. Open the assignment. The coordinator's feedback stands in full: focus on her own experience of criticism, and remove the essay advice. 4. The response can be edited in place and resubmitted from the same screen. Reset: press Reset scenario on this row and confirm. The assignment returns sent back, with the same feedback.",
    content: { address: spiller("SC-19"), message: SC19_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "family", secondary: "adjusting-to-college" }, i);
      // The full initial batch of five offers, as a real case's first round is. The shared
      // fixture pool holds only three supporters eligible for the family topic (Dana, Gray,
      // Wren), so the scenario seeds two more of its own first (Mira, Ellis) - a filed
      // Resource form standing first, the way Marco's does in SC-46, so matching can offer
      // them. (No trainee evidence: its canned topic form would hand them comfort answers
      // their own fixture never gave, and matching would rank them on another topic's case.)
      // Gray, Wren, Mira and Ellis are still deciding, which is what puts the case at the
      // responses stage (awaiting_responses) - the stage its sent-back response belongs to -
      // instead of needs_matches. (Fixture ruling: Nicholas, 28 November 2026.)
      const yearNow = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      for (const [fx, ref, experience, availability] of [
        [MIRA_FIXTURE, "F-FXSOLB01R", "I staffed the welcome desk at my residence hall last year. Mostly I helped new students figure out which office could actually help them.", "Monday and Wednesday evenings"],
        [ELLIS_FIXTURE, "F-FXHART01R", "I was a conversation partner for exchange students for two semesters. It taught me to let people finish before I respond.", "Weekend afternoons"],
      ]) {
        await ensureScenarioPerson(db, fx);
        await ensureScenarioSupporter(db, fx);
        const pid = await pidOf(db, fx.email);
        await db.query(
          `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
           SELECT $1, 'resource_form', 1, $2, NULL, $3, $4, $5::jsonb, TRUE, NOW() - INTERVAL '30 days'
            WHERE NOT EXISTS (SELECT 1 FROM form_responses WHERE person_id = $3 AND form_key = 'resource_form')`,
          [ref, yearNow, pid, fx.email, JSON.stringify({ prior_experience: experience, resource_groups: "UHS Let's Talk; the Dean of Students office; the campus food pantry", availability, notes: "" })]);
      }
      await offer(db, c, caseId, [DANA, GRAY, WREN, MIRA, ELLIS]);
      const a = await assignmentFor(db, caseId, DANA);
      await acceptAs(db, c, a);
      const resp = await submitAs(db, c, a, SC19_RESPONSE);
      await requestRevision(db, c.rc, { responseId: resp.id, feedback: "Thanks for the draft. The student is asking about how criticism affected their confidence, not how to structure an essay. Please focus on your experience receiving feedback and how you felt about it. Remove the prescriptive writing advice before resubmitting." });
    },
  },
  {
    id: "SC-20", name: "Not usable", workflow: "Responses and review",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A response that names the writer's own contact details was marked Not Usable. Alex Moreno (supporter ID 9001) wrote it, and the response includes his own phone number and personal email. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Review Responses step. Alex's response reads Not Usable and his assignment is closed. The response stands apart from the package and cannot be added to it. 3. Open the Offer to Supporters step. Charlie Nguyen (supporter ID 9003) stands proposed as the Replacement for Alex's slot, not yet sent. Reset: press Reset scenario on this row and confirm. The Not Usable decision and the unsent replacement proposal return.",
    content: { address: spiller("SC-20"), message: SC20_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "loneliness-and-isolation", secondary: "relationships" }, i);
      await offer(db, c, caseId, [ALEX]);
      const a = await assignmentFor(db, caseId, ALEX);
      await acceptAs(db, c, a);
      const resp = await submitAs(db, c, a, SC20_RESPONSE);
      await markNotUsable(db, c.rc, { responseId: resp.id });
      const kase = await freshCase(db, caseId);
      await propose(db, c.rc, { caseId, version: kase.version, personIds: [(await c.person(CHARLIE)).personId] });
    },
  },
  {
    id: "SC-21", name: "A question first", workflow: "Responses and review",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "One supporter question stands open and one stands answered. Emery Santos (supporter ID 9005) asked whether a decision deadline can be named. That question has no answer yet. Gray Lindqvist (supporter ID 9007) asked whether an academic advisor can be mentioned, and the coordinator answered yes. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Questions thread on the case. Emery's question stands open. Gray's question stands with the coordinator's answer under it. 3. Press View on this row to act as a supporter and open the same thread. The questions and answers stand on the supporter's own assignment. Reset: press Reset scenario on this row and confirm. The open question and the answered question return.",
    content: { address: spiller("SC-21"), message: SC21_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "loneliness-and-isolation" }, i);
      // The full initial batch of five offers, as a real case's first round is: Alex, Blake
      // and Charlie are still deciding, which is what puts the case at the responses stage
      // (awaiting_responses) - the stage its questions belong to - instead of needs_matches.
      await offer(db, c, caseId, [EMERY, GRAY, ALEX, BLAKE, CHARLIE]);
      const emery = await assignmentFor(db, caseId, EMERY);
      await acceptAs(db, c, emery);
      await ask(db, await c.person(EMERY), { assignmentId: emery.id, question: "Is it okay to mention that the spring farm program might have a decision deadline, or should I leave that out?" });
      const gray = await assignmentFor(db, caseId, GRAY);
      await acceptAs(db, c, gray);
      const q = await ask(db, await c.person(GRAY), { assignmentId: gray.id, question: "Can I mention talking with an academic advisor as an option in my response?" });
      await answer(db, c.rc, { questionId: q.id, answer: "Yes. You can share how an advisor helped you weigh a similar decision. Keep it optional and leave the decision with the student." });
    },
  },
  {
    id: "SC-22", name: "Ready to compile", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A package stands compiled and waiting, with two approved responses and one resource. Alex Moreno (supporter ID 9001) and Emery Santos (supporter ID 9005) wrote the responses. The resource is UHS Let's Talk. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Build Response step. Both responses stand approved and placed in the package, in order. 3. Check the resource selection. UHS Let's Talk stands selected. Nothing has been approved for sending, and nothing has been sent. Reset: press Reset scenario on this row and confirm. The compiled package returns, unsent.",
    content: { address: spiller("SC-22"), message: SC22_MESSAGE },
    async build(db, c, i) {
      await toPackage(db, c, this, this.content, { primary: "loneliness-and-isolation", secondary: "adjusting-to-college",
        writers: [{ email: ALEX, response: SC22_RESP_A }, { email: EMERY, response: SC22_RESP_B }], resources: ["mhs-let-s-talk"] }, i);
    },
  },
  {
    id: "SC-23", name: "Approved and queued", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "package_approved",
    verifies: "A package is approved and its final email stands queued, unsent. Charlie Nguyen (supporter ID 9003) and Dana Walsh (supporter ID 9004) wrote the two responses. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Approve and Send step. The send preview shows the package approved and its send held in the queue. 3. Open Operations, then Development, and find the Mail Queue card. The final email stands in the Queued group. It is held well ahead, so it stays queued while you look. Reset: press Reset scenario on this row and confirm. The approved package and its queued email return.",
    content: { address: spiller("SC-23"), message: SC23_MESSAGE },
    async build(db, c, i) {
      const { caseId, pkg } = await toPackage(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "family",
        writers: [{ email: CHARLIE, response: SC23_RESP_A }, { email: DANA, response: SC23_RESP_B }], resources: ["mhs-let-s-talk"] }, i);
      await approvePkg(db, c, caseId, pkg);
      let kase = await freshCase(db, caseId);
      await sendPackage(db, c.rc, { packageId: pkg.id, caseVersion: kase.version, acknowledgeOutstanding: true });
      // The final mail stays queued — that is this scenario's state — and is held a long way
      // out so the seed's own later mail flushes (and a reviewer's mailbox visit) leave it
      // queued in the Mail Queue instead of capturing it into a send.
      await db.query(`UPDATE outbound_messages SET not_before = NOW() + INTERVAL '30 days' WHERE package_id = $1 AND kind = 'final_response' AND status = 'queued'`, [pkg.id]);
    },
  },
  {
    id: "SC-24", name: "Delivered", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "sent",
    verifies: "The final email was delivered, and the recipient page shows three responses and a withdrawn resource. Dana Walsh (9004), Gray Lindqvist (9007), and Wren Nakamura (9009) wrote the responses. The SPILLer address is fictional.spiller.sc24@wisc.edu. Steps: 1. Open Operations, then Development, and find the Test Mailbox card. Press Check for New Emails and open the final email to the SC-24 address. The SPILL ID stands at the foot of the email. 2. Follow the private link in the email. The recipient page opens with the three responses. 3. Read the resources on the page. UHS Let's Talk stands live. The OSAS resource was withdrawn after the send and shows its withdrawn state. 4. The feedback form at the foot of the page is blank. Try to send it with no rating chosen. The form refuses and names the missing choice. Reset: press Reset scenario on this row and confirm. The delivered case, its email, and the withdrawn resource return.",
    content: { address: spiller("SC-24"), message: SC24_MESSAGE },
    async build(db, c, i) {
      await applyExport(db, fixtureExport());   // a reset must find every resource published again
      const { caseId, pkg } = await toPackage(db, c, this, this.content, { primary: "family", secondary: "loneliness-and-isolation",
        writers: [{ email: DANA, response: SC24_RESP_A }, { email: GRAY, response: SC24_RESP_B }, { email: WREN, response: SC24_RESP_C }],
        resources: ["osas", "mhs-let-s-talk"] }, i);
      await approvePkg(db, c, caseId, pkg);
      // The campus closes a case when the mail service accepts the final email; this scenario
      // needs the case to rest at sent, so the completion rule is set to manual for this one
      // send and put back exactly as it was.
      const prev = (await db.query(`SELECT value FROM settings WHERE key = 'completion.rule'`)).rows[0];
      await db.query(`INSERT INTO settings (key, value) VALUES ('completion.rule', '"manual"') ON CONFLICT (key) DO UPDATE SET value = '"manual"'`);
      try {
        const kase = await freshCase(db, caseId);
        await sendPackage(db, c.rc, { packageId: pkg.id, caseVersion: kase.version, acknowledgeOutstanding: true });
        await flushMail(db, {});
      } finally {
        if (prev) await db.query(`UPDATE settings SET value = $1 WHERE key = 'completion.rule'`, [JSON.stringify(prev.value)]);
        else await db.query(`DELETE FROM settings WHERE key = 'completion.rule'`);
      }
      const kase = await freshCase(db, caseId);
      if (kase.status !== "sent") throw new Error(`scenario seed: SC-24 case is ${kase.status}, not sent`);
      // One of the package's resources is withdrawn after the send, the way a later catalog
      // sync withdraws it: the recipient page then shows both resource variants.
      await applyExport(db, fixtureExport(FIXTURE_RESOURCES.filter((r) => r.id !== "osas")));
    },
  },
  {
    id: "SC-25", name: "Bounced", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "delivery_problem",
    verifies: "The final email bounced, and the case waits for a coordinator to recover it. Alex Moreno (supporter ID 9001) and Finley Adeyemi (supporter ID 9006) wrote the responses. The package was sent, and the mail service reported the SPILLer's mailbox unavailable. Steps: 1. Press the scenario name in this row. The case page opens. 2. The case status reads Delivery Problem, not Sent. 3. The recovery actions for a failed delivery stand on the case page, ready for a coordinator. The case does not move until one is used. Reset: press Reset scenario on this row and confirm. The case returns at Delivery Problem, with the bounce recorded.",
    content: { address: spiller("SC-25"), message: SC25_MESSAGE },
    async build(db, c, i) {
      const { caseId, pkg } = await toPackage(db, c, this, this.content, { primary: "academic-stress", secondary: "adjusting-to-college",
        writers: [{ email: ALEX, response: SC25_RESP_A }, { email: FINLEY, response: SC25_RESP_B }], resources: ["greater-university-tutoring-service"] }, i);
      await approvePkg(db, c, caseId, pkg);
      const kase = await freshCase(db, caseId);
      await sendPackage(db, c.rc, { packageId: pkg.id, caseVersion: kase.version, acknowledgeOutstanding: true });
      await flushMail(db, {});
      const msg = (await db.query(`SELECT id FROM outbound_messages WHERE package_id = $1 AND kind = 'final_response' AND status = 'sent'`, [pkg.id])).rows[0];
      if (!msg) throw new Error("scenario seed: SC-25 final mail was not sent");
      await applyBounce(db, { reference: msg.id, kind: "bounce", detail: "Delivery failed: the recipient mailbox was unavailable." });
    },
  },
  {
    id: "SC-26", name: "Closed", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "closed",
    verifies: "A closed case stands on the Done tab with its feedback recorded. Charlie Nguyen (supporter ID 9003) wrote the response. The SPILLer rated the responses 5 and left a testimonial. Steps: 1. Open Cases and press the Done tab. This case stands there, closed. The scenario name in this row opens it directly. 2. Read the feedback on the case. The rating and the testimonial text stand recorded with it. 3. Open Testimonials and Reviews from the menu. Five test testimonials wait in Testimonials Waiting for a Decision, each with its own text, received over the last four months, and five test ratings stand recorded beside them; the case's own testimonial is the one about transferring. None of it is on the public site until a coordinator approves it. Reset: press Reset scenario on this row and confirm. The closed case and its waiting testimonials return — still five of each, never more.",
    content: { address: spiller("SC-26"), message: SC26_MESSAGE },
    /* The feedback rows are unlinkable, so the case clear cannot reach them: this is the
     * scenario's own clear for them, run by clearScenarioRecords on every build, reset and
     * heal. SC-26 is the only seed of either table's test rows, so every test row in them
     * is this scenario's. */
    async clearExtra(db) {
      await db.query(`DELETE FROM testimonial_submissions WHERE is_test`);
      await db.query(`DELETE FROM experience_ratings WHERE is_test`);
    },
    async build(db, c, i) {
      const { caseId, pkg } = await toPackage(db, c, this, this.content, { primary: "loneliness-and-isolation", secondary: "adjusting-to-college",
        writers: [{ email: CHARLIE, response: SC26_RESP }], resources: ["badger-supports-peer-support-groups"] }, i);
      await approvePkg(db, c, caseId, pkg);
      const kase = await freshCase(db, caseId);
      await sendPackage(db, c.rc, { packageId: pkg.id, caseVersion: kase.version, acknowledgeOutstanding: true });
      await flushMail(db, {});
      // Feedback is stored apart from the case by design (no case, person or address is kept
      // with it), so it is seeded with the same inserts the recipient page makes, with the
      // rows' test marker set (migration 076) — the only thing that tells them from real ones.
      for (const r of SC26_RATINGS) {
        await db.query(`INSERT INTO experience_ratings (rating, month, is_test)
          VALUES ($1, (date_trunc('month', NOW()) - ($2 || ' months')::interval)::date, TRUE)`, [r.rating, String(r.monthsAgo)]);
      }
      for (const t of SC26_TESTIMONIALS) {
        await db.query(`INSERT INTO testimonial_submissions (body, month, is_test)
          VALUES ($1, (date_trunc('month', NOW()) - ($2 || ' months')::interval)::date, TRUE)`, [t.body, String(t.monthsAgo)]);
      }
    },
  },  {
    id: "SC-27", name: "Three more scenarios", workflow: "Practice", kind: "library",
    viewAs: ["Response Coordinator"], urgency: "—", status: "published",
    verifies: "Three published practice SPILLs stand beside the existing one. They are Family Conflict, Academic Failure, and Losing My Grandmother, a long grief submission. Steps: 1. Open Practice from the menu. The scenario library lists all four practice SPILLs. 2. Open each of the three new ones. Each carries its topic label, reads as a full SPILL, and is marked fictional, with a fictional coordinator named as its author. 3. Practice content is real content, not test data. It stays in the library when Development Mode is switched off (ruling D7). Reset: press Reset scenario on this row and confirm. The three scenarios are removed and published again, unchanged.",
    async seeded(db) {
      const n = (await db.query(
        `SELECT COUNT(*)::int AS n FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id
          WHERE s.slug = ANY($1) AND v.published`, [["family-conflict", "academic-failure", "losing-my-grandmother"]])).rows[0].n;
      return n >= 3;
    },
    async clear(db) {
      const rows = (await db.query(`SELECT id FROM practice_scenarios WHERE slug = ANY($1)`,
        [["family-conflict", "academic-failure", "losing-my-grandmother"]])).rows;
      if (!rows.length) return;
      const ids = rows.map((r) => r.id);
      // Attempts sent on these versions (SC-28's) cannot outlive them: they go too, through
      // the same practice deletion discipline, and SC-28's send commands are forgotten so a
      // later SC-28 reset can send them again.
      const versions = (await db.query(`SELECT id FROM practice_scenario_versions WHERE scenario_id = ANY($1)`, [ids])).rows.map((r) => r.id);
      const attempts = (await db.query(`SELECT id FROM practice_attempts WHERE scenario_version_id = ANY($1)`, [versions])).rows.map((r) => r.id);
      await deletePracticeAttempts(db, attempts);
      await db.query(`DELETE FROM command_results WHERE command_id LIKE 'scenario-sc-28-%' AND kind = 'practice.send'`);
      await db.query(`DELETE FROM practice_scenario_versions WHERE scenario_id = ANY($1)`, [ids]);
      await db.query(`DELETE FROM practice_scenarios WHERE id = ANY($1)`, [ids]);
    },
    async live(db, c) {
      return { liveStatus: "published", link: "#/content?tab=practice", actAsEmail: RC_EMAIL };
    },
    async build(db, c, i) {
      // The introduction is the library's own practice introduction, taken from the existing
      // published scenario — the new scenarios carry the library's words, not new wording.
      const intro = (await db.query(
        `SELECT v.intro FROM practice_scenarios s JOIN practice_scenario_versions v ON v.scenario_id = s.id
          WHERE s.slug = 'adjusting-to-college' ORDER BY v.version DESC LIMIT 1`)).rows[0].intro;
      const set = [
        { slug: "family-conflict", title: "Falling out with my parents about home", body: SC27_FAMILY, topics: ["family"] },
        { slug: "academic-failure", title: "Failing a class I need for my major", body: SC27_ACADEMIC, topics: ["academic-stress"] },
        { slug: "losing-my-grandmother", title: "My grandmother died in October", body: SC27_GRIEF, topics: ["grief-and-loss", "family"] },
      ];
      for (const s of set) {
        const sc = (await db.query(`INSERT INTO practice_scenarios (slug, title) VALUES ($1,$2)
          ON CONFLICT (slug) DO NOTHING RETURNING id`, [s.slug, s.title])).rows[0]
          || (await db.query(`SELECT id FROM practice_scenarios WHERE slug = $1`, [s.slug])).rows[0];
        const has = (await db.query(`SELECT 1 FROM practice_scenario_versions WHERE scenario_id = $1`, [sc.id])).rows.length;
        if (!has) {
          await db.query(`INSERT INTO practice_scenario_versions (scenario_id, version, title, body, intro, topics, published, created_by)
            VALUES ($1, 1, $2, $3, $4, $5, TRUE, $6)`, [sc.id, s.title, s.body, intro, s.topics, c.rc.personId]);
        }
      }
    },
  },
  {
    id: "SC-28", name: "Attempts at every stage", workflow: "Practice", kind: "practice",
    viewAs: ["Student Supporter"], urgency: "—", status: "offered",
    verifies: "Seven practice attempts stand at seven different stages, each held by a trainee. Tobi Aldana holds two: one whose email failed to send, and one still offered. Harper Quinn holds an expired attempt and an approved one. Indigo Reyes was sent back. Jules Bennett submitted and waits, with the reviewer's feedback still in draft. Noor Haddad accepted and has a draft saved. Steps: 1. Open Practice Review from the menu. The attempts stand listed with the trainees' names and their stages. 2. Open Harper Quinn's approved attempt. The feedback that was sent stands on it. 3. Press View on this row to act as Tobi Aldana, then open Practice. The offered attempt waits there to be accepted. 4. Trainee email lands in the Test Mailbox on Operations, then Development. The offers and the feedback stand there. Reset: press Reset scenario on this row and confirm. All seven attempts return at their stages.",
    async seeded(db) {
      const n = (await db.query(`SELECT COUNT(*)::int AS n FROM practice_attempts WHERE command_id LIKE 'scenario-sc-28-%'`)).rows[0].n;
      return n >= 7;
    },
    async clear(db) {
      const attempts = (await db.query(`SELECT id FROM practice_attempts WHERE command_id LIKE 'scenario-sc-28-%'`)).rows.map((r) => r.id);
      await deletePracticeAttempts(db, attempts);
      await db.query(`DELETE FROM command_results WHERE command_id LIKE 'scenario-sc-28-%' AND kind = 'practice.send'`);
      // The seven attempts rest on trainees; one activated during a session makes the
      // rebuild's sends refuse, so their activation rows go with the attempts.
      for (const email of [HARPER, INDIGO, JULES, NOOR, TOBI]) await clearActivation(db, email);
    },
    async live(db, c) {
      const a = await attemptByCommand(db, "scenario-sc-28-tobi-2");
      if (!a) return { liveStatus: this.status, link: null, actAsEmail: TOBI };
      return { liveStatus: a.status, link: `#/practice/${a.id}`, actAsEmail: TOBI };
    },
    async build(db, c, i) {
      const { seedTraineeEvidence } = await import("./fixtures.mjs");
      // One more trainee made ready the fixtures' own way: Jules (incomplete in the
      // fixtures) gets the full evidence set, so enough fictional trainees can hold
      // attempts. Robin Newcomer is deliberately NOT topped up: the newcomer-with-nothing
      // state is itself a fixture other checks rely on, and Robin has not agreed to the
      // AI policy, so no attempt state past an offer could ever be his anyway.
      await seedTraineeEvidence(db, { sub: "sub_fx_jules", email: JULES, trainee: { complete: true } });
      // Two more fictional trainees, created the way the fixtures create people, so each
      // resting attempt state has a person of its own (an approved attempt ends a trainee's
      // readiness, and a live attempt blocks the next send, so the seven states cannot share
      // fewer people than this).
      for (const fx of [NOOR_FIXTURE, TOBI_FIXTURE]) {
        const existing = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [fx.email])).rows[0];
        if (existing) continue;
        const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
        const { person } = await applyIntranetPerson(db, { ...fx, active: true, profileVersion: "fixture" }, { source: "fixture" });
        await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [person.id]);
        const { AI_POLICY } = await import("../site/shared/ai-policy.mjs");
        await db.query(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT DO NOTHING`,
          [person.id, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256]);
        await seedTraineeEvidence(db, fx);
      }
      const practice = await import("../netlify/lib/domain/practice.mjs");
      const opts = await practice.options(db);
      const policy = opts.currentPolicyVersionId;
      const reviewer = c.rc.personId;
      const existingVersion = await practiceVersionBySlug(db, "adjusting-to-college");
      const familyVersion = await practiceVersionBySlug(db, "family-conflict");
      const academicVersion = await practiceVersionBySlug(db, "academic-failure");
      const griefVersion = await practiceVersionBySlug(db, "losing-my-grandmother");
      const send = async (email, versionId, commandId) => {
        const p = await c.person(email);
        const r = await practice.sendCommand(db, { commandId, actorId: reviewer, personRefs: [p.personId], scenarioVersionId: versionId, reviewerRef: reviewer, policyVersionId: policy });
        return r.attempts[0].attemptId;
      };
      const trainee = async (email, attemptId) => {
        const p = await c.person(email);
        return { principal: p, attemptId };
      };
      // Tobi: dispatch_failed — the queue's own failure path. A failed dispatch returns the
      // trainee to ready, so the same person then holds the offered attempt at the end.
      const tb1 = await send(TOBI, existingVersion, "scenario-sc-28-tobi-1");
      await flushMailFailingPractice(db, tb1);
      if ((await attemptByCommand(db, "scenario-sc-28-tobi-1")).status !== "dispatch_failed") throw new Error("scenario seed: SC-28 Tobi attempt 1 is not dispatch_failed");
      // Harper: expired, then approved — an expired attempt returns a trainee to ready, so one
      // person can hold both, in that order.
      const h1 = await send(HARPER, existingVersion, "scenario-sc-28-harper-1");
      await flushMail(db, {});
      const h1row = await attemptByCommand(db, "scenario-sc-28-harper-1");
      await practice.expireAttempt(db, h1, new Date(new Date(h1row.decision_due_at).getTime() + 3600000));
      if ((await attemptByCommand(db, "scenario-sc-28-harper-1")).status !== "expired") throw new Error("scenario seed: SC-28 Harper attempt 1 is not expired");
      const h2 = await send(HARPER, existingVersion, "scenario-sc-28-harper-2");
      await flushMail(db, {});
      {
        const t = await trainee(HARPER, h2);
        await practice.accept(db, t.principal, { attemptId: h2 });
        await practice.submit(db, { attemptId: h2, actorId: t.principal.personId, body: PRAC_RESP_HARPER, source: "portal" });
        const f = await practice.draftFeedback(db, c.rc, { attemptId: h2, decision: "approve", feedback: PRAC_FEEDBACK_HARPER });
        await practice.approveFeedback(db, c.rc, { feedbackId: f.id });
        await flushMail(db, {});
      }
      if ((await attemptByCommand(db, "scenario-sc-28-harper-2")).status !== "approved") throw new Error("scenario seed: SC-28 Harper attempt 2 is not approved");
      // Indigo: revision requested — feedback approved and sent back.
      const i1 = await send(INDIGO, familyVersion, "scenario-sc-28-indigo-1");
      await flushMail(db, {});
      {
        const t = await trainee(INDIGO, i1);
        await practice.accept(db, t.principal, { attemptId: i1 });
        await practice.submit(db, { attemptId: i1, actorId: t.principal.personId, body: PRAC_RESP_INDIGO, source: "portal" });
        // MT-3 (the gaps build, SC-40): a first draft the reviewer started over — drafting
        // the live one below discards it, so Indigo's record carries a discarded feedback
        // draft under the live feedback. A discarded draft can only be made here, before
        // the live feedback is approved; SC-40's seed verifies the row stands, and
        // writes it where a seed from before SC-40 existed left it out.
        await practice.draftFeedback(db, c.rc, { attemptId: i1, decision: "revise", feedback: PRAC_FEEDBACK_INDIGO_FIRST_DRAFT });
        const f = await practice.draftFeedback(db, c.rc, { attemptId: i1, decision: "revise", feedback: PRAC_FEEDBACK_INDIGO });
        await practice.approveFeedback(db, c.rc, { feedbackId: f.id });
        await flushMail(db, {});
      }
      if ((await attemptByCommand(db, "scenario-sc-28-indigo-1")).status !== "revision_requested") throw new Error("scenario seed: SC-28 Indigo attempt is not revision_requested");
      // Jules: submitted, awaiting review, with the reviewer's revision feedback still in draft.
      const j1 = await send(JULES, griefVersion, "scenario-sc-28-jules-1");
      await flushMail(db, {});
      {
        const t = await trainee(JULES, j1);
        await practice.accept(db, t.principal, { attemptId: j1 });
        await practice.submit(db, { attemptId: j1, actorId: t.principal.personId, body: PRAC_RESP_JULES, source: "portal" });
        await practice.draftFeedback(db, c.rc, { attemptId: j1, decision: "revise", feedback: PRAC_FEEDBACK_DRAFT_JULES });
      }
      if ((await attemptByCommand(db, "scenario-sc-28-jules-1")).status !== "submitted") throw new Error("scenario seed: SC-28 Jules attempt is not submitted");
      // Noor: accepted, with a draft saved.
      const n1 = await send(NOOR, academicVersion, "scenario-sc-28-noor-1");
      await flushMail(db, {});
      {
        const t = await trainee(NOOR, n1);
        await practice.accept(db, t.principal, { attemptId: n1 });
        await practice.saveDraft(db, t.principal, { attemptId: n1, body: "I failed a prerequisite in my second year too and I remember not knowing how to tell anybody. I kept putting it off because saying it out loud made it feel more real. Eventually I told my roommate while we were getting ready for class. I was surprised how much lighter I felt afterward. I know that doesn't change the grade, but you shouldn't have to carry it alone. About the retake page, I" });
      }
      if ((await attemptByCommand(db, "scenario-sc-28-noor-1")).status !== "accepted") throw new Error("scenario seed: SC-28 Noor attempt is not accepted");
      // Tobi: offered, unanswered.
      const t2 = await send(TOBI, existingVersion, "scenario-sc-28-tobi-2");
      await flushMail(db, {});
      if ((await attemptByCommand(db, "scenario-sc-28-tobi-2")).status !== "offered") throw new Error("scenario seed: SC-28 Tobi attempt 2 is not offered");
    },
  },
  {
    id: "SC-29", name: "Applicants, all exits", workflow: "People and pipeline", kind: "applicants",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "declined",
    verifies: "Six applicants stand at the six pipeline stages, one at each. Quinn Avalos is Applied (reference AP-FXQUINN1). Remy Castillo is Invited (AP-FXREMY01). Sage Whitford is Invited and Attended (AP-FXSAGE01). Milo Ferreira is Declined (AP-FXMILO01). Nina Petrova is Withdrawn (AP-FXNINA01). Omar Haddad is No-show (AP-FXOMAR01). Steps: 1. Open Applicants from the menu. Find each applicant by name or reference. 2. Open one record at each stage. Compare the application answers and the stage markers on each. 3. On Sage Whitford's record, the attendance stands locked to the session attended. It cannot be moved to another session from here. Reset: press Reset scenario on this row and confirm. The six applicant records return at their stages.",
    async seeded(db) {
      const rows = (await db.query(`SELECT ref, status, attendance FROM applicants WHERE ref = ANY($1)`,
        [SC29_NEW.map((a) => a.ref)])).rows;
      if (rows.length < 3) return false;
      const byRef = Object.fromEntries(rows.map((r) => [r.ref, r]));
      return byRef["AP-FXMILO01"].status === "declined" && byRef["AP-FXNINA01"].status === "withdrawn"
        && byRef["AP-FXOMAR01"].status === "invited" && byRef["AP-FXOMAR01"].attendance === "no_show";
    },
    async clear(db) {
      const rows = (await db.query(`SELECT id, ref FROM applicants WHERE ref = ANY($1) AND is_test`, [SC29_NEW.map((a) => a.ref)])).rows;
      if (!rows.length) return;
      const ids = rows.map((r) => String(r.id));
      const msgs = (await db.query(`SELECT id FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = ANY($1)`, [ids])).rows.map((r) => r.id);
      if (msgs.length) {
        await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [msgs]);
        await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [msgs]);
        await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [msgs]);
      }
      await db.query(`DELETE FROM sync_outbox WHERE record_key = ANY($1)`, [ids]);
      await db.query(`DELETE FROM portal_notifications WHERE ref = ANY($1) OR task_key = ANY($2)`, [rows.map((r) => r.ref), ids.map((id) => `applicant:${id}`)]);
      await db.query(`DELETE FROM work_claims WHERE task_key = ANY($1)`, [ids.map((id) => `applicant:${id}`)]);
      await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE ANY($1)`, [ids.map((id) => `attendance:${id}:%`)]);
      await db.query(`DELETE FROM applicants WHERE id = ANY($1::uuid[])`, [rows.map((r) => r.id)]);
    },
    async live(db, c) {
      const a = (await db.query(`SELECT id, status FROM applicants WHERE ref = 'AP-FXMILO01'`)).rows[0];
      if (!a) return { liveStatus: this.status, link: null, actAsEmail: APPLICANT_ACTOR };
      return { liveStatus: a.status, link: `#/applicants/${a.id}`, actAsEmail: APPLICANT_ACTOR };
    },
    async build(db, c, i) {
      const fixtures = await import("./fixtures.mjs");
      const training = await import("../netlify/lib/domain/training.mjs");
      const events = fixtures.fixtureTrainingEvents(new Date()).map(training.cleanEvent);
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const applicants = await import("../netlify/lib/domain/applicants.mjs");
      const morgan = await c.person(APPLICANT_ACTOR);
      for (const f of SC29_NEW) {
        const exists = (await db.query(`SELECT id FROM applicants WHERE ref = $1`, [f.ref])).rows[0];
        if (exists) continue;
        const e = events[f.session - 1];
        const at = new Date(Date.now() - f.daysAgo * 86400000);
        const invited = f.outcome === "no_show";
        const r = await db.query(
          `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, is_test, created_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'rsvp',NULL,$9,TRUE,$10,$10) RETURNING id`,
          [f.ref, year, f.email, f.name, f.pronouns, invited ? "invited" : "applied", e.id, JSON.stringify(e), invited ? at : null, at]);
        const id = r.rows[0].id;
        const answers = { eligibility: true, name: f.name, pronouns: f.pronouns, email: f.email, graduation: "Spring 2028",
          why: f.why, resource: f.resource, commitment: true, session: e.id, ai: true };
        await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, email, answers, is_test, submitted_at)
                        VALUES ($1,'application',1,$2,$3,$4,$5,TRUE,$6)`, [`F-FX${f.ref.slice(5)}A`, year, id, f.email, JSON.stringify(answers), at]);
        await db.query(`INSERT INTO applicant_events (applicant_id, at, kind, details) VALUES ($1,$2,'applied',$3)`, [id, at, JSON.stringify({ session: e.id, fictional: true })]);
        if (f.outcome === "declined") {
          await applicants.decide(db, morgan, id, { decision: "decline", notify: true });
        } else if (f.outcome === "withdrawn") {
          const row = (await db.query(`SELECT * FROM applicants WHERE id = $1`, [id])).rows[0];
          await applicants.withdraw(db, row, { actorId: morgan.personId });
        } else if (f.outcome === "no_show") {
          await applicants.setAttendance(db, morgan, [id], "no_show", {});
        }
      }
      await flushMail(db, {});
    },
  },
  {
    id: "SC-30", name: "Paused, away, suspended", workflow: "People and pipeline", kind: "people",
    viewAs: ["Student Supporter"], urgency: "—", status: "paused",
    verifies: "Five supporters stand in five states that all keep them out of matching. Dana Walsh (supporter ID 9004) is paused by the system at the first tier, and she can clear that pause herself. Emery Santos (9005) is paused, and only a coordinator can clear it. Wren Nakamura (9009) is away this week. Pax Meredith (9010) is suspended. Jamie Okafor (9031) set a pause of his own, and can clear it himself. Steps: 1. Open Membership from the menu. The scenario name in this row opens Dana's record. Find the other four by name. 2. On each record, read the state and who can clear it. The five states read differently because different people clear them. 3. Open any cleared case and its Offer to Supporters step. Generate the proposals. None of the five is proposed. Reset: press Reset scenario on this row and confirm. All five states return.",
    async seeded(db) {
      const dana = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [DANA])).rows[0];
      const gray = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [EMERY])).rows[0];
      const charlie = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [WREN])).rows[0];
      const hollis = (await db.query(`SELECT id, suspended_at FROM people WHERE lower(email) = $1`, [PAX])).rows[0];
      const own = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [JAMIE])).rows[0];
      if (!dana || !gray || !charlie || !hollis || !own) return false;
      const { openPause } = await import("../netlify/lib/domain/pauses.mjs");
      const { awayOf } = await import("../netlify/lib/domain/away.mjs");
      const p1 = await openPause(db, dana.id);
      const p2 = await openPause(db, gray.id);
      const p3 = await openPause(db, own.id);
      return !!(p1 && p1.set_by === "system" && !p1.coordinator_clear && p2 && p2.coordinator_clear
        && (await awayOf(db, charlie.id)).length && hollis.suspended_at
        && p3 && p3.set_by === "supporter" && !p3.coordinator_clear);
    },
    async clear(db, c) {
      const morgan = await c.person(APPLICANT_ACTOR);
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      for (const email of [DANA, EMERY]) {
        const p = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0];
        if (!p) continue;
        await db.query(`DELETE FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL`, [p.id]);
        await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = NOW() WHERE person_id = $1 AND program_year = $2 AND annual_status = 'Active'`, [p.id, year]);
      }
      const charlie = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [WREN])).rows[0];
      if (charlie) await db.query(`DELETE FROM away_dates WHERE person_id = $1`, [charlie.id]);
      const own = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [JAMIE])).rows[0];
      if (own) {
        await db.query(`DELETE FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL`, [own.id]);
        await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = NOW() WHERE person_id = $1 AND program_year = $2 AND annual_status = 'Active'`, [own.id, year]);
      }
      const hollis = (await db.query(`SELECT id, suspended_at FROM people WHERE lower(email) = $1`, [PAX])).rows[0];
      if (hollis && hollis.suspended_at) {
        const { restore } = await import("../netlify/lib/domain/suspension.mjs");
        await restore(db, morgan, hollis.id);
      }
    },
    /* Switch-off only (Set 3B): narrower than clear above, which per-scenario reset keeps
     * using unchanged. Only the library's own rows go:
     *   pauses — the open pause rows the seed wrote, identified by set_by 'system' and the
     *     seeded tier for each person. A pause set by hand (set_by 'supporter' or
     *     'coordinator') stands, and availability is restored only where a seeded pause
     *     was actually removed.
     *   away — the range the seed added for Wren. It is the earliest range she holds: the
     *     seed runs at load, before any range added by hand during a session can exist,
     *     and hand-added ranges are later and stand. The deletion runs only when Pax
     *     exists — Pax is created by this scenario's build, so his presence is the marker
     *     that the build (and with it the away seeding) ran at all.
     *   suspension — Pax's, lifted through the suspension domain's own restore, the same
     *     path clear above uses. Pax is a person this scenario's builder creates, so the
     *     suspension standing on his record is the seeded one. */
    async clearOnSwitchOff(db, c) {
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      for (const [email, coordinatorClear] of [[DANA, false], [EMERY, true]]) {
        const p = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [email])).rows[0];
        if (!p) continue;
        const gone = (await db.query(
          `DELETE FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL AND set_by = 'system' AND coordinator_clear = $2 RETURNING id`,
          [p.id, coordinatorClear])).rows;
        if (gone.length) {
          await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = NOW() WHERE person_id = $1 AND program_year = $2 AND annual_status = 'Active'`, [p.id, year]);
        }
      }
      // MT-11's supporter-set pause (the gaps build): only the seeded row goes — identified
      // by set_by 'supporter' on Jamie Okafor, the one person the seed pauses that way.
      // A supporter-set pause on anyone else is a reviewer's own state and stands, exactly
      // as the hand-set pause the switch-off checks have always preserved.
      const own = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [JAMIE])).rows[0];
      if (own) {
        const gone = (await db.query(
          `DELETE FROM supporter_pauses WHERE person_id = $1 AND cleared_at IS NULL AND set_by = 'supporter' RETURNING id`,
          [own.id])).rows;
        if (gone.length) {
          await db.query(`UPDATE supporter_years SET availability = 'Available', updated_at = NOW() WHERE person_id = $1 AND program_year = $2 AND annual_status = 'Active'`, [own.id, year]);
        }
      }
      const pax = (await db.query(`SELECT id, suspended_at FROM people WHERE lower(email) = $1`, [PAX])).rows[0];
      if (pax) {
        const wren = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [WREN])).rows[0];
        if (wren) {
          await db.query(`DELETE FROM away_dates WHERE id = (SELECT id FROM away_dates WHERE person_id = $1 ORDER BY created_at, id LIMIT 1)`, [wren.id]);
        }
        if (pax.suspended_at) {
          const { restore } = await import("../netlify/lib/domain/suspension.mjs");
          await restore(db, await c.person(APPLICANT_ACTOR), pax.id);
        }
      }
    },
    async live(db, c) {
      const dana = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [DANA])).rows[0];
      if (!dana) return { liveStatus: this.status, link: null, actAsEmail: DANA };
      const { pauseState } = await import("../netlify/lib/domain/pauses.mjs");
      const st = await pauseState(db, dana.id);
      return { liveStatus: st.paused ? "paused" : "available", link: `#/membership/${dana.id}`, actAsEmail: DANA };
    },
    async build(db, c, i) {
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const { recordPause } = await import("../netlify/lib/domain/pauses.mjs");
      const { addAway } = await import("../netlify/lib/domain/away.mjs");
      const { suspend } = await import("../netlify/lib/domain/suspension.mjs");
      const { localDay } = await import("../site/shared/time.mjs");
      const morgan = await c.person(APPLICANT_ACTOR);
      // The two writes maybeAutoPause makes when the decline streak pauses a supporter —
      // availability off, and the pause record — for a first-tier system pause, and for the
      // second tier only a coordinator can clear. (maybeAutoPause itself refuses test work
      // by design, so the pause is recorded through its own writer, recordPause.)
      for (const [email, coordinatorClear] of [[DANA, false], [EMERY, true]]) {
        const p = await c.person(email);
        await db.query(`UPDATE supporter_years SET availability = 'Unavailable', updated_at = NOW() WHERE person_id = $1 AND program_year = $2`, [p.personId, year]);
        await recordPause(db, { personId: p.personId, yearLabel: year, setBy: "system", coordinatorClear });
      }
      // MT-11 (the gaps build): the third set_by reading — a pause a supporter set
      // himself, the way setOwnAvailability records it from Your Account. It stands on
      // Jamie Okafor, a supporter this scenario's build creates for it the way it
      // creates Pax: no fixture supporter's record can carry it, because the suites
      // that walk matching expect every fixture supporter exactly as the fixtures
      // leave them (master-testing names Charlie Nguyen a candidate, for one).
      const jamieId = await ensureScenarioSupporter(db, JAMIE_FIXTURE);
      await db.query(`UPDATE supporter_years SET availability = 'Unavailable', updated_at = NOW() WHERE person_id = $1 AND program_year = $2`, [jamieId, year]);
      await recordPause(db, { personId: jamieId, yearLabel: year, setBy: "supporter", coordinatorClear: false });
      const charlie = await c.person(WREN);
      const now = new Date();
      await addAway(db, charlie, { startsOn: localDay(new Date(now.getTime() - 2 * 86400000)), endsOn: localDay(new Date(now.getTime() + 3 * 86400000)), now });
      // The suspended record stands on a supporter created for this scenario, the way the
      // fixtures create supporters — Hollis Park cannot carry it: their record must keep
      // reading as the plain Unavailable refusal the rest of the site describes.
      let pax = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [PAX])).rows[0];
      if (!pax) {
        const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
        const { person } = await applyIntranetPerson(db, { ...PAX_FIXTURE, active: true, profileVersion: "fixture" }, { source: "fixture" });
        await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [person.id]);
        const yearLabel = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
        await db.query(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1,$2,'2025-09-01T15:00:00Z') ON CONFLICT DO NOTHING`, [person.id, PAX_FIXTURE.supporter.ssid]);
        await db.query(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at)
                        VALUES ($1,$2,'Returning','Active','Available',NOW()) ON CONFLICT DO NOTHING`, [person.id, yearLabel]);
        for (const [topic, score] of Object.entries(PAX_FIXTURE.supporter.comfort)) {
          await db.query(`INSERT INTO topic_comfort (person_id, topic_key, score, response, effective_at, source_event_id) VALUES ($1,$2,$3,$4,NOW(),'fixture') ON CONFLICT DO NOTHING`,
            [person.id, topic, score, score === 2 ? "Very Comfortable" : "Somewhat Comfortable"]);
        }
        const { AI_POLICY } = await import("../site/shared/ai-policy.mjs");
        await db.query(`INSERT INTO policy_acceptances (person_id, doc_id, version, sha256, accepted_at) VALUES ($1,$2,$3,$4,NOW()) ON CONFLICT DO NOTHING`,
          [person.id, AI_POLICY.docId, AI_POLICY.version, AI_POLICY.intranetSha256]);
        pax = { id: person.id };
      }
      await suspend(db, morgan, pax.id);
    },
  },
  {
    id: "SC-31", name: "Confirmations waiting", workflow: "People and pipeline", kind: "confirmation",
    viewAs: ["Technical Coordinator"], urgency: "—", status: "pending",
    verifies: "Two role confirmations wait, and neither gives access while it waits. Rowan Ellis holds a Response Coordinator role that is not confirmed. Casey Kim, the Technical Coordinator, holds a SPILL Admin confirmation sent by the Connect feed. Steps: 1. Open Operations, then Roles & Access. Rowan's coordinator role reads unconfirmed. 2. Casey Kim's pending SPILL Admin confirmation stands in the same list. No decision has been made on either. 3. While they wait, Rowan cannot do coordinator work, and Casey holds no Admin access from the pending record. Reset: press Reset scenario on this row and confirm. Both records return, still waiting.",
    async seeded(db) {
      const casey = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [CASEY])).rows[0];
      if (!casey) return false;
      const row = (await db.query(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id])).rows[0];
      return !!row && row.status === "pending";
    },
    async clear(db) {
      const casey = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [CASEY])).rows[0];
      if (casey) await db.query(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.id]);
    },
    /* Switch-off only (Set 3B): narrower than clear above. Only the load-seeded row goes —
     * Casey Kim's spill_admin confirmation still pending and undecided, exactly as the
     * seed left it. A row a reviewer decided by hand during a session stands, and every
     * other person's confirmations (Rowan Ellis's pre-existing pending row among them)
     * are untouched, as they are by clear. */
    async clearOnSwitchOff(db) {
      const casey = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [CASEY])).rows[0];
      if (casey) await db.query(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin' AND status = 'pending' AND decided_at IS NULL`, [casey.id]);
    },
    async live(db, c) {
      const casey = (await db.query(`SELECT status FROM role_confirmations rc JOIN people p ON p.id = rc.person_id WHERE lower(p.email) = $1 AND rc.role = 'spill_admin'`, [CASEY])).rows[0];
      return { liveStatus: casey ? casey.status : this.status, link: "#/ops/roles", actAsEmail: CASEY };
    },
    async build(db, c, i) {
      // The row people.mjs writes when the intranet asserts a person in a confirmable role:
      // pending, undecided. (The feed re-asserts it revoked on every fixture load because
      // Casey holds no Admin label, so the builder re-asserts pending after it, each load.)
      const casey = await c.person(CASEY);
      const row = (await db.query(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'spill_admin'`, [casey.personId])).rows[0];
      if (!row) {
        await db.query(`INSERT INTO role_confirmations (person_id, role, status) VALUES ($1, 'spill_admin', 'pending')`, [casey.personId]);
      } else if (row.status !== "pending") {
        await db.query(`UPDATE role_confirmations SET status = 'pending', decided_by = NULL, decided_at = NULL, note = '' WHERE person_id = $1 AND role = 'spill_admin'`, [casey.personId]);
      }
    },
  },
  {
    id: "SC-32", name: "Applications at every stage", workflow: "People and pipeline", kind: "applications",
    viewAs: ["Operations Coordinator"], urgency: "—", status: "pending_activation",
    verifies: "Six Leadership Applications for the Coordinator role stand at six stages. Alex Moreno (supporter ID 9001) is Submitted. Blake O'Neill (9002) is Under Review. Charlie Nguyen (9003) is Recommended. Dana Walsh (9004) is Returned for Edits. Emery Santos (9005) is Approved. Gray Lindqvist (9007) is Appointed and waiting for activation. Steps: 1. Open Leadership Applications from the menu. Find each applicant by name. 2. Open any application. Each carries full answers and the uploaded résumé and cover letter. 3. Open Gray Lindqvist's application. The appointment stands on it: the SPILL Operations Coordinator role, an effective date of 5 January 2027, and the appointing authority, the Board of Directors, dated 20 November 2026. All of it is fictional. Reset: press Reset scenario on this row and confirm. The six applications return at their stages.",
    async seeded(db) {
      const want = { [ALEX]: "submitted", [BLAKE]: "under_review", [CHARLIE]: "recommended", [DANA]: "returned", [EMERY]: "approved", [GRAY]: "appointed" };
      for (const [email, status] of Object.entries(want)) {
        const row = (await db.query(
          `SELECT a.status FROM leadership_applications a JOIN people p ON p.id = a.person_id
            WHERE lower(p.email) = $1 AND a.position = 'coordinator' ORDER BY a.created_at DESC LIMIT 1`, [email])).rows[0];
        if (!row || row.status !== status) return false;
      }
      return true;
    },
    async clear(db) {
      const people = [ALEX, BLAKE, CHARLIE, DANA, EMERY, GRAY];
      const apps = (await db.query(
        `SELECT a.id, a.appointment_id FROM leadership_applications a JOIN people p ON p.id = a.person_id WHERE lower(p.email) = ANY($1)`,
        [people])).rows;
      if (!apps.length) return;
      const appts = apps.map((a) => a.appointment_id).filter(Boolean);
      await db.query(`UPDATE leadership_applications SET appointment_id = NULL WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      if (appts.length) {
        await db.query(`DELETE FROM leadership_sync_queue WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_appointments WHERE id = ANY($1::uuid[])`, [appts]);
      }
      await db.query(`DELETE FROM leadership_applications WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
    },
    /* Switch-off only (Set 3B): narrower than clear above. Only the library's own
     * applications go: each named person's coordinator application at its seeded resting
     * status, carrying its seeded 'why' answer. An application a fixture person filed
     * by hand during a session — another position, another status, or their own words —
     * stands. The appointment goes the way clear removes it: unlink the applications,
     * delete the appointments' sync queue rows, the appointments, then the applications
     * (events and files cascade). */
    async clearOnSwitchOff(db) {
      const want = [
        [ALEX, "submitted", SC32_ANSWERS.alex], [BLAKE, "under_review", SC32_ANSWERS.blake],
        [CHARLIE, "recommended", SC32_ANSWERS.charlie], [DANA, "returned", SC32_ANSWERS.dana],
        [EMERY, "approved", SC32_ANSWERS.emery], [GRAY, "appointed", SC32_ANSWERS.gray],
      ];
      const apps = [];
      for (const [email, status, answers] of want) {
        const rows = (await db.query(
          `SELECT a.id, a.appointment_id FROM leadership_applications a JOIN people p ON p.id = a.person_id
            WHERE lower(p.email) = $1 AND a.position = 'coordinator' AND a.status = $2 AND a.answers->>'why' = $3`,
          [email, status, answers.why])).rows;
        apps.push(...rows);
      }
      if (!apps.length) return;
      const appts = apps.map((a) => a.appointment_id).filter(Boolean);
      await db.query(`UPDATE leadership_applications SET appointment_id = NULL WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      if (appts.length) {
        await db.query(`DELETE FROM leadership_sync_queue WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_appointments WHERE id = ANY($1::uuid[])`, [appts]);
      }
      await db.query(`DELETE FROM leadership_applications WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
    },
    async live(db, c) {
      const adv = await import("../netlify/lib/domain/advancement.mjs");
      const row = (await db.query(
        `SELECT a.* FROM leadership_applications a JOIN people p ON p.id = a.person_id
          WHERE lower(p.email) = $1 AND a.position = 'coordinator' ORDER BY a.created_at DESC LIMIT 1`, [GRAY])).rows[0];
      if (!row) return { liveStatus: this.status, link: null, actAsEmail: TAYLOR };
      const appt = row.appointment_id
        ? (await db.query(`SELECT * FROM leadership_appointments WHERE id = $1`, [row.appointment_id])).rows[0] || null : null;
      return { liveStatus: adv.stageOf(row, appt), link: `#/advancement/review/coordinator/${row.id}`, actAsEmail: TAYLOR };
    },
    async build(db, c, i) {
      const adv = await import("../netlify/lib/domain/advancement.mjs");
      const taylor = await c.person(TAYLOR);
      const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");
      const apply = async (email, answers) => {
        const p = await c.person(email);
        const app = await adv.startApplication(db, p.personId, p.personId, "coordinator");
        const files = {};
        for (const q of ["resume", "cover_letter"]) {
          const up = await adv.saveApplicationUpload(db, app, { questionId: q, name: `${q}.pdf`, dataBase64: PDF });
          files[q] = up.id;
        }
        return adv.submitApplication(db, p.personId, app, { ...answers, ...files });
      };
      const move = async (app, to) => {
        const fresh = await adv.applicationById(db, app.id);
        return adv.moveApplication(db, taylor.personId, fresh, to, "");
      };
      const alex = await apply(ALEX, SC32_ANSWERS.alex);
      void alex;
      const blake = await apply(BLAKE, SC32_ANSWERS.blake);
      await move(blake, "under_review");
      const charlie = await apply(CHARLIE, SC32_ANSWERS.charlie);
      await move(charlie, "under_review"); await move(charlie, "recommended");
      const dana = await apply(DANA, SC32_ANSWERS.dana);
      await move(dana, "under_review"); await move(dana, "returned");
      const emery = await apply(EMERY, SC32_ANSWERS.emery);
      await move(emery, "under_review"); await move(emery, "recommended"); await move(emery, "approved");
      const gray = await apply(GRAY, SC32_ANSWERS.gray);
      await move(gray, "under_review"); await move(gray, "recommended"); await move(gray, "approved");
      const freshGray = await adv.applicationById(db, gray.id);
      await adv.confirmAppointment(db, { id: taylor.personId }, freshGray, {
        roles: ["SPILL Operations Coordinator"], effectiveDate: "2027-01-05",
        authority: { body: "Board of Directors", date: "2026-11-20", ref: "Fictional appointment for testing" },
      });
    },
  },
  {
    id: "SC-33", name: "Mail in trouble", workflow: "Mail and operations", kind: "mail",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "held",
    verifies: "Four messages stand in the Mail Queue in four kinds of trouble. One is Held. One is Failed. One is Uncertain, because the mail service never reported back. One is Suppressed and cannot be sent. Steps: 1. Open Operations, then Development, and find the Mail Queue card. The queue holds them in its folds: the Failed and the Uncertain in Queued, the Suppressed in Stopped, the Held in Held Mail. 2. The Held message is dealt with in the queue's Held fold: release it or discard it there. Read the release wording with Development Mode on, then off. The wording differs between the two sending states. 3. The Failed message offers Retry. The Uncertain message offers Mark Sent and Mark Unsent. The Suppressed message offers no send action. Reset: press Reset scenario on this row and confirm. The four messages return in their four states.",
    async seeded(db) { return (await sc33Rows(db)).length === SC33_KEYS.length; },
    async clear(db) { await sc33Delete(db); },
    /* Switch-off only (Set 4): the four rows are the seed's own, found by its dedupe keys —
     * clearFictional suppresses queued and held mail to fictional people but leaves failed
     * and uncertain rows standing, so the registry removes all four here. A copy a reviewer
     * had sent for real is a different row (kind test_copy) and is clearFictional's own. */
    async clearOnSwitchOff(db) { await sc33Delete(db); },
    async live(db, c) {
      const held = (await sc33Rows(db)).find((r) => r.dedupe_key === "scenario-sc-33:held");
      return { liveStatus: held ? held.status : this.status, link: "#/mail", actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const morgan = await c.person(MORGAN);
      const to = async (email) => (await c.person(email)).personId;
      // Held: queued inside the queue's own hold store, the way an action asked to hold its
      // mail is held (mail/queue.mjs › holdWatch), by the Membership Coordinator fixture.
      await holdWatch.run({ by: morgan.personId }, async () => {
        await enqueue(db, { kind: "applications_digest", dedupeKey: "scenario-sc-33:held", recipient: { kind: "person", ref: await to(ALEX) },
          vars: {}, isTest: true, createdBy: morgan.personId });
      });
      // Failed and uncertain: enqueued, then claimed in capture mode and settled through
      // recordResult — failed again and again until the queue's own retry rule gives up,
      // uncertain once, the way a transport that never reported back leaves a message.
      const failed = await enqueue(db, { kind: "applications_digest", dedupeKey: "scenario-sc-33:failed", recipient: { kind: "person", ref: await to(BLAKE) },
        vars: {}, isTest: true, createdBy: morgan.personId });
      const uncertain = await enqueue(db, { kind: "applications_digest", dedupeKey: "scenario-sc-33:uncertain", recipient: { kind: "person", ref: await to(CHARLIE) },
        vars: {}, isTest: true, createdBy: morgan.personId });
      // Suppressed: a held-mail reminder about nothing is stood down by the queue's own
      // pre-send check at claim time ("nothing held"), which suppresses it.
      await enqueue(db, { kind: "held_mail_reminder", dedupeKey: "scenario-sc-33:suppressed", recipient: { kind: "person", ref: morgan.personId },
        vars: { first_name: "Morgan", held_count: "0", held_list: "", portal_link: "" }, isTest: true, data: { ids: [] } });
      await flushMailTrouble(db, { failId: failed.id, uncertainId: uncertain.id });
      const rows = await sc33Rows(db);
      const byKey = Object.fromEntries(rows.map((r) => [r.dedupe_key, r.status]));
      const want = { "scenario-sc-33:held": "held", "scenario-sc-33:failed": "failed", "scenario-sc-33:uncertain": "uncertain", "scenario-sc-33:suppressed": "suppressed" };
      for (const [k, s] of Object.entries(want)) {
        if (byKey[k] !== s) throw new Error(`scenario seed: SC-33 ${k} is ${byKey[k] || "missing"}, not ${s}`);
      }
    },
  },
  {
    id: "SC-34", name: "Reminders due", workflow: "Mail and operations", kind: "reminders",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Four reminders are due and all four are held, each for a different reason. The case carries offers to four supporters. Dana Walsh (supporter ID 9004) was reminded about an hour ago. Blake O'Neill (9002) already has a reminder scheduled. Emery Santos (9005) is away this week. Alex Moreno (9001) was offered the SPILL within the last two hours. Steps: 1. Open More, then Reminders. The four supporters stand listed as held, each with the reason. 2. Run the bulk-send preview. It shows four held and sends none. 3. No reminder can be forced past a hold from this screen. The holds lift on their own as the reasons age out. Reset: press Reset scenario on this row and confirm. The case and the four holds return.",
    content: { address: spiller("SC-34"), message: SC34_MESSAGE },
    async seeded(db) { return (await scenarioCaseIds(db, this.id)).length > 0; },
    async clear(db, c) {
      const { deleteTestCases } = await import("../netlify/lib/testing.mjs");
      const ids = await scenarioCaseIds(db, this.id);
      if (ids.length) await deleteTestCases(db, ids);
      const emery = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [EMERY])).rows[0];
      if (emery) await db.query(`DELETE FROM away_dates WHERE person_id = $1`, [emery.id]);
    },
    /* Switch-off only (Set 4): the case and its reminder mail are deleteTestCases' own,
     * already gone by the time this runs. What stands is the away range the seed added for
     * Emery Santos — his earliest range, as SC-30's seeded range is Wren's: the seed runs
     * at load, before any range a reviewer adds by hand can exist. */
    async clearOnSwitchOff(db, c) {
      const emery = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [EMERY])).rows[0];
      if (emery) await db.query(`DELETE FROM away_dates WHERE id = (SELECT id FROM away_dates WHERE person_id = $1 ORDER BY created_at, id LIMIT 1)`, [emery.id]);
    },
    async live(db, c) {
      const ids = await scenarioCaseIds(db, this.id);
      const kase = ids.length ? (await db.query(`SELECT status FROM cases WHERE id = $1`, [ids[ids.length - 1]])).rows[0] : null;
      return { liveStatus: kase ? kase.status : this.status, link: ids.length ? `#/cases/${ids[ids.length - 1]}` : null, actAsEmail: RC_EMAIL };
    },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "adjusting-to-college" }, i);
      await offer(db, c, caseId, [ALEX, BLAKE, DANA, EMERY]);
      const { remind } = await import("../netlify/lib/domain/assignments.mjs");
      // Recent: Dana accepts, a response reminder about her assignment goes through the
      // queue and is captured as sent — inside the reminders gap from then on.
      const dana = await assignmentFor(db, caseId, DANA);
      await acceptAs(db, c, dana, hoursAgo(1));
      await remind(db, c.rc, { assignmentId: dana.id });
      await flushMail(db);
      // Scheduled: Blake's decision reminder is booked through the same path, then its due
      // time is held a day out — the deferral the queue itself uses — so a reminder like
      // it is already on its way and Reminders stands him down as scheduled.
      const blake = await assignmentFor(db, caseId, BLAKE);
      const booked = await remind(db, c.rc, { assignmentId: blake.id });
      await db.query(`UPDATE outbound_messages SET not_before = NOW() + INTERVAL '1 day' WHERE id = $1`, [booked.queued]);
      // Away: Emery accepts, then his own away dates cover this week.
      const emery = await assignmentFor(db, caseId, EMERY);
      await acceptAs(db, c, emery, hoursAgo(1));
      const { addAway } = await import("../netlify/lib/domain/away.mjs");
      const { localDay } = await import("../site/shared/time.mjs");
      const now = new Date();
      await addAway(db, await c.person(EMERY), { startsOn: localDay(new Date(now.getTime() - 86400000)), endsOn: localDay(new Date(now.getTime() + 2 * 86400000)), now });
      // Alex is left as he is: offered within the last two hours, so just_asked.
    },
  },
  guided({
    id: "SC-35", name: "Intake closed, on break, closed while writing", workflow: "Guided states",
    viewAs: ["Response Coordinator"], urgency: "—",
    verifies: "The intake states are set by hand: closed, on a break, and closed while a student is writing. Nothing is seeded for this scenario. Steps: 1. Open Operations, then Settings, and turn off Accept new SPILLs. Open the site's home page in a second tab. The form is gone, and the closed notice stands in its place, with the support resources. 2. Back in Settings, turn on On a break instead. Reload the home page. The break notice stands, with the resources. 3. Closed while writing cannot be set ahead. Open the home page form and start writing a SPILL. In another tab, turn intake off. Send the form. The send is refused, and the writing stays on the page. Put back: in Operations, then Settings, turn Accept new SPILLs back on and On a break off."
  }),
  guided({
    id: "SC-36", name: "Applications closed, no sessions, Join link states", workflow: "Guided states",
    viewAs: ["Membership Coordinator"], urgency: "—",
    verifies: "The Apply page and Join link states are set by hand: applications closed, no session to book, a link changed, and a link expired. Nothing is seeded for this scenario. Steps: 1. Open Operations, then Settings, and turn off Student Supporter applications. Open the Apply page. It shows the closed state. 2. Turn applications back on, with no training session upcoming. Open the Apply page again. It shows that no session can be chosen. 3. Open Operations, then Development, and find the Test Mailbox. Open a test applicant's email and follow its Join link. The page opens for that applicant. 4. Change the link's last characters and open it again. The page shows the invalid-link state. A link past its expiry shows the expired state instead. Put back: turn applications on in Settings, with a training session on offer."
  }),
  guided({
    id: "SC-37", name: "Status page in trouble", workflow: "Guided states",
    viewAs: ["Operations Coordinator"], urgency: "—",
    verifies: "The public Status page shows the service states, and two of its states cannot be set by hand. Nothing is seeded for this scenario. Steps: 1. Open the public Status page. The Spill part and the Email part each show their current state. 2. Open Operations, then Settings, and turn off Accept new SPILLs. Reload the Status page. The Spill part reads Paused. 3. Pause sending in the same Settings. Reload the page. The Email part reads Paused while mail waits. 4. Degraded and Outage have no setting. They are worked out from the alert and health checks: mail waiting past its time, or a silent scheduler, degrades a part, and Outage reads only when the database cannot be reached. Outage is not a state to make on purpose. Put back: turn Accept new SPILLs back on and unpause sending in Settings."
  }),
  guided({
    id: "SC-38", name: "Banners that never fire, and Verify Identity", workflow: "Guided states",
    viewAs: ["Response Coordinator"], urgency: "—",
    verifies: "The aging banners count real SPILLs only, so they cannot be made to appear in testing. Nothing is seeded for this scenario, and the banner half cannot be followed here: banners do not fire during Development Mode, however old a test SPILL is made to look. Do not leave a real SPILL waiting to trigger one. Use isolated staging with synthetic records, or a test-only clock and threshold fixture, to see a banner. The Verify Identity half can be followed. Steps: 1. Open More, then Reminders. 2. Start a bulk send, acting as a fixture coordinator. The Verify Identity step-up appears before anything sends. 3. An account without a passkey is directed to Your Account to add one. Nothing sends until the check passes. Nothing to put back."
  }),
  {
    id: "SC-39", name: "Activation day", workflow: "People and pipeline", kind: "people",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "awaiting_activation",
    verifies: "One trainee is one click from active, and one is refused for a single missing requirement. Harper Quinn has every requirement met, and her practice attempt was approved (scenario SC-28). Sofia Marino is missing exactly one requirement: Practice. Steps: 1. Open Membership from the menu and find Harper Quinn. Her record reads one click from activation. 2. Press Activate on her record. She becomes an active supporter, and the activation email lands in the Test Mailbox on Operations, then Development. 3. Find Sofia Marino and press Activate on her record. The portal refuses and names Practice, and nothing else. 4. A supporter activated while a pause stands comes up Active but Unavailable. The paused records in SC-30 show that reading once one of them is activated. Reset: press Reset scenario on this row and confirm. Harper returns to a trainee, and Sofia's record returns unchanged.",
    async seeded(db) {
      const sofia = await pidOf(db, SOFIA);
      const harper = await pidOf(db, HARPER);
      if (!sofia || !harper) return false;
      const { stageFor, readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const r = await readinessFor(db, sofia, year);
      if (JSON.stringify(r.missing) !== JSON.stringify(["practice"])) return false;
      const s = await stageFor(db, harper);
      return !!(s && s.stage === "awaiting_activation");
    },
    async clear(db) {
      const sofia = await pidOf(db, SOFIA);
      if (sofia) {
        await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE 'fixture:sub_fx_marino:%'`);
        await db.query(`DELETE FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE 'fixture:sub_fx_marino:%'`, [sofia]);
      }
      // Harper's resting state is this scenario's premise, and her record invites the
      // click that moves her past it: an activation during a session is undone here,
      // so the rebuild reads her one click from activation again.
      await clearActivation(db, HARPER);
    },
    /* Switch-off: Sofia's evidence is this scenario's own (her person is switched off with
     * the fixtures); the spill:test sweep does not reach fixture: source ids. */
    async clearOnSwitchOff(db) { return this.clear(db); },
    async live(db, c) {
      const harper = await pidOf(db, HARPER);
      const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
      const s = harper ? await stageFor(db, harper) : null;
      return { liveStatus: s ? s.stage : this.status, link: harper ? `#/membership/${harper}` : null, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      await ensureScenarioTrainee(db, SOFIA_FIXTURE);
      const harper = await pidOf(db, HARPER);
      const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
      const s = harper ? await stageFor(db, harper) : null;
      if (!s || s.stage !== "awaiting_activation") throw new Error("SC-39 needs Harper Quinn one click from activation (SC-28's approved practice attempt)");
    },
  },
  {
    id: "SC-40", name: "Practice: the three missing states", workflow: "Practice", kind: "practice",
    viewAs: ["Student Supporter"], urgency: "—", status: "declined",
    verifies: "Practice attempts show a decline, a cancellation with a second chance, and a queued send. Elias Ford declined his practice SPILL: his record reads Declined, the attempt rests Declined, and declining carried no penalty. Ruth Callahan's first attempt was cancelled by a coordinator, and a second SPILL stands offered in its place. Devon Achebe's SPILL still sits queued, its email unsent. Steps: 1. Open Practice Review from the menu. Find each trainee by name. 2. Read the three resting states: Declined, Cancelled with a second offer standing, and Queued. 3. Open Indigo Reyes's attempt from SC-28. Its feedback carries a discarded first draft under the live one: the reviewer started over, and the record kept both. Reset: press Reset scenario on this row and confirm. The attempts return at their states.",
    async seeded(db) {
      const elias = await pidOf(db, ELIAS);
      const ruth = await pidOf(db, RUTH_C);
      const devon = await pidOf(db, DEVON);
      if (!elias || !ruth || !devon) return false;
      const by = async (cmd) => (await db.query(`SELECT status, person_id FROM practice_attempts WHERE command_id = $1`, [cmd])).rows[0];
      const a = await by("scenario-sc-40-elias-1"), b = await by("scenario-sc-40-ruth-1"), c2 = await by("scenario-sc-40-ruth-2"), d = await by("scenario-sc-40-devon-1");
      if (!a || a.status !== "declined" || a.person_id !== elias) return false;
      if (!b || b.status !== "cancelled" || b.person_id !== ruth) return false;
      if (!c2 || c2.status !== "offered" || c2.person_id !== ruth) return false;
      if (!d || d.status !== "queued" || d.person_id !== devon) return false;
      const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
      const s = await stageFor(db, elias);
      if (!s || s.stage !== "declined") return false;
      const indigoAttempt = await attemptByCommand(db, "scenario-sc-28-indigo-1");
      if (!indigoAttempt) return false;
      const discarded = (await db.query(`SELECT COUNT(*)::int AS n FROM practice_feedback WHERE attempt_id = $1 AND status = 'discarded'`, [indigoAttempt.id])).rows[0];
      return discarded.n >= 1;
    },
    async clear(db) {
      const attempts = (await db.query(`SELECT id FROM practice_attempts WHERE command_id LIKE 'scenario-sc-40-%'`)).rows.map((r) => r.id);
      if (attempts.length) await deletePracticeAttempts(db, attempts);
      /* The command results go whether or not the attempts still stand: a switch-off
       * deletes a fixture person's attempts but never their command results, so a
       * result left behind would hand the next build a dead attempt id. SC-28's clear
       * deletes its own results unconditionally too. */
      await db.query(`DELETE FROM command_results WHERE command_id LIKE 'scenario-sc-40-%'`);
      // Elias, Ruth and Devon rest as trainees; an activation during a session is
      // undone with the attempts, as SC-28's clear does for its trainees.
      for (const email of [ELIAS, RUTH_C, DEVON]) await clearActivation(db, email);
    },
    async live(db, c) {
      const a = await attemptByCommand(db, "scenario-sc-40-elias-1");
      if (!a) return { liveStatus: this.status, link: null, actAsEmail: ELIAS };
      return { liveStatus: a.status, link: `#/practice/${a.id}`, actAsEmail: ELIAS };
    },
    async build(db, c, i) {
      const practice = await import("../netlify/lib/domain/practice.mjs");
      const opts = await practice.options(db);
      const policy = opts.currentPolicyVersionId;
      const reviewer = c.rc.personId;
      const send = async (fx, slug, commandId) => {
        await ensureScenarioTrainee(db, fx);
        const p = await c.person(fx.email);
        const versionId = await practiceVersionBySlug(db, slug);
        const r = await practice.sendCommand(db, { commandId, actorId: reviewer, personRefs: [p.personId], scenarioVersionId: versionId, reviewerRef: reviewer, policyVersionId: policy });
        return { p, attemptId: r.attempts[0].attemptId, outboundId: r.attempts[0].outboundId };
      };
      // Elias: offered, then declined by Elias himself.
      const elias = await send(ELIAS_FIXTURE, "adjusting-to-college", "scenario-sc-40-elias-1");
      await flushMail(db, {});
      await practice.decline(db, elias.p, { attemptId: elias.attemptId });
      // Ruth: offered, then a coordinator gives her a different SPILL — the first attempt
      // is cancelled by the reassign and the second stands offered.
      const ruth = await send(RUTH_C_FIXTURE, "academic-failure", "scenario-sc-40-ruth-1");
      await flushMail(db, {});
      await practice.reassign(db, c.rc, { attemptId: ruth.attemptId, commandId: "scenario-sc-40-ruth-2" });
      await flushMail(db, {});
      // Devon: sent, but the offer email is held thirty days out, the way SC-23 holds its
      // final mail — the attempt rests queued and no later flush reaches it.
      const devon = await send(DEVON_FIXTURE, "family-conflict", "scenario-sc-40-devon-1");
      await db.query(`UPDATE outbound_messages SET not_before = NOW() + INTERVAL '30 days' WHERE id = $1`, [devon.outboundId]);
      // MT-3: Indigo's discarded first draft is seeded inside SC-28's build (a discarded
      // draft can only be made there, before the live feedback is approved). A world
      // seeded before SC-40 existed carries SC-28's live feedback without the draft;
      // this build then writes the discarded row itself, in the shape draftFeedback
      // leaves behind, a minute before the live feedback's own timestamp.
      const indigoAttempt = await attemptByCommand(db, "scenario-sc-28-indigo-1");
      if (!indigoAttempt) throw new Error("SC-40: Indigo Hart's SC-28 attempt is missing (MT-3)");
      const discarded = (await db.query(`SELECT COUNT(*)::int AS n FROM practice_feedback WHERE attempt_id = $1 AND status = 'discarded'`, [indigoAttempt.id])).rows[0];
      if (!discarded.n) {
        const live = (await db.query(`SELECT response_id, created_at FROM practice_feedback WHERE attempt_id = $1 AND status = 'approved_sent' ORDER BY created_at DESC LIMIT 1`, [indigoAttempt.id])).rows[0];
        if (!live) throw new Error("SC-40: Indigo Hart's live feedback is missing (MT-3)");
        await db.query(`INSERT INTO practice_feedback (attempt_id, response_id, decision, feedback, status, written_by, created_at) VALUES ($1,$2,'revise',$3,'discarded',$4,$5::timestamptz - INTERVAL '1 minute')`,
          [indigoAttempt.id, live.response_id, PRAC_FEEDBACK_INDIGO_FIRST_DRAFT, reviewer, live.created_at]);
      }
    },
  },
  {
    id: "SC-41", name: "Renewal required", workflow: "People and pipeline", kind: "people",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "renewal_required",
    verifies: "A supporter's new year has not been started, and her record reads Renewal Required. Greta Lindholm is supporter ID 9020. Last year's row reads Active with every requirement met, and her Years history shows it. This year's row reads Renewal Required, with the annual requirements outstanding: last year's evidence does not count, and last year's Resource and Topics and Comfort forms sit filed under last year, with refiling offered. Steps: 1. Open Membership from the menu and find Greta Lindholm. Switch between the two years on her record and compare them. 2. The new year is started from Operations, then Settings. Start it there. The start refuses while any non-test SPILL is open. That refusal is the result to check. The year is not started from this scenario. Reset: press Reset scenario on this row and confirm. Greta's two year records return as loaded.",
    async seeded(db) {
      const greta = await pidOf(db, GRETA);
      if (!greta) return false;
      const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const rows = (await db.query(`SELECT program_year, annual_status FROM supporter_years WHERE person_id = $1`, [greta])).rows;
      const prior = rows.find((r) => r.program_year !== year);
      const current = rows.find((r) => r.program_year === year);
      if (!prior || prior.annual_status !== "Active" || !current || current.annual_status !== "Renewal Required") return false;
      const last = await readinessFor(db, greta, prior.program_year);
      const now = await readinessFor(db, greta, year);
      if (last.missing.length || !now.missing.length) return false;
      const forms = (await db.query(`SELECT COUNT(*)::int AS n FROM form_responses WHERE person_id = $1 AND is_test AND program_year = $2`, [greta, prior.program_year])).rows[0];
      return forms.n >= 2;
    },
    async clear(db) {
      const greta = await pidOf(db, GRETA);
      if (!greta) return;
      await db.query(`DELETE FROM supporter_years WHERE person_id = $1`, [greta]);
      await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE 'fixture:sub_fx_lindholm:%'`);
      await db.query(`DELETE FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE 'fixture:sub_fx_lindholm:%'`, [greta]);
      await db.query(`DELETE FROM form_responses WHERE person_id = $1 AND is_test`, [greta]);
    },
    /* Switch-off: the same rows — Greta's years, evidence, comfort answers and filed
     * forms are this scenario's own, and none of them is swept by switch-off itself. */
    async clearOnSwitchOff(db) { return this.clear(db); },
    async live(db, c) {
      const greta = await pidOf(db, GRETA);
      return { liveStatus: this.status, link: greta ? `#/membership/${greta}` : null, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const greta = await ensureScenarioPerson(db, GRETA_FIXTURE);
      const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
      const { getSetting } = await import("../netlify/lib/settings.mjs");
      const year = (await db.query(`SELECT label, starts_at FROM program_years WHERE is_current`)).rows[0];
      let prior = (await db.query(`SELECT label, starts_at FROM program_years WHERE starts_at < $1 ORDER BY starts_at DESC LIMIT 1`, [year.starts_at])).rows[0];
      if (!prior) {
        const start = new Date(year.starts_at);
        start.setUTCDate(start.getUTCDate() - 365);
        const yy = start.getUTCFullYear();
        const label = `${yy}-${String((yy + 1) % 100).padStart(2, "0")}`;
        await db.query(`INSERT INTO program_years (label, starts_at, is_current) VALUES ($1, $2, FALSE)`, [label, start.toISOString()]);
        prior = { label, starts_at: start.toISOString() };
      }
      const occurred = new Date(prior.starts_at);
      occurred.setUTCDate(occurred.getUTCDate() + 60);
      const at = occurred.toISOString();
      const evidence = (kind, extra = {}) => ({ sourceEventId: `fixture:sub_fx_lindholm:ly:${kind}`, kind, email: GRETA, occurredAt: at, detail: {}, ...extra });
      await ingestEvents(db, [
        evidence("training_attendance", { detail: { session: "Student Supporter Training — Session 1" } }),
        evidence("rrr"),
        evidence("agreement"),
        evidence("topic_form", { detail: { topics: { "Adjusting to college": "Very Comfortable", "Loneliness and isolation": "Somewhat Comfortable", "Academic stress": "Somewhat Comfortable" } } }),
        evidence("resource_form"),
        evidence("onboarding_form"),
      ], { source: "fixture" });
      // A practice approval is a portal fact, never workbook evidence — the row the
      // portal's own approval writes, under last year's window.
      const practiceRow = (await db.query(`SELECT id FROM readiness_events WHERE source_event_id = 'fixture:sub_fx_lindholm:ly:practice_approved'`)).rows[0];
      if (!practiceRow) {
        await db.query(
          `INSERT INTO readiness_events (source, source_event_id, person_id, email, kind, value, detail, occurred_at, applied_at)
           VALUES ('fixture', 'fixture:sub_fx_lindholm:ly:practice_approved', $1, $2, 'practice_approved', TRUE, '{}'::jsonb, $3, $3)`,
          [greta, GRETA, at]);
      }
      await db.query(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1, '#9020', $2) ON CONFLICT DO NOTHING`, [greta, at]);
      await db.query(
        `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at, requirements)
         VALUES ($1, $2, 'New', 'Active', 'Available', $3, '{}'::jsonb) ON CONFLICT DO NOTHING`,
        [greta, prior.label, at]);
      const returning = (await getSetting(db, "membership.returning_requirements", {})) || {};
      await db.query(
        `INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, requirements)
         VALUES ($1, $2, 'Returning', 'Renewal Required', 'Available', $3::jsonb) ON CONFLICT DO NOTHING`,
        [greta, year.label, JSON.stringify(returning)]);
      const filed = (ref, formKey, answers) => db.query(
        `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
         VALUES ($1, $2, 1, $3, NULL, $4, $5, $6::jsonb, TRUE, $7)`,
        [ref, formKey, prior.label, greta, GRETA, JSON.stringify(answers), at]);
      await filed("F-FXLIND01R", "resource_form", {
        prior_experience: "I volunteered on a helpline the summer before starting college. I tend to feel more comfortable communicating in writing.",
        resource_groups: "UHS Let's Talk; the campus food pantry; the Dean of Students office",
        availability: "Weekday evenings",
        notes: "",
      });
      await filed("F-FXLIND01T", "topic_form", {
        adjusting: { comfort: "Very Comfortable", response: "I grew up in a town of about 900 people. Moving to Madison was a pretty big adjustment, especially socially." },
        academic: { comfort: "Somewhat Comfortable", response: "I struggled with grades my freshman year but have gotten more comfortable with school since then." },
        loneliness: { comfort: "Somewhat Comfortable", response: "This is a topic I have personal experience with and feel comfortable responding to." },
      });
    },
  },
  {
    id: "SC-42", name: "Evidence that arrived early", workflow: "People and pipeline", kind: "applicants",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "held_unlinked",
    verifies: "A workbook check-in waits unlinked, because the applicant it names has no portal record yet. Remy Castillo is an invited applicant. His training check-in stands in the workbook rows with nobody to attach to, so his attendance still reads RSVP'd. Steps: 1. Open Applicants and find Remy Castillo. His attendance reads RSVP'd. 2. Open the workbook linking screen, from Operations, then Health, then Workbook Reports. Remy's check-in row stands unlinked, and a second evidence event, for an address with no record, stands held on the same screen. 3. A second check-in naming the same attendance is a duplicate and writes nothing. A tick claiming a practice approval is refused outright: practice is approved in the portal, never from the workbook. Both read in the pass, not as resting rows. 4. Lena Fischer was invited to a session that ended twelve days ago. The next missed-training pass moves her to No-show, with the missed-training email. Reset: press Reset scenario on this row and confirm. The check-in returns unlinked, and Remy's attendance returns to RSVP'd.",
    async seeded(db) {
      const held = (await db.query(`SELECT person_id, applied_at FROM readiness_events WHERE source_event_id IN ('scenario-sc-42:checkin', 'scenario-sc-42:held')`)).rows;
      if (held.length !== 2 || held.some((r) => r.person_id !== null || r.applied_at !== null)) return false;
      const remy = (await db.query(`SELECT attendance FROM applicants WHERE ref = 'AP-FXREMY01'`)).rows[0];
      if (!remy || remy.attendance !== "rsvp") return false;
      const lena = (await db.query(`SELECT attendance FROM applicants WHERE ref = 'AP-FXLENA01'`)).rows[0];
      return !!lena && (lena.attendance === "rsvp" || lena.attendance === "no_show");
    },
    async clear(db) {
      await db.query(`DELETE FROM readiness_events WHERE source_event_id IN ('scenario-sc-42:checkin', 'scenario-sc-42:held')`);
      const rows = (await db.query(`SELECT id, ref FROM applicants WHERE ref = 'AP-FXLENA01' AND is_test`)).rows;
      if (rows.length) {
        const ids = rows.map((r) => String(r.id));
        const msgs = (await db.query(`SELECT id FROM outbound_messages WHERE recipient_kind = 'applicant' AND recipient_ref = ANY($1)`, [ids])).rows.map((r) => r.id);
        if (msgs.length) {
          await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [msgs]);
          await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [msgs]);
          await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [msgs]);
        }
        await db.query(`DELETE FROM sync_outbox WHERE record_key = ANY($1)`, [ids]);
        await db.query(`DELETE FROM portal_notifications WHERE ref = ANY($1) OR task_key = ANY($2)`, [rows.map((r) => r.ref), ids.map((id) => `applicant:${id}`)]);
        await db.query(`DELETE FROM work_claims WHERE task_key = ANY($1)`, [ids.map((id) => `applicant:${id}`)]);
        await db.query(`DELETE FROM form_responses WHERE applicant_id = ANY($1::uuid[])`, [rows.map((r) => r.id)]);
        await db.query(`DELETE FROM applicants WHERE id = ANY($1::uuid[])`, [rows.map((r) => r.id)]);
      }
    },
    /* Switch-off: only the two held evidence rows are this scenario's own — Lena is a
     * test applicant, removed by switch-off's own applicant deletion. */
    async clearOnSwitchOff(db) {
      await db.query(`DELETE FROM readiness_events WHERE source_event_id IN ('scenario-sc-42:checkin', 'scenario-sc-42:held')`);
    },
    async live(db, c) {
      const lena = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXLENA01'`)).rows[0];
      return { liveStatus: this.status, link: lena ? `#/applicants/${lena.id}` : null, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
      await ingestEvents(db, [
        { sourceEventId: "scenario-sc-42:checkin", kind: "training_attendance", email: "remy.castillo@example.org", occurredAt: new Date(Date.now() - 2 * 86400000).toISOString(), detail: { session: "Student Supporter Training — Session 1" } },
        { sourceEventId: "scenario-sc-42:held", kind: "rrr", email: "sana.qureshi@wisc.edu", occurredAt: new Date(Date.now() - 86400000).toISOString(), detail: {} },
      ], { source: "workbook" });
      // Lena: an invited applicant whose session ended twelve days ago — past the
      // missed-training window, with nothing else on her record, so the next pass the
      // worker runs moves her. Her session is a fixture session with its dates moved
      // back, in the shape the training editor writes.
      const fixtures = await import("./fixtures.mjs");
      const training = await import("../netlify/lib/domain/training.mjs");
      const base = fixtures.fixtureTrainingEvents(new Date()).map(training.cleanEvent)[0];
      const past = new Date(Date.now() - 12 * 86400000);
      const pastEnd = new Date(past.getTime() + 3 * 3600000);
      const day = (d) => d.toISOString().slice(0, 10);
      const session = { ...base, id: "fx-training-past-1", date: day(past), endDate: day(past), startUtc: past.toISOString(), endUtc: pastEnd.toISOString() };
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const at = new Date(Date.now() - 20 * 86400000);
      const exists = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXLENA01'`)).rows[0];
      if (!exists) {
        const r = await db.query(
          `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, is_test, created_at, updated_at)
           VALUES ('AP-FXLENA01', $1, 'lena.fischer@example.org', 'Lena Fischer', 'she/her', 'invited', $2, $3, 'rsvp', NULL, $4, TRUE, $4, $4) RETURNING id`,
          [year, session.id, JSON.stringify(session), at]);
        const id = r.rows[0].id;
        const answers = { eligibility: true, name: "Lena Fischer", pronouns: "she/her", email: "lena.fischer@example.org", graduation: "Spring 2028",
          why: "A friend used SPILL our freshman year and told me how much it helped to hear from another student. That stuck with me. I'd like to learn how to provide that kind of support for somebody else.",
          resource: "The campus food pantry. I found out about it when money was tight last year and wish I'd known earlier. I'd share the official information about how to access it.",
          commitment: true, session: session.id, ai: true };
        await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
                        VALUES ('F-FXLENA01', 'application', 1, $1, $2, NULL, 'lena.fischer@example.org', $3, TRUE, $4)`,
          [year, id, JSON.stringify(answers), new Date(Date.now() - 21 * 86400000)]);
        await db.query(`INSERT INTO applicant_events (applicant_id, at, kind, details) VALUES ($1, $2, 'applied', $3)`, [id, at, JSON.stringify({ session: session.id, fictional: true })]);
      }
    },
  },
  {
    id: "SC-43", name: "Waiting for Connect", workflow: "People and pipeline", kind: "people",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "waiting",
    verifies: "A completed applicant waits, because no Connect record stands behind her. Nadia Rahman's forms are complete and her evidence is in, and her Membership record reads Waiting. The pipeline holds her at Waiting rather than a stage. Steps: 1. Open Membership from the menu and find Nadia Rahman. Her record reads Waiting and names the missing Connect record. Her applicant record shows the same wait from the other side. 2. Read her beside Kai Outsider, from SC-36's guided walk: the two account-limbo readings side by side — Nadia waiting to be linked, and Kai signed in with no SPILL role at all. A Connect member with no SPILL role never reaches this portal. Reset: press Reset scenario on this row and confirm. Nadia's record returns to Waiting.",
    async seeded(db) {
      const nadia = (await db.query(`SELECT id, account_kind, intranet_subject FROM people WHERE lower(email) = $1`, [NADIA])).rows[0];
      if (!nadia || nadia.intranet_subject !== null || nadia.account_kind !== "intranet") return false;
      const { memberView } = await import("../netlify/lib/domain/membership.mjs");
      const { readinessFor } = await import("../netlify/lib/domain/readiness.mjs");
      const view = await memberView(db, nadia.id);
      if (!view || !view.person || !view.person.waiting) return false;
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const r = await readinessFor(db, nadia.id, year);
      return r.missing.every((k) => k === "practice");
    },
    async clear(db) {
      await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE 'scenario-sc-43:%'`);
      await db.query(`DELETE FROM form_responses WHERE applicant_id IN (SELECT id FROM applicants WHERE ref = 'AP-FXNADIA1')`);
      await db.query(`DELETE FROM applicants WHERE ref = 'AP-FXNADIA1'`);
      const nadia = await pidOf(db, NADIA);
      if (nadia) await db.query(`DELETE FROM topic_comfort WHERE person_id = $1`, [nadia]);
      await db.query(`DELETE FROM people WHERE lower(email) = $1 AND intranet_subject IS NULL`, [NADIA]);
    },
    /* Switch-off: the same rows. Nadia's person row goes only while no Connect subject
     * has landed on it — if a session linked her for real, the record is no longer this
     * scenario's to remove, and her evidence rows still go. */
    async clearOnSwitchOff(db) { return this.clear(db); },
    async live(db, c) {
      const nadia = await pidOf(db, NADIA);
      return { liveStatus: this.status, link: nadia ? `#/membership/${nadia}` : null, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      // The pipeline's own producer writes this row: the roster import inserts a person
      // with no Connect subject, no roles, not yet active. No sync can make one — a sync
      // is what the row is waiting for — so the seed writes the roster insert itself,
      // exactly as roster.mjs writes it, then hangs her workbook evidence on the email.
      const existing = await pidOf(db, NADIA);
      if (!existing) {
        await db.query(
          `INSERT INTO people (email, name, account_kind, intranet_active, intranet_roles)
           VALUES ($1, 'Nadia Rahman', 'intranet', FALSE, '{}')`,
          [NADIA]);
        await db.query(`UPDATE people SET preferred_name = 'Nadia', pronouns = 'she/her' WHERE lower(email) = $1`, [NADIA]);
      }
      const { ingestEvents } = await import("../netlify/lib/domain/readiness.mjs");
      const at = new Date(Date.now() - 3 * 86400000).toISOString();
      const evidence = (kind, extra = {}) => ({ sourceEventId: `scenario-sc-43:${kind}`, kind, email: NADIA, occurredAt: at, detail: {}, ...extra });
      await ingestEvents(db, [
        evidence("training_attendance", { detail: { session: "Student Supporter Training — Session 1" } }),
        evidence("rrr"),
        evidence("agreement"),
        evidence("topic_form", { detail: { topics: { "Relationships": "Very Comfortable", "Family": "Somewhat Comfortable" } } }),
        evidence("resource_form"),
        evidence("onboarding_form"),
      ], { source: "workbook" });
      const fixtures = await import("./fixtures.mjs");
      const training = await import("../netlify/lib/domain/training.mjs");
      const event = fixtures.fixtureTrainingEvents(new Date()).map(training.cleanEvent)[0];
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const at9 = new Date(Date.now() - 9 * 86400000);
      const exists = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXNADIA1'`)).rows[0];
      if (!exists) {
        const r = await db.query(
          `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, is_test, created_at, updated_at)
           VALUES ('AP-FXNADIA1', $1, $2, 'Nadia Rahman', 'she/her', 'invited', $3, $4, 'attended', $5, $5, TRUE, $5, $5) RETURNING id`,
          [year, NADIA, event.id, JSON.stringify(event), at9]);
        const id = r.rows[0].id;
        const answers = { eligibility: true, name: "Nadia Rahman", pronouns: "she/her", email: NADIA, graduation: "Spring 2027",
          why: "I'm a transfer student and it took me a while to find friends here. I know how hard it can be to talk about that when everyone else seems settled. I'd like to learn how to support students who are having a similar experience.",
          resource: "UHS Let's Talk. I like that students can look into an informal consultation without having to start with a full counseling appointment. I'd share the current schedule.",
          commitment: true, session: event.id, ai: true };
        await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
                        VALUES ('F-FXNADIA1', 'application', 1, $1, $2, NULL, $3, $4, TRUE, $5)`,
          [year, id, NADIA, JSON.stringify(answers), new Date(Date.now() - 12 * 86400000)]);
        await db.query(`INSERT INTO applicant_events (applicant_id, at, kind, details) VALUES ($1, $2, 'applied', $3)`, [id, at9, JSON.stringify({ session: event.id, fictional: true })]);
      }
    },
  },
  {
    id: "SC-44", name: "Corrected by hand", workflow: "People and pipeline", kind: "people",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "awaiting_activation",
    verifies: "A trainee's record was corrected by hand, and the correction stands in his audit trail. Felix Wagner's Training and Practice read Done, with a coordinator's correction behind them. His comfort answers stand at the form's defaults, the middle level on every topic, because his Topics form was marked Done by hand. His Connect access reads on. Steps: 1. Open Membership from the menu and find Felix Wagner. Training and Practice read Done, and he reads one click from activation: the same resting state as SC-39's Harper Quinn, reached by the opposite road. 2. Open the audit trail on his record. The hand correction stands there. 3. Read his comfort answers. They are the middle answers the form starts with, not answers picked for him. Reset: press Reset scenario on this row and confirm. Felix's record returns with the correction in place.",
    async seeded(db) {
      const felix = await pidOf(db, FELIX);
      if (!felix) return false;
      const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
      const s = await stageFor(db, felix);
      if (!s || s.stage !== "awaiting_activation") return false;
      const audit = (await db.query(`SELECT COUNT(*)::int AS n FROM audit_log WHERE action = 'member.edit' AND target_id = $1`, [String(felix)])).rows[0];
      if (!audit.n) return false;
      const comfort = (await db.query(`SELECT COUNT(*)::int AS n FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE '%:override:%'`, [felix])).rows[0];
      return comfort.n > 0;
    },
    async clear(db) {
      const felix = await pidOf(db, FELIX);
      if (!felix) return;
      await db.query(`DELETE FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE '%:override:%'`, [felix]);
      await db.query(`DELETE FROM readiness_events WHERE source_event_id LIKE 'spill:test:override:' || $1 || ':%'`, [String(felix)]);
      await db.query(`UPDATE people SET intranet_active = FALSE, connect_active = FALSE WHERE id = $1`, [felix]);
      // Felix rests one click from activation, like SC-39's Harper; an activation
      // during a session is undone here, as hers is there.
      await clearActivation(db, FELIX);
    },
    /* Switch-off: only the override comfort answers are this scenario's own to remove —
     * the override evidence rows carry spill:test ids, which switch-off's own sweep
     * already removes, and Felix himself is switched off with the fixtures. */
    async clearOnSwitchOff(db) {
      const felix = await pidOf(db, FELIX);
      if (felix) await db.query(`DELETE FROM topic_comfort WHERE person_id = $1 AND source_event_id LIKE '%:override:%'`, [felix]);
    },
    async live(db, c) {
      const felix = await pidOf(db, FELIX);
      const { stageFor } = await import("../netlify/lib/domain/readiness.mjs");
      const s = felix ? await stageFor(db, felix) : null;
      return { liveStatus: s ? s.stage : this.status, link: felix ? `#/membership/${felix}` : null, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const felix = await ensureScenarioPerson(db, FELIX_FIXTURE);
      await db.query(`UPDATE people SET intranet_active = FALSE, connect_active = FALSE WHERE id = $1`, [felix]);
      const { editMemberRequirements } = await import("../netlify/lib/domain/membership.mjs");
      // The correction is the Response Coordinator's, in the SPILL Admin standing the fictional
      // load gives him (testing.mjs › loadStagePeople): the correction sets Practice by hand,
      // and that one override is the Admin tier's alone since 24 November 2026, so no lesser
      // standing can make the whole correction.
      await editMemberRequirements(db, c.rc, felix, {
        requirements: { training: true, rrr: true, agreement: true, topic_form: true, resource_form: true, onboarding_form: true, practice: true, connect: true },
      });
    },
  },
  {
    id: "SC-45", name: "Confirmation declined", workflow: "People and pipeline", kind: "confirmation",
    viewAs: ["Technical Coordinator"], urgency: "—", status: "declined",
    verifies: "Three role confirmations stand decided three different ways. Sana Iqbal stands confirmed as SPILL Admin: one of the two Admin seats filled, which makes Casey Kim's pending confirmation in SC-31 the second seat. Theo Lindgren's Response Coordinator confirmation reads Declined. June Castellano's Admin confirmation was confirmed, then revoked when Connect stopped carrying the label. Steps: 1. Open Operations, then Roles & Access. The three records stand with their outcomes. 2. Read Theo's record. He keeps his ordinary supporter permissions, and the coordinator's confidential powers stay withheld. 3. Open June's record. The revocation stands on it, with its reason. Reset: press Reset scenario on this row and confirm. The three records return at their outcomes.",
    async seeded(db) {
      const row = async (email, role) => {
        const p = await pidOf(db, email);
        if (!p) return null;
        return (await db.query(`SELECT status, note FROM role_confirmations WHERE person_id = $1 AND role = $2`, [p, role])).rows[0] || null;
      };
      const sana = await row(SANA, "spill_admin");
      const theo = await row(THEO, "response_coordinator");
      const june = await row(JUNE, "spill_admin");
      return !!(sana && sana.status === "confirmed" && theo && theo.status === "declined"
        && june && june.status === "revoked" && /removed on the intranet/.test(june.note || ""));
    },
    async clear(db) {
      for (const [email, role] of [[SANA, "spill_admin"], [THEO, "response_coordinator"], [JUNE, "spill_admin"]]) {
        const p = await pidOf(db, email);
        if (p) await db.query(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = $2`, [p, role]);
      }
    },
    /* Switch-off only: each row goes only while it still stands in its seeded state —
     * a row a reviewer re-decided by hand during a session stands. */
    async clearOnSwitchOff(db) {
      for (const [email, role, status] of [[SANA, "spill_admin", "confirmed"], [THEO, "response_coordinator", "declined"], [JUNE, "spill_admin", "revoked"]]) {
        const p = await pidOf(db, email);
        if (p) await db.query(`DELETE FROM role_confirmations WHERE person_id = $1 AND role = $2 AND status = $3`, [p, role, status]);
      }
    },
    async live(db, c) {
      const theo = await pidOf(db, THEO);
      const row = theo ? (await db.query(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = 'response_coordinator'`, [theo])).rows[0] : null;
      return { liveStatus: row ? row.status : this.status, link: "#/ops/roles", actAsEmail: CASEY };
    },
    async build(db, c, i) {
      const sana = await ensureScenarioPerson(db, SANA_FIXTURE);
      const theo = await ensureScenarioPerson(db, THEO_FIXTURE);
      const june = await ensureScenarioPerson(db, JUNE_FIXTURE);
      // Admin confirmations are decided by the master alone; the rest by the Associate
      // Director. The writes below are the decide write itself (the pending row, the
      // status, the decider, never the decider's own row).
      const master = (await db.query(`SELECT id FROM people WHERE account_kind = 'master' ORDER BY id LIMIT 1`)).rows[0];
      const sanaDecider = master ? master.id : c.ad.personId;
      const ensurePending = async (personId, role) => {
        const cur = (await db.query(`SELECT status FROM role_confirmations WHERE person_id = $1 AND role = $2`, [personId, role])).rows[0];
        if (!cur) await db.query(`INSERT INTO role_confirmations (person_id, role, status) VALUES ($1, $2, 'pending')`, [personId, role]);
        else if (cur.status !== "pending") await db.query(`UPDATE role_confirmations SET status = 'pending', decided_by = NULL, decided_at = NULL, note = '' WHERE person_id = $1 AND role = $2`, [personId, role]);
      };
      const decide = async (personId, role, status, decider) => {
        await ensurePending(personId, role);
        await db.query(`UPDATE role_confirmations SET status = $2, decided_by = $3, decided_at = NOW() WHERE person_id = $1 AND role = $4 AND status = 'pending' AND person_id <> $3`,
          [personId, status, decider, role]);
      };
      await decide(sana, "spill_admin", "confirmed", sanaDecider);
      await decide(theo, "response_coordinator", "declined", c.ad.personId);
      await decide(june, "spill_admin", "confirmed", sanaDecider);
      // June's label then stops arriving from Connect, and the feed's own assertion
      // revokes the confirmation it can no longer stand behind.
      const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
      await applyIntranetPerson(db, { ...JUNE_FIXTURE, spillRoles: [], active: true, profileVersion: "fixture" }, { source: "fixture" });
      await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [june]);
    },
  },
  {
    id: "SC-46", name: "Suspended mid-work", workflow: "People and pipeline", kind: "people",
    viewAs: ["Student Supporter"], urgency: "—", status: "suspended",
    verifies: "Four supporters lost access four different ways, and each way back belongs to a different place. Marco Ruiz (supporter ID 9021) was suspended holding an accepted SPILL with a draft under way. Ingrid Voss (9022) carries the centre's disable. Tomas Herrera (9023) was switched off from Connect. Carol Whitaker (9024) was removed on Connect. Steps: 1. Open Membership from the menu and open each record. Marco's case reads let-go and his draft is frozen with the record. Restoring him is the coordinator's click on his record. 2. On Ingrid's record, the centre's reason stands on the record, and restoring is refused while the disable stands. 3. Tomas reads in the lifting state: Connect switched him off, the change is recorded, and no notice has gone out. Carol's record reads removed on Connect: nothing here switches her off, and the removal lifts only from Connect's side. 4. Press View on this row to act as Marco. His accepted SPILL stands read-only. Reset: press Reset scenario on this row and confirm. All four records return at their states.",
    async seeded(db) {
      const ids = await scenarioCaseIds(db, "SC-46");
      if (ids.length !== 1) return false;
      const marco = (await db.query(`SELECT suspended_at FROM people WHERE lower(email) = $1`, [MARCO])).rows[0];
      const ingrid = (await db.query(`SELECT central_disabled_at, central_disabled_reason FROM people WHERE lower(email) = $1`, [INGRID])).rows[0];
      const tomas = (await db.query(`SELECT connect_active, suspension_changed_at, suspension_sent_at FROM people WHERE lower(email) = $1`, [TOMAS])).rows[0];
      const carol = (await db.query(`SELECT removed_from_spill FROM people WHERE lower(email) = $1`, [CAROL])).rows[0];
      return !!(marco && marco.suspended_at && ingrid && ingrid.central_disabled_at && ingrid.central_disabled_reason === "safety"
        && tomas && tomas.connect_active === false && tomas.suspension_changed_at && !tomas.suspension_sent_at
        && carol && carol.removed_from_spill);
    },
    async clear(db, c) {
      const { deleteTestCases } = await import("../netlify/lib/testing.mjs");
      const ids = await scenarioCaseIds(db, "SC-46");
      if (ids.length) await deleteTestCases(db, ids);
      const { restore } = await import("../netlify/lib/domain/suspension.mjs");
      const marco = await pidOf(db, MARCO);
      if (marco) {
        const row = (await db.query(`SELECT suspended_at FROM people WHERE id = $1`, [marco])).rows[0];
        if (row && row.suspended_at) await restore(db, c.ad, marco).catch(() => {});
        await db.query(`DELETE FROM form_responses WHERE person_id = $1 AND is_test`, [marco]);
      }
      const ingrid = await pidOf(db, INGRID);
      if (ingrid) await db.query(`UPDATE people SET central_disabled_at = NULL, central_disabled_reason = NULL, central_disabled_by = NULL, intranet_active = TRUE WHERE id = $1`, [ingrid]);
      await db.query(`DELETE FROM supporter_years WHERE person_id IN (SELECT id FROM people WHERE intranet_subject = 'sub_sc46_herrera')`);
      await db.query(`DELETE FROM supporters WHERE person_id IN (SELECT id FROM people WHERE intranet_subject = 'sub_sc46_herrera')`);
      await db.query(`DELETE FROM people WHERE intranet_subject = 'sub_sc46_herrera'`);
      const carol = await pidOf(db, CAROL);
      if (carol) {
        const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
        await applyIntranetPerson(db, { ...CAROL_FIXTURE, active: true, removedFromSpill: false, profileVersion: "fixture" }, { source: "fixture" });
        await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [carol]);
      }
    },
    /* Switch-off only: Marco's suspension is lifted and Ingrid's centre flags cleared —
     * the case itself is deleteTestCases' own, and Tomas's and Carol's readings are
     * Connect-side states, which stand as they are. */
    async clearOnSwitchOff(db, c) {
      const { restore } = await import("../netlify/lib/domain/suspension.mjs");
      const marco = await pidOf(db, MARCO);
      if (marco) {
        const row = (await db.query(`SELECT suspended_at FROM people WHERE id = $1`, [marco])).rows[0];
        if (row && row.suspended_at) await restore(db, c.ad, marco).catch(() => {});
      }
      const ingrid = await pidOf(db, INGRID);
      if (ingrid) await db.query(`UPDATE people SET central_disabled_at = NULL, central_disabled_reason = NULL, central_disabled_by = NULL WHERE id = $1`, [ingrid]);
    },
    async live(db, c) {
      const ids = await scenarioCaseIds(db, "SC-46");
      return { liveStatus: this.status, link: ids.length ? `#/cases/${ids[0]}` : null, actAsEmail: RC_EMAIL };
    },
    async build(db, c, i) {
      // Marco must be eligible to be offered his SPILL, so his forms evidence stands
      // first, the way a real supporter's does — the rest of his record is a plain
      // activated supporter's.
      await ensureScenarioPerson(db, MARCO_FIXTURE);
      const { seedTraineeEvidence } = await import("./fixtures.mjs");
      await seedTraineeEvidence(db, { ...MARCO_FIXTURE, trainee: { complete: true } });
      await ensureScenarioSupporter(db, MARCO_FIXTURE);
      // Matching reads the filed Resource form itself, not the evidence tick — Marco's
      // stands filed, as a real supporter's does.
      const marcoId = await pidOf(db, MARCO);
      const yearNow = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      await db.query(
        `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
         SELECT 'F-FXRUIZ01R', 'resource_form', 1, $1, NULL, $2, $3, $4::jsonb, TRUE, NOW() - INTERVAL '30 days'
          WHERE NOT EXISTS (SELECT 1 FROM form_responses WHERE person_id = $2 AND form_key = 'resource_form')`,
        [yearNow, marcoId, MARCO, JSON.stringify({
          prior_experience: "I volunteered as a conversation partner in a language exchange for two years. It taught me to listen patiently and not assume what someone is trying to say.",
          resource_groups: "The campus food pantry; UHS Let's Talk; the Dean of Students office",
          availability: "Tuesday and Thursday evenings",
          notes: "",
        })]);
      await ensureScenarioSupporter(db, INGRID_FIXTURE);
      await ensureScenarioSupporter(db, CAROL_FIXTURE);
      const marco = await c.person(MARCO);
      const caseId = await cleared(db, c, { id: "SC-46" }, { address: spiller("SC-46"), message: SC46_MESSAGE }, { primary: "adjusting-to-college", secondary: "relationships" }, i);
      await offer(db, c, caseId, [MARCO]);
      const asg = await assignmentFor(db, caseId, MARCO);
      await acceptAs(db, c, asg);
      await saveDraft(db, marco, { assignmentId: asg.id, body: SC46_DRAFT });
      const { suspend } = await import("../netlify/lib/domain/suspension.mjs");
      await suspend(db, c.ad, marco.personId);
      // Ingrid: the centre's disable, applied the way the signed instruction applies it
      // (central-disable.mjs) — the flags, the reason, and access ended. The signed
      // instruction itself cannot exist for a fictional person; the record it leaves
      // behind is identical.
      const ingrid = await pidOf(db, INGRID);
      await db.query(
        `UPDATE people SET central_disabled_at = NOW(), central_disabled_reason = 'safety', central_disabled_by = 'Support Badgers, Inc. platform safety', intranet_active = FALSE WHERE id = $1`,
        [ingrid]);
      const { endAccess } = await import("../netlify/lib/people.mjs");
      await endAccess(db, ingrid, { reason: "central_disable" });
      // Tomas: the lifting state, a record Connect created and later switched off — the
      // change recorded, the notice not yet sent. His subject is deliberately not a
      // fixture subject: no fixture load may ever claim or convert this record.
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      if (!(await pidOf(db, TOMAS))) {
        await db.query(
          `INSERT INTO people (email, name, preferred_name, pronouns, account_kind, intranet_subject, intranet_active, connect_active, suspension_changed_at, suspension_sent_at)
           VALUES ($1, 'Tomas Herrera', 'Tomas', 'he/him', 'intranet', 'sub_sc46_herrera', FALSE, FALSE, NOW(), NULL)`,
          [TOMAS]);
      }
      const tomas = await pidOf(db, TOMAS);
      if (tomas) {
        await db.query(`INSERT INTO supporters (person_id, ssid, activated_at) VALUES ($1, '#9023', '2025-09-01T15:00:00Z') ON CONFLICT DO NOTHING`, [tomas]);
        await db.query(`INSERT INTO supporter_years (person_id, program_year, participation, annual_status, availability, activated_at) VALUES ($1, $2, 'Returning', 'Active', 'Available', NOW()) ON CONFLICT DO NOTHING`, [tomas, year]);
      }
      // Carol: removed on Connect — the feed's own assertion writes the reading.
      const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
      const carol = await pidOf(db, CAROL);
      await applyIntranetPerson(db, { ...CAROL_FIXTURE, active: false, removedFromSpill: true, profileVersion: "fixture" }, { source: "fixture" });
      await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [carol]);
    },
  },
  {
    id: "SC-47", name: "Leadership: the other half", workflow: "People and pipeline", kind: "applications",
    viewAs: ["Operations Coordinator"], urgency: "—", status: "active",
    verifies: "Six leadership records show the pipeline from a saved draft to an activated appointment. Kit Almeida (supporter ID 9025) has an application resting as a draft. Ruth Osei (9026) was declined, with the panel's reason on her record. Ben Kowalski (9027) withdrew his own application. Ana Beltran (9028) recorded interest only. Chris Yamada (9029) was appointed and carried all the way through. Pat Sullivan (9030) is confirmed, with onboarding assigned and incomplete. Steps: 1. Open Leadership Applications from the menu. Find each of the six by name and read the state on each record. 2. Open Chris Yamada's record. Connect confirmed him, his onboarding is complete, and he stands activated. His activation email stands in the Test Mailbox on Operations, then Development. 3. Open Blake O'Neill's application, from scenario SC-32. Two panel review notes stand on it. Reset: press Reset scenario on this row and confirm. The six records return at their states.",
    async seeded(db) {
      const appOf = async (email) => {
        const p = await pidOf(db, email);
        if (!p) return null;
        return (await db.query(`SELECT id, status, appointment_id FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [p])).rows[0] || null;
      };
      const kit = await appOf(KIT), ruth = await appOf(RUTH_O), ben = await appOf(BEN), chris = await appOf(CHRIS), pat = await appOf(PAT);
      if (!kit || kit.status !== "draft" || !ruth || ruth.status !== "declined" || !ben || ben.status !== "withdrawn"
        || !chris || chris.status !== "appointed" || !pat || pat.status !== "appointed") return false;
      const ana = await pidOf(db, ANA);
      const interest = ana ? (await db.query(`SELECT COUNT(*)::int AS n FROM leadership_interest WHERE person_id = $1`, [ana])).rows[0] : { n: 0 };
      if (!interest.n) return false;
      const apptOf = async (app) => app && app.appointment_id
        ? (await db.query(`SELECT sync_status, activated_at, onboarding_assigned_at FROM leadership_appointments WHERE id = $1`, [app.appointment_id])).rows[0] : null;
      const ca = await apptOf(chris), pa = await apptOf(pat);
      if (!ca || ca.sync_status !== "confirmed" || !ca.activated_at || !ca.onboarding_assigned_at) return false;
      if (!pa || pa.sync_status !== "confirmed" || pa.activated_at || !pa.onboarding_assigned_at) return false;
      const chrisReqs = (await db.query(`SELECT completed_at FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [chris.appointment_id])).rows;
      if (chrisReqs.length !== 2 || chrisReqs.some((r) => !r.completed_at)) return false;
      const patReqs = (await db.query(`SELECT completed_at FROM leadership_onboarding_requirements WHERE appointment_id = $1`, [pat.appointment_id])).rows;
      if (!patReqs.length || patReqs.every((r) => r.completed_at)) return false;
      const blake = await appOf(BLAKE);
      if (!blake) return false;
      const notes = (await db.query(`SELECT COUNT(*)::int AS n FROM leadership_application_events WHERE application_id = $1 AND kind = 'note' AND details->>'note' IN ($2, $3)`, [blake.id, SC47_NOTE_1, SC47_NOTE_2])).rows[0];
      return notes.n === 2;
    },
    async clear(db) {
      const people = [KIT, RUTH_O, BEN, ANA, CHRIS, PAT];
      const apps = (await db.query(
        `SELECT a.id, a.appointment_id FROM leadership_applications a JOIN people p ON p.id = a.person_id WHERE lower(p.email) = ANY($1)`,
        [people])).rows;
      const appts = apps.map((a) => a.appointment_id).filter(Boolean);
      if (apps.length) await db.query(`UPDATE leadership_applications SET appointment_id = NULL WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      if (appts.length) {
        await db.query(`DELETE FROM leadership_sync_queue WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_onboarding_requirements WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_appointments WHERE id = ANY($1::uuid[])`, [appts]);
      }
      if (apps.length) await db.query(`DELETE FROM leadership_applications WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      const personIds = [];
      for (const e of people) { const p = await pidOf(db, e); if (p) personIds.push(p); }
      if (personIds.length) await db.query(`DELETE FROM leadership_interest WHERE person_id = ANY($1::uuid[])`, [personIds]);
      const blake = await pidOf(db, BLAKE);
      if (blake) {
        await db.query(`DELETE FROM leadership_application_events WHERE kind = 'note' AND details->>'note' IN ($1, $2) AND application_id IN (SELECT id FROM leadership_applications WHERE person_id = $3)`, [SC47_NOTE_1, SC47_NOTE_2, blake]);
      }
      // Chris's coordinator label came from this scenario's appointment: the feed's
      // assertion with his supporter-only labels takes it back, and the confirmation
      // the feed can no longer stand behind is revoked with it.
      const chris = await pidOf(db, CHRIS);
      if (chris) {
        const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
        await applyIntranetPerson(db, { ...CHRIS_FIXTURE, active: true, profileVersion: "fixture" }, { source: "fixture" });
        await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [chris]);
        const pat = await pidOf(db, PAT);
        if (pat) {
          await applyIntranetPerson(db, { ...PAT_FIXTURE, active: true, profileVersion: "fixture" }, { source: "fixture" });
          await db.query(`UPDATE people SET account_kind = 'fixture' WHERE id = $1`, [pat]);
        }
      }
    },
    /* Switch-off only: the seeded-only form, as SC-32's — each application matched by
     * its person, its seeded resting status and its seeded 'why', the notes by their
     * text, and the two coordinator labels removed by direct write (a feed assertion
     * here would switch the people back on under switch-off's own feet). */
    async clearOnSwitchOff(db) {
      const want = [
        [KIT, "draft", SC47_DRAFT_ANSWERS.why],
        [RUTH_O, "declined", SC47_ANSWERS.ruth.why],
        [BEN, "withdrawn", SC47_ANSWERS.ben.why],
        [CHRIS, "appointed", SC47_ANSWERS.chris.why],
        [PAT, "appointed", SC47_ANSWERS.pat.why],
      ];
      const apps = [];
      for (const [email, status, why] of want) {
        const rows = (await db.query(
          `SELECT a.id, a.appointment_id FROM leadership_applications a JOIN people p ON p.id = a.person_id
            WHERE lower(p.email) = $1 AND a.position = 'coordinator' AND a.status = $2 AND a.answers->>'why' = $3`,
          [email, status, why])).rows;
        apps.push(...rows);
      }
      const appts = apps.map((a) => a.appointment_id).filter(Boolean);
      if (apps.length) await db.query(`UPDATE leadership_applications SET appointment_id = NULL WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      if (appts.length) {
        await db.query(`DELETE FROM leadership_sync_queue WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_onboarding_requirements WHERE appointment_id = ANY($1::uuid[])`, [appts]);
        await db.query(`DELETE FROM leadership_appointments WHERE id = ANY($1::uuid[])`, [appts]);
      }
      if (apps.length) await db.query(`DELETE FROM leadership_applications WHERE id = ANY($1::uuid[])`, [apps.map((a) => a.id)]);
      const ana = await pidOf(db, ANA);
      if (ana) await db.query(`DELETE FROM leadership_interest WHERE person_id = $1`, [ana]);
      const blake = await pidOf(db, BLAKE);
      if (blake) {
        await db.query(`DELETE FROM leadership_application_events WHERE kind = 'note' AND details->>'note' IN ($1, $2) AND application_id IN (SELECT id FROM leadership_applications WHERE person_id = $3)`, [SC47_NOTE_1, SC47_NOTE_2, blake]);
      }
      for (const [email, label] of [[CHRIS, "SPILL Membership Coordinator"], [PAT, "SPILL Operations Coordinator"]]) {
        const p = await pidOf(db, email);
        if (!p) continue;
        const row = (await db.query(`SELECT intranet_roles FROM people WHERE id = $1`, [p])).rows[0];
        const roles = (row && row.intranet_roles) || [];
        if (roles.includes(label)) {
          await db.query(`UPDATE people SET intranet_roles = $2 WHERE id = $1`, [p, roles.filter((r) => r !== label)]);
        }
      }
    },
    async live(db, c) {
      const adv = await import("../netlify/lib/domain/advancement.mjs");
      const chris = await pidOf(db, CHRIS);
      const row = chris ? (await db.query(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [chris])).rows[0] : null;
      if (!row) return { liveStatus: this.status, link: null, actAsEmail: TAYLOR };
      const appt = row.appointment_id
        ? (await db.query(`SELECT * FROM leadership_appointments WHERE id = $1`, [row.appointment_id])).rows[0] || null : null;
      return { liveStatus: adv.stageOf(row, appt), link: `#/advancement/review/coordinator/${row.id}`, actAsEmail: TAYLOR };
    },
    async build(db, c, i) {
      const adv = await import("../netlify/lib/domain/advancement.mjs");
      const onb = await import("../netlify/lib/domain/advancement-onboarding.mjs");
      const sync = await import("../netlify/lib/domain/advancement-sync.mjs");
      const taylor = await c.person(TAYLOR);
      for (const fx of [KIT_FIXTURE, RUTH_O_FIXTURE, BEN_FIXTURE, ANA_FIXTURE, CHRIS_FIXTURE, PAT_FIXTURE]) {
        await ensureScenarioSupporter(db, fx);
      }
      const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF").toString("base64");
      const apply = async (fx, answers) => {
        const p = await c.person(fx.email);
        const app = await adv.startApplication(db, p.personId, p.personId, "coordinator");
        const files = {};
        for (const q of ["resume", "cover_letter"]) {
          const up = await adv.saveApplicationUpload(db, app, { questionId: q, name: `${q}.pdf`, dataBase64: PDF });
          files[q] = up.id;
        }
        const submitted = await adv.submitApplication(db, p.personId, app, { ...answers, ...files });
        return { p, app: submitted };
      };
      const move = async (app, to, note = "") => {
        const fresh = await adv.applicationById(db, app.id);
        return adv.moveApplication(db, taylor.personId, fresh, to, note);
      };
      // Kit: a draft, started and left.
      const kit = await c.person(KIT);
      const kitApp = await adv.startApplication(db, kit.personId, kit.personId, "coordinator");
      await adv.saveDraftAnswers(db, kit.personId, kitApp, SC47_DRAFT_ANSWERS);
      // Ruth: reviewed, then declined, the panel's reason recorded with the move.
      const ruth = await apply(RUTH_O_FIXTURE, SC47_ANSWERS.ruth);
      await move(ruth.app, "under_review");
      await move(ruth.app, "declined", "Not recommended this round. The panel identified concerns about availability around Sunday and Tuesday shifts and the sample review relied on rewriting rather than giving feedback. Encourage Ruth to reapply after gaining more review experience.");
      // Ben: submitted, then withdrawn by Ben himself.
      const ben = await apply(BEN_FIXTURE, SC47_ANSWERS.ben);
      await adv.withdrawApplication(db, ben.p.personId, await adv.applicationById(db, ben.app.id));
      // Ana: interest, and nothing more.
      const ana = await c.person(ANA);
      await adv.expressInterest(db, ana.personId, ana.personId, "coordinator");
      // Two review notes on Blake's under-review application (SC-32's record).
      const blake = await c.person(BLAKE);
      const blakeApp = (await db.query(`SELECT * FROM leadership_applications WHERE person_id = $1 AND position = 'coordinator' ORDER BY created_at DESC LIMIT 1`, [blake.personId])).rows[0];
      if (blakeApp) {
        await adv.addReviewNote(db, taylor.personId, blakeApp, SC47_NOTE_1);
        await adv.addReviewNote(db, c.ad.personId, blakeApp, SC47_NOTE_2);
      }
      // Chris and Pat: appointed, and their appointments carried through the Connect
      // sync by hand — the send and the read-back are given the answers Connect would
      // give for these two appointments, and every other pending row (SC-32's among
      // them) is held out of the pass and restored to the moment it was found.
      const carry = async (fx, answers, roles) => {
        const { p, app } = await apply(fx, answers);
        await move(app, "under_review");
        await move(app, "recommended");
        await move(app, "approved");
        const fresh = await adv.applicationById(db, app.id);
        await adv.confirmAppointment(db, { id: taylor.personId }, fresh, {
          roles, effectiveDate: "2027-01-05",
          authority: { body: "Board of Directors", date: "2026-11-20", ref: "Fictional appointment for testing" },
        });
        const withAppt = await adv.applicationById(db, app.id);
        return { p, app: withAppt, appointmentId: withAppt.appointment_id };
      };
      const chrisC = await carry(CHRIS_FIXTURE, SC47_ANSWERS.chris, ["SPILL Membership Coordinator"]);
      const patC = await carry(PAT_FIXTURE, SC47_ANSWERS.pat, ["SPILL Operations Coordinator"]);
      const held = (await db.query(
        `UPDATE leadership_sync_queue SET next_attempt_at = NOW() + INTERVAL '1 day'
         WHERE status = 'pending' AND appointment_id <> ALL($1::uuid[]) RETURNING id, next_attempt_at`,
        [[chrisC.appointmentId, patC.appointmentId]])).rows;
      try {
        await sync.pushAppointments(db, {
          send: async () => ({ results: [
            { ref: chrisC.appointmentId, outcome: "applied" },
            { ref: patC.appointmentId, outcome: "applied" },
          ] }),
          status: async (subjects) => {
            const out = [];
            for (const s of subjects) {
              const row = (await db.query(`SELECT payload FROM leadership_sync_queue WHERE subject = $1 ORDER BY created_at DESC LIMIT 1`, [s])).rows[0];
              const want = row && row.payload && Array.isArray(row.payload.updates) ? row.payload.updates[0] : null;
              if (want) out.push({ sub: s, appointment: want.appointment || {} });
            }
            return out;
          },
        });
      } finally {
        for (const h of held) {
          await db.query(`UPDATE leadership_sync_queue SET next_attempt_at = $2 WHERE id = $1`, [h.id, h.next_attempt_at]);
        }
      }
      // The appointments land on the two records the way the Connect feed lands them.
      const { applyIntranetPerson } = await import("../netlify/lib/people.mjs");
      await applyIntranetPerson(db, { ...CHRIS_FIXTURE, spillRoles: ["SPILL Student Supporter", "SPILL Membership Coordinator"], active: true, profileVersion: "fixture" }, { source: "fixture" });
      await db.query(`UPDATE people SET account_kind = 'fixture' WHERE lower(email) = $1`, [CHRIS]);
      await db.query(`UPDATE role_confirmations SET status = 'confirmed', decided_by = $2, decided_at = NOW() WHERE person_id = $1 AND role = 'membership_coordinator' AND status = 'pending'`,
        [chrisC.p.personId, c.ad.personId]);
      await applyIntranetPerson(db, { ...PAT_FIXTURE, spillRoles: ["SPILL Student Supporter", "SPILL Operations Coordinator"], active: true, profileVersion: "fixture" }, { source: "fixture" });
      await db.query(`UPDATE people SET account_kind = 'fixture' WHERE lower(email) = $1`, [PAT]);
      // The pass that assigns both onboardings and activates the appointment whose
      // label and confirmation stand — Chris's. Pat's stands assigned and incomplete.
      await onb.advanceAppointments(db);
      const chrisOnb = await onb.onboardingFor(db, chrisC.appointmentId);
      for (const r of chrisOnb.requirements || []) {
        if (!r.completedAt) await onb.completeOnboardingRequirement(db, taylor.personId, chrisC.appointmentId, r.key);
      }
      await flushMail(db, {});
    },
  },
  {
    id: "SC-48", name: "Answered by email", workflow: "Matching and offers", kind: "case",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Two offers were answered by email, not in the portal. Owen Delgado (supporter ID 9035) accepted by replying to the offer email. Marta Kowalska (supporter ID 9036) declined the same way. Steps: 1. Press the scenario name in this row. The case page opens. 2. Open the Track Decisions step. Owen's offer reads Accepted and Marta's reads Declined, and both are marked as answered by email. 3. Open Mail, then Replies. Both reply emails stand filed against this case as imported. 4. Open the Offer to Supporters step. Blake O'Neill (supporter ID 9002) stands proposed as the Alternate for Marta's slot, not yet sent. Reset: press Reset scenario on this row and confirm. The two email answers and the unsent proposal return.",
    content: { address: spiller("SC-48"), message: SC48_MESSAGE },
    async build(db, c, i) {
      // Owen and Marta must be offerable, so their evidence and filed forms stand first,
      // the way Marco's do in SC-46.
      const { seedTraineeEvidence } = await import("./fixtures.mjs");
      const yearNow = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      for (const [fx, ref, resource] of [
        [OWEN_FIXTURE, "F-FXDELG01R", "I worked at my residence hall front desk for a year. I helped people find campus resources, answered questions and assisted with lockouts."],
        [MARTA_FIXTURE, "F-FXKOWA01R", "I volunteer as a translator at a community clinic twice a month. I've learned to give people time to explain what they need rather than assuming."],
      ]) {
        await ensureScenarioPerson(db, fx);
        await seedTraineeEvidence(db, { ...fx, trainee: { complete: true } });
        await ensureScenarioSupporter(db, fx);
        const pid = await pidOf(db, fx.email);
        await db.query(
          `INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, person_id, email, answers, is_test, submitted_at)
           SELECT $1, 'resource_form', 1, $2, NULL, $3, $4, $5::jsonb, TRUE, NOW() - INTERVAL '30 days'
            WHERE NOT EXISTS (SELECT 1 FROM form_responses WHERE person_id = $3 AND form_key = 'resource_form')`,
          [ref, yearNow, pid, fx.email, JSON.stringify({ prior_experience: resource, resource_groups: "UHS Let's Talk; the campus food pantry", availability: "Weekday evenings", notes: "" })]);
      }
      const caseId = await cleared(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "relationships" }, i);
      await offer(db, c, caseId, [OWEN, MARTA]);
      // The replies go through the inbound path itself: the assignment's reply token in
      // the address, authentication results that pass for the sender's domain, and the
      // decision keyword as the first line — the three things the worker checks.
      const { processInbound } = await import("../netlify/lib/domain/inbound.mjs");
      const authFor = (email) => `mx.google.com; dmarc=pass (p=REJECT) header.from=example.org; spf=pass (google.com) smtp.mailfrom=${email}`;
      const owenAsg = await assignmentFor(db, caseId, OWEN);
      const accepted = await processInbound(db, {
        gmailMessageId: "sc48-accept-owen", from: OWEN,
        to: [`spill+r${owenAsg.reply_token}@badgerspill.org`],
        subject: "Re: A SPILL supporter match for you",
        plainBody: "Accept\n\nThanks — I can take this one. I will write my response tonight.\n\nOwen",
        date: new Date(), authenticationResults: authFor(OWEN),
      }, { testOnly: true });
      if (accepted.disposition !== "imported") throw new Error(`scenario seed: SC-48 accept reply filed as ${accepted.disposition}, not imported`);
      const martaAsg = await assignmentFor(db, caseId, MARTA);
      const declined = await processInbound(db, {
        gmailMessageId: "sc48-decline-marta", from: MARTA,
        to: [`spill+r${martaAsg.reply_token}@badgerspill.org`],
        subject: "Re: A SPILL supporter match for you",
        plainBody: "Decline\n\nI am sorry — I have two exams this week and I know I would not give this the attention it deserves.\n\nMarta",
        date: new Date(), authenticationResults: authFor(MARTA),
      }, { testOnly: true });
      if (declined.disposition !== "imported") throw new Error(`scenario seed: SC-48 decline reply filed as ${declined.disposition}, not imported`);
    },
  },
  {
    id: "SC-49", name: "Replies and exceptions", workflow: "Mail and operations", kind: "inbound",
    viewAs: ["Operations Coordinator"], urgency: "—", status: "standing",
    verifies: "Inbound replies stand at every disposition a reply can reach. One message matches nothing and waits in Exceptions. One auto-reply stands Ignored. One verified delivery failure stands Imported, filed against Marta Kowalska's offer email in SC-48. One message arrived twice, and its duplicate was refused. Steps: 1. Open Mail, then Replies. Work through the dispositions: Exceptions, Ignored, and Imported. 2. In Exceptions, the unmatched message offers its resolve actions: file it against a record, or close it. 3. Find the message that arrived twice. Only one row stands for it. The duplicate made no second row. 4. Folded in: a reply about SC-07's flagged SPILL stands in Triage as flagged case mail, and leadership alone can read it. Reset: press Reset scenario on this row and confirm. The messages return at their dispositions.",
    async seeded(db) {
      const rows = (await db.query(`SELECT provider_message_id, status, classification FROM inbound_messages WHERE provider_message_id = ANY($1)`,
        [["sc49-unmatched", "sc49-autoreply", "sc49-bounce", "sc49-flagged"]])).rows;
      const by = Object.fromEntries(rows.map((r) => [r.provider_message_id, r]));
      if (!by["sc49-unmatched"] || by["sc49-unmatched"].status !== "exception" || by["sc49-unmatched"].classification !== "unmatched") return false;
      if (!by["sc49-autoreply"] || by["sc49-autoreply"].status !== "ignored" || by["sc49-autoreply"].classification !== "auto_reply") return false;
      if (!by["sc49-bounce"] || by["sc49-bounce"].status !== "imported" || by["sc49-bounce"].classification !== "bounce") return false;
      if (!by["sc49-flagged"] || by["sc49-flagged"].status !== "triage" || by["sc49-flagged"].classification !== "flagged_case_mail") return false;
      const tri = (await db.query(`SELECT COUNT(*)::int AS n FROM triage_items t JOIN inbound_messages m ON m.id = t.inbound_id WHERE m.provider_message_id = 'sc49-flagged' AND t.kind = 'flagged_case_mail' AND t.restricted`)).rows[0];
      return tri.n === 1;
    },
    async clear(db) {
      const rows = (await db.query(`SELECT id FROM inbound_messages WHERE provider_message_id = ANY($1)`,
        [["sc49-unmatched", "sc49-autoreply", "sc49-bounce", "sc49-flagged"]])).rows;
      if (!rows.length) return;
      const ids = rows.map((r) => r.id);
      await db.query(`DELETE FROM triage_items WHERE inbound_id = ANY($1)`, [ids]);
      await db.query(`DELETE FROM inbound_messages WHERE id = ANY($1)`, [ids]);
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/mail", actAsEmail: AD_EMAIL };
    },
    async build(db, c, i) {
      const { processInbound } = await import("../netlify/lib/domain/inbound.mjs");
      // Unmatched: a campus address, no token, no thread, no reference — nothing for the
      // worker to file it against, so it waits in Exceptions.
      const unmatched = {
        gmailMessageId: "sc49-unmatched", from: "jules.vermeulen@wisc.edu",
        to: ["spill@badgerspill.org"], subject: "Question about my SPILL",
        plainBody: "hi, i submitted a spill about two weeks ago but haven't heard back. just wondering if it went through? things at home have gotten worse and idk if i should submit another one or wait. thanks",
        date: new Date(), authenticationResults: "mx.google.com; dmarc=pass (p=REJECT) header.from=wisc.edu",
      };
      const first = await processInbound(db, unmatched);
      if (first.disposition !== "exception") throw new Error(`scenario seed: SC-49 unmatched filed as ${first.disposition}, not exception`);
      // The same message delivered a second time: recognised by its provider id and
      // refused as a duplicate before anything is stored.
      const second = await processInbound(db, unmatched);
      if (second.disposition !== "duplicate") throw new Error(`scenario seed: SC-49 redelivery filed as ${second.disposition}, not duplicate`);
      // An auto-reply: saved as Ignored, its body not kept.
      const auto = await processInbound(db, {
        gmailMessageId: "sc49-autoreply", from: ALEX,
        to: ["spill@badgerspill.org"], subject: "Automatic reply: out of office",
        plainBody: "I am away at a conference until Monday and will reply to messages when I am back.",
        date: new Date(), autoSubmitted: "auto-replied",
        authenticationResults: "mx.google.com; dmarc=pass (p=REJECT) header.from=example.org",
      });
      if (auto.disposition !== "ignored") throw new Error(`scenario seed: SC-49 auto-reply filed as ${auto.disposition}, not ignored`);
      // A verified delivery failure against SC-48's offer email to Marta: the daemon
      // sender, authentication that passes, and the message's own reference in the body.
      const sc48 = await scenarioCaseIds(db, "SC-48");
      const marta = await pidOf(db, MARTA);
      const offerMsg = (await db.query(`SELECT id FROM outbound_messages WHERE case_id = $1 AND recipient_ref = $2 AND kind = 'assignment_offer' ORDER BY created_at LIMIT 1`, [sc48[0], String(marta)])).rows[0];
      if (!offerMsg) throw new Error("scenario seed: SC-49 found no SC-48 offer email to bounce");
      const bounce = await processInbound(db, {
        gmailMessageId: "sc49-bounce", from: "mailer-daemon@googlemail.com",
        to: ["spill@badgerspill.org"], subject: "Delivery Status Notification (Failure)",
        plainBody: `Delivery to the following recipient failed permanently:\n\n    marta.kowalska@example.org\n\nTechnical details of permanent failure: DNS Error: address resolution of the receiving server failed.\nReference: ${offerMsg.id}`,
        date: new Date(), authenticationResults: "mx.google.com; dmarc=pass (p=REJECT) header.from=googlemail.com",
      });
      if (bounce.disposition !== "imported") throw new Error(`scenario seed: SC-49 bounce filed as ${bounce.disposition}, not imported`);
      // I-3: a reply about SC-07's flagged SPILL, answered against the confirmation
      // email the SPILLer already holds — it files as restricted triage, not case mail.
      const sc07 = await scenarioCaseIds(db, "SC-07");
      const conf = (await db.query(`SELECT rfc_message_id FROM outbound_messages WHERE case_id = $1 AND recipient_kind = 'submitter' AND status = 'sent' ORDER BY created_at LIMIT 1`, [sc07[0]])).rows[0];
      if (!conf) throw new Error("scenario seed: SC-49 found no SC-07 confirmation email to answer");
      const flagged = await processInbound(db, {
        gmailMessageId: "sc49-flagged", from: spiller("SC-07"),
        to: ["spill@badgerspill.org"], subject: "Re: Your SPILL",
        inReplyTo: conf.rfc_message_id.startsWith("<") ? conf.rfc_message_id : `<${conf.rfc_message_id}>`,
        plainBody: SC49_FLAGGED_REPLY,
        date: new Date(), authenticationResults: "mx.google.com; dmarc=pass (p=REJECT) header.from=wisc.edu",
      });
      if (flagged.disposition !== "triage") throw new Error(`scenario seed: SC-49 flagged reply filed as ${flagged.disposition}, not triage`);
    },
  },
  guided({
    id: "SC-50", name: "Link expired", workflow: "Guided states",
    viewAs: ["Response Coordinator"], urgency: "—",
    verifies: "A recipient link stops working when its days run out, and a fresh link can be asked for once a day. Nothing is seeded for this scenario. It uses SC-24's delivered email. Steps: 1. Open Operations, then Development, and find the Test Mailbox. Open SC-24's final email and follow the recipient link. The page opens. 2. Open Operations, then Settings, and set recipient.invitation_days to 0. Open the same link again. The page reads that the link has expired, and offers to send a new one. 3. Ask for a new link with SC-24's SPILLer address, fictional.spiller.sc24@wisc.edu. A fresh link is sent to the Test Mailbox. 4. Ask a second time the same day. The page gives the per-day limit message instead of sending. No seeded SPILL carries an already-expired link: a package is sent when it is seeded, so its link is fresh, and the setting is what ages it. Put back: set recipient.invitation_days back to the value it had."
  }),
  {
    id: "SC-51", name: "The uploaded file", workflow: "People and pipeline", kind: "forms",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "invited",
    verifies: "An applicant's onboarding form stands filed, with its upload, in two places. Amara Diallo is an applicant. Her form carries the Recognize, Respond, Refer completion screenshot she sent with it, through the form's own file question, the way an applicant's does. Steps: 1. Open Applicants from the menu and find Amara Diallo. The response and its file stand on her page. 2. Open the upload. The screenshot stands attached to the form. 3. Open the form responses view for the onboarding form. The same response stands there, the same filing seen from the form's side, and the file is readable in both places. Reset: press Reset scenario on this row and confirm. Amara's filed form returns.",
    async seeded(db) {
      const a = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXDIAL01' AND is_test`)).rows[0];
      if (!a) return false;
      const r = (await db.query(`SELECT id FROM form_responses WHERE applicant_id = $1 AND form_key = 'onboarding_form' AND is_test`, [a.id])).rows[0];
      if (!r) return false;
      const f = (await db.query(`SELECT COUNT(*)::int AS n FROM form_files WHERE response_id = $1 AND question_id = 'rrr'`, [r.id])).rows[0];
      return f.n === 1;
    },
    async clear(db) {
      const a = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXDIAL01' AND is_test`)).rows[0];
      if (!a) return;
      await db.query(`DELETE FROM form_files WHERE applicant_id = $1`, [a.id]);
      await db.query(`DELETE FROM form_responses WHERE applicant_id = $1`, [a.id]);
      await db.query(`DELETE FROM applicant_events WHERE applicant_id = $1`, [a.id]);
      await db.query(`DELETE FROM applicants WHERE id = $1`, [a.id]);
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      const a = (await db.query(`SELECT id, status FROM applicants WHERE ref = 'AP-FXDIAL01'`)).rows[0];
      if (!a) return { liveStatus: this.status, link: null, actAsEmail: MORGAN };
      return { liveStatus: a.status, link: `#/applicants/${a.id}`, actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const fixtures = await import("./fixtures.mjs");
      const training = await import("../netlify/lib/domain/training.mjs");
      const events = fixtures.fixtureTrainingEvents(new Date()).map(training.cleanEvent);
      const e = events[0];
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      const at = new Date(Date.now() - 5 * 86400000);
      const exists = (await db.query(`SELECT id FROM applicants WHERE ref = 'AP-FXDIAL01'`)).rows[0];
      let applicantId = exists && exists.id;
      if (!applicantId) {
        const r = await db.query(
          `INSERT INTO applicants (ref, program_year, email, name, pronouns, status, training_event_id, training_event, attendance, attended_at, decided_at, is_test, created_at, updated_at)
           VALUES ('AP-FXDIAL01',$1,$2,'Amara Diallo','she/her','invited',$3,$4,'attended',$5,$5,TRUE,$5,$5) RETURNING id`,
          [year, "amara.diallo@example.org", e.id, JSON.stringify(e), at]);
        applicantId = r.rows[0].id;
        const answers = { eligibility: true, name: "Amara Diallo", pronouns: "she/her", email: "amara.diallo@example.org", graduation: "Spring 2028",
          why: SC51_WHY, resource: SC51_RESOURCE, commitment: true, session: e.id, ai: true };
        await db.query(`INSERT INTO form_responses (response_ref, form_key, forms_version, program_year, applicant_id, email, answers, is_test, submitted_at)
                        VALUES ('F-FXDIAL01A','application',1,$1,$2,$3,$4,TRUE,$5)`, [year, applicantId, "amara.diallo@example.org", JSON.stringify(answers), at]);
        await db.query(`INSERT INTO applicant_events (applicant_id, at, kind, details) VALUES ($1,$2,'applied',$3)`, [applicantId, at, JSON.stringify({ session: e.id, fictional: true })]);
      }
      // The upload and the filing go through the form's own path: saveUpload stages the
      // file against the applicant, submitForm files the response that carries it.
      const forms = await import("../netlify/lib/domain/forms.mjs");
      const owner = forms.applicantOwner({ id: applicantId, person_id: null, email: "amara.diallo@example.org", name: "Amara Diallo", is_test: true });
      const answers = { win: true, wiscard: "482916", tshirt: "M", majors: "Psychology",
        fav_program: "Peer Support Groups", fun_fact: "I can solve a Rubik's cube in under two minutes (on a good day).",
        bio: "Second-year psychology student. New to Madison this fall! I enjoy puzzles, coffee and getting to know people.",
        instagram: "", linkedin: "" };
      /* The filing is checked against the form as published, and a published form
       * can ask for a document the built-in definition no longer carries:
       * production's published onboarding form still asks for the signed
       * agreement upload the standalone Agreement form replaced, and the seed's
       * filing stopped on it (25 November 2026). So Amara files every document
       * the published form requires — the RRR completion screenshot this
       * scenario is about, and, for any other required file question, a file of
       * a kind that question accepts, staged the same way an applicant's is. */
      const { data } = await forms.formsContent(db);
      const { effectiveForm, allQuestions, FILE_ACCEPT } = await import("../site/shared/forms.mjs");
      const def = effectiveForm("onboarding_form", data);
      for (const q of allQuestions(def)) {
        if (q.type !== "file" || !q.required || answers[q.id]) continue;
        const accepted = FILE_ACCEPT[q.accept] || [];
        const pdfOnly = accepted.includes("application/pdf") && !accepted.includes("image/png");
        const up = await forms.saveUpload(db, owner, { formKey: "onboarding_form", questionId: q.id,
          name: pdfOnly ? `${q.id}-document.pdf` : q.id === "rrr" ? "rrr-completion.png" : `${q.id}-screenshot.png`,
          dataBase64: pdfOnly ? PDF_MIN : PNG_1PX });
        answers[q.id] = up.id;
      }
      await forms.submitForm(db, owner, "onboarding_form", answers);
    },
  },
  {
    id: "SC-52", name: "Written from scratch", workflow: "Mail and operations", kind: "mail",
    viewAs: ["Associate Director"], urgency: "—", status: "standing",
    verifies: "An email template begun in one place stands published in another, and its send was opened. The template is A note before break, a custom template. Steps: 1. Open Website & Email, then Email Templates. A note before break stands published there. It began life in Mail, then Write an Email, and was saved by the send itself. 2. Open the Test Mailbox on Operations, then Development. One send of the template, sent to the supporters, stands captured there, and its copy is marked opened. Email Activity reads an open against the template, instead of an empty view. 3. Open Mail, then Write an Email, and pick the saved template. It sends again without being written twice. Reset: press Reset scenario on this row and confirm. The template and its captured send return.",
    async seeded(db) {
      const { head } = await import("../netlify/lib/content.mjs");
      const pub = await head(db, "email");
      const t = ((pub.data || {}).templates || {})["custom_a_note_before_break"];
      if (!t || t.custom !== true) return false;
      const sent = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE kind = 'custom_email' AND dedupe_key LIKE 'custom_email:sc52notebeforebreak:%' AND status = 'sent'`)).rows[0];
      if (!sent.n) return false;
      const opens = (await db.query(`SELECT COUNT(*)::int AS n FROM email_opens WHERE template_key = 'custom_a_note_before_break' AND is_test`)).rows[0];
      return opens.n === 1;
    },
    async clear(db) {
      const opens = await db.query(`DELETE FROM email_opens WHERE template_key = 'custom_a_note_before_break' AND is_test`);
      void opens;
      const out = (await db.query(`SELECT id FROM outbound_messages WHERE dedupe_key LIKE 'custom_email:sc52notebeforebreak:%'`)).rows.map((r) => r.id);
      if (out.length) {
        await db.query(`DELETE FROM test_mailbox WHERE message_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [out]);
      }
      // The template leaves the published email content the way it arrived: through the
      // editor's own draft-and-publish path, with the key's value removed.
      const content = await import("../netlify/lib/content.mjs");
      const pub = await content.head(db, "email");
      const current = ((pub.data || {}).templates || {})["custom_a_note_before_break"];
      if (current) {
        const ad = (await db.query(`SELECT id FROM people WHERE lower(email) = $1`, [AD_EMAIL])).rows[0];
        await content.saveDraft(db, "email", { "templates.custom_a_note_before_break": { value: null, base: content.digest(current) } },
          { actorId: ad ? ad.id : null, actorName: "Priya Natarajan", allOrNothing: true });
        await content.publishKeys(db, "email", ["templates.custom_a_note_before_break"], { actorId: ad ? ad.id : null, note: "Development Mode: the SC-52 custom template is removed" });
      }
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/mail", actAsEmail: AD_EMAIL };
    },
    async build(db, c, i) {
      const { sendCustom } = await import("../netlify/lib/mail/custom.mjs");
      const sent = await sendCustom(db, c.ad, {
        audience: "supporters", batch: "sc52notebeforebreak",
        create: {
          name: "A note before break",
          subject: "A short note before the break",
          heading: "Thank you — and one small change",
          body: "Hi everyone,\n\nThank you for all the time you've put into supporting students this semester. We really appreciate it.\n\nA quick update for next term: offer deadlines will be listed in Central Time in the email as well as in the portal. No action is needed.\n\nHope you have a restful break!",
        },
      }, { testing: true });
      if (!sent.template || sent.template.key !== "custom_a_note_before_break") throw new Error(`scenario seed: SC-52 template key is ${sent.template && sent.template.key}, not custom_a_note_before_break`);
      await flushMail(db, {});
      // An open, as an open leaves it: one row against the template, test-marked. Opens
      // arrive through a signed tracking picture, so the row is the seedable part.
      await db.query(`INSERT INTO email_opens (code, template_key, is_test, day, fetches) VALUES ('sc52opencodesc52opencodesc52open', 'custom_a_note_before_break', TRUE, (NOW() AT TIME ZONE 'UTC')::date, 2)
                      ON CONFLICT (code) DO NOTHING`);
    },
  },
  guided({
    id: "SC-53", name: "The one real copy", workflow: "Guided states",
    viewAs: ["Operations Coordinator"], urgency: "—",
    verifies: "Copies of real sends go to a real inbox only in an isolated test environment, never on the live site. Nothing is seeded for this scenario. Steps: 1. Open Operations, then Settings, and find testing.mail_copies_to. On the live site it stands blank, and no external copies are sent while it is blank. 2. In an isolated test environment only: set testing.mail_copies_to to an approved address you control. 3. Send a fictional test email. SC-52's template is suitable. 4. Check the copy in that inbox. It carries the [Development] subject prefix, the development-copy banner, the intended recipient label, and the actual destination. Put back: clear testing.mail_copies_to in the same setting, and confirm the setting stands blank."
  }),
  {
    id: "SC-54", name: "Half told", workflow: "Mail and operations", kind: "mail",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "standing",
    verifies: "A portal-update email reached only half its room before the send stopped. Half of this year's active supporters already hold it in the Test Mailbox, and half do not. Steps: 1. Open Operations, then Development, and find the Test Mailbox. Find the portal-update email. 2. Check it against this year's active supporters. The Membership summary counts both sides, and a portal-update send from here goes only to the half still waiting. 3. Folded in (E-5): one applications digest stands captured in the Test Mailbox, addressed to Cleo Marchetti, who holds the Membership Coordinator label. The morning digest counts real applications only, so its copy here is queued the way the morning send queues it. Reset: press Reset scenario on this row and confirm. The mailbox returns with the half-sent email and the digest in place.",
    async seeded(db) {
      const membership = await import("../netlify/lib/domain/membership.mjs");
      const s = await membership.portalUpdateSummary(db, { testing: true });
      if (!(s.told > 0 && s.open - s.told > 0)) return false;
      const d = (await db.query(`SELECT COUNT(*)::int AS n FROM outbound_messages WHERE dedupe_key = 'scenario-sc-54:digest' AND status = 'sent'`)).rows[0];
      return d.n === 1;
    },
    async clear(db) {
      const out = (await db.query(`SELECT id FROM outbound_messages WHERE kind = 'portal_update' OR dedupe_key = 'scenario-sc-54:digest'`)).rows.map((r) => r.id);
      if (out.length) {
        await db.query(`DELETE FROM test_mailbox WHERE message_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM outbound_attempts WHERE message_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM inbound_messages WHERE outbound_id = ANY($1)`, [out]);
        await db.query(`DELETE FROM outbound_messages WHERE id = ANY($1)`, [out]);
      }
      const cleo = await pidOf(db, CLEO);
      if (cleo) {
        await db.query(`DELETE FROM role_confirmations WHERE person_id = $1`, [cleo]);
        await db.query(`DELETE FROM policy_acceptances WHERE person_id = $1`, [cleo]);
        await db.query(`DELETE FROM people WHERE id = $1 AND account_kind = 'fixture'`, [cleo]);
      }
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/mail", actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      await ensureScenarioPerson(db, CLEO_FIXTURE);
      const { siteOrigin } = await import("../netlify/lib/testing-flag.mjs");
      const origin = await siteOrigin(db);
      const year = (await db.query(`SELECT label FROM program_years WHERE is_current`)).rows[0].label;
      // The audience the send itself reads (its own query, testing form): this year's
      // Active supporters, not removed, not suspended, switched on.
      const audience = (await db.query(
        `SELECT p.id, p.preferred_name, p.name, p.account_kind FROM people p
           JOIN supporter_years y ON y.person_id = p.id AND y.program_year = $1 AND y.annual_status = 'Active'
          WHERE NOT p.removed_from_spill AND p.intranet_active AND p.suspended_at IS NULL
            AND p.account_kind IN ('intranet','fixture') ORDER BY p.name`, [year])).rows;
      // Every other supporter is told, through the queue with the send's own dedupe
      // key — the told marker the summary counts. The rest are left untold on purpose:
      // that is the state the scenario exists to show, and a portal-update send a
      // reviewer runs from here queues only the remainder. (The send itself is not run
      // in the build — running it would tell everyone and unmake the scenario.)
      for (let k = 0; k < audience.length; k += 2) {
        const p = audience[k];
        await enqueue(db, { kind: "portal_update", dedupeKey: `portal_update:${p.id}`, recipient: { kind: "person", ref: p.id },
          isTest: p.account_kind === "fixture", createdBy: c.ad.personId,
          vars: { first_name: (p.preferred_name || p.name || "").split(" ")[0], program_year: year, portal_link: `${origin}/portal/` } });
      }
      // E-5: the morning digest, queued the way the morning send queues it — its kind,
      // a coordinator recipient, the counts as variables — to the coordinator the test
      // world has. dailyDigest itself counts only real applicants, so it never fires here.
      const cleo = await pidOf(db, CLEO);
      await enqueue(db, { kind: "applications_digest", dedupeKey: "scenario-sc-54:digest", recipient: { kind: "person", ref: cleo },
        vars: { new_count: "3", waiting_count: "1", applicants_link: `${origin}/portal/#/applicants` }, isTest: true, createdBy: c.ad.personId });
      await flushMail(db, {});
    },
  },
  guided({
    id: "SC-55", name: "What the workbook sees", workflow: "Guided states",
    viewAs: ["Operations Coordinator"], urgency: "—",
    verifies: "Workbook pulls bring real rows only, however much of the test library is loaded. Nothing here is seeded: the exclusions are the state. Steps: 1. In the Membership workbook, run the report pull for each topic in turn: SPILLs, Assignments, Supporters, Membership, Practice, Replies, Applicants, and one form topic, the Resource form. 2. Read what each pull brings. Every pull brings real rows only: no test SPILL, no fictional supporter, no test reply, and no test applicant stands in any of them, and the form topics carry only responses that are not test responses. 3. Open Operations, then Health, then Workbook Reports. It shows the rows touched and waiting before a pull, and the cursor after it. Acknowledging the pull clears the waiting rows. 4. An acknowledgement carrying errors leaves the rows it names waiting. Put a wrong value in one cell of a pulled sheet, save, and pull again: the row is held back and named. Nothing to put back."
  }),
  guided({
    id: "SC-56", name: "Roster import", workflow: "Guided states",
    viewAs: ["Membership Coordinator"], urgency: "—",
    verifies: "A roster file import reads one row of every outcome: add, update, same, grandfathered, restored, and skipped. The file is roster-import-preview.csv. It sits in the SPILL project folder, in ops. Nothing is imported by this entry: the import is your click, and it is safe to try, because every person it touches is fictional. Steps: 1. Open Membership, then Roster, and choose the file. Match its columns: Name, Email, SSID, Status, Availability, Participation. 2. Read the preview row by row. Petra Nilsen is new: Add, with a supporter ID issued for her and her requirements grandfathered, as any new Active supporter's are. 3. Felix Wagner is an Update, and a new supporter ID is issued for him: he holds none, and his evidence is complete, so nothing else moves. Greta Lindholm reads Same: SPILL already holds her year as Renewal Required, and a decision SPILL holds is never overwritten by an upload. 4. Jamie Okafor is grandfathered in full: he holds an ID and no requirement has evidence, so every requirement is recorded as met. Marta Kowalska is grandfathered for the rest: only her Practice is outstanding. Carol Whitaker, who was removed, is restored. 5. The last row, a wisc.edu address, is Skipped: in testing, only fictional addresses are taken. Put back: nothing. The preview alone changes nothing, and an import can be left unconfirmed."
  }),
  guided({
    id: "SC-57", name: "Publish and roll back", workflow: "Guided states",
    viewAs: ["Operations Coordinator"], urgency: "—",
    verifies: "Website wording publishes straight to live, and the version history is the way back. There is no draft to seed: since the publish-only ruling, a change is either live or it was never saved, and nothing can wait in draft. Steps: 1. Open Website & Email and open the Site scope. Change one line of wording and press Publish. The change is live at once, and the version history gains a version carrying your note and your name. 2. Open the history and roll back to the version before yours. The wording leaves, and the rollback itself stands in the history as a new version: no version is ever overwritten. 3. Folded in (S-2): in the Forms scope, a publish meets items that no longer belong. A stray setting, left behind by a question that was removed, is dropped with a warning that names it. A change that would lose answers people already entered is refused, with the question named. Provoke the refusal by hand: in the Forms scope, remove a question that a filed form already uses, and publish. The publish refuses and names the question. Nothing to put back beyond the rollback in step 2."
  }),
  guided({
    id: "SC-58", name: "Settings that change the furniture", workflow: "Guided states",
    viewAs: ["Operations Coordinator"], urgency: "—",
    verifies: "Five settings are flipped one at a time, read against the scenario each one changes, and flipped back. All five live in Operations, then Settings. Steps: 1. Turn questions.enabled off. SC-21's question thread takes no new question. Questions already asked can still be answered. 2. Turn feedback.enabled off. SC-24's recipient page loses its rating and testimonial form. 3. Turn applications.digest off. The morning applications email stops. SC-54's captured digest is what it looks like when it runs. 4. Set completion.rule to Manual. A SPILL sent from here no longer closes when the mail service accepts the final email. It waits for a coordinator to close it. 5. Read site.explore_page in its three states. On replaces Resources in the public navigation with Explore. Hidden keeps the page at /explore/ with no link to it. Off makes the page unavailable. Folded in (P-2): the Resources snapshot's age state cannot be shown in testing. The snapshot is fetched when the library loads, so it always reads fresh against resources.max_age_days (14 days unless changed). The stale reading appears only when a real snapshot goes unfetched past that age, and no setting makes a fresh snapshot old. Put back: every setting returns to the value it had before its flip."
  }),
  {
    id: "SC-59", name: "Alumni, last year", workflow: "People and pipeline", kind: "alumni",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "standing",
    verifies: "Five alumni rows stand on both alumni lists, and one alumnus is hidden from the public page only. The rows are for the year that has ended: Maren Solberg, Deshawn Price, Anouk Verhoeven, Greta Lindholm, and Silas Berg. Steps: 1. Open Membership, then Alumni. The five uploaded rows stand there. Silas Berg's row is marked hidden. 2. Open the public Alumni page. Four names stand. Silas Berg is not there, while Membership still shows him, marked. 3. Read Greta Lindholm's row on both lists. Her name is also SPILL's own record of her for that year, and the uploaded row wins: she reads with her uploaded role, Membership Coordinator. 4. One sign-up stands in Membership, then Alumni: Maren Solberg, asking for alumni news. Reset: press Reset scenario on this row and confirm. The five rows and the sign-up return.",
    async seeded(db) {
      const rows = (await db.query(`SELECT name, hidden FROM alumni WHERE is_test`)).rows;
      if (rows.length !== 5 || rows.filter((r) => r.hidden).length !== 1) return false;
      const alumni = await import("../netlify/lib/domain/alumni.mjs");
      const view = await alumni.staffView(db, { testing: true });
      const ended = alumni.currentStartYear() - 1;
      const greta = view.people.find((p) => p.name === "Greta Lindholm" && p.year === ended);
      if (!greta || greta.kind !== "alumni" || greta.role !== "Membership Coordinator") return false;
      return view.signups.length === 1;
    },
    async clear(db) {
      await db.query(`DELETE FROM alumni WHERE is_test`);
      await db.query(`DELETE FROM alumni_signups WHERE is_test`);
    },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/membership?tab=alumni", actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      const alumni = await import("../netlify/lib/domain/alumni.mjs");
      const ended = alumni.currentStartYear() - 1;
      const rows = [
        { name: "Maren Solberg", role: "Student Supporter", year: ended },
        { name: "Deshawn Price", role: "Response Coordinator", year: ended },
        { name: "Anouk Verhoeven", role: "Student Supporter", year: ended },
        { name: "Greta Lindholm", role: "Membership Coordinator", year: ended },
        { name: "Silas Berg", role: "Student Supporter", year: ended },
      ];
      // The upload goes the way an upload goes: preview first, then the import of
      // exactly what the preview showed, under its hash.
      const p = await alumni.preview(db, rows, { testing: true });
      await alumni.importAlumni(db, c.ad, { rows, hash: p.hash, testing: true });
      const silas = (await db.query(`SELECT id FROM alumni WHERE name = 'Silas Berg' AND is_test`)).rows[0];
      await alumni.setHidden(db, c.ad, { kind: "alumni", id: silas.id, hidden: true });
      await alumni.signup(db, { name: "Maren Solberg", email: "maren.solberg@example.org", years: String(ended) }, { testing: true });
    },
  },
  {
    id: "SC-60", name: "Bug reports", workflow: "Mail and operations", kind: "bugs",
    viewAs: ["Operations Coordinator"], urgency: "—", status: "standing",
    verifies: "Three bug reports stand in three states. One stands Open: the mailbox losing a reader's place. One stands Fixed: a response draft saved twice on a slow connection. One stands Dismissed: a countdown that was the reporter's own laptop clock. Steps: 1. Open Operations, then Bugs. The three reports stand with their states. 2. Open each report and read what was reported and what stands as its outcome. Each was filed the way reports are filed, from the portal, by the fictional person named on it. Reset: press Reset scenario on this row and confirm. The three reports return at their states.",
    async seeded(db) {
      const rows = (await db.query(`SELECT words, status FROM bug_reports WHERE words = ANY($1)`, [[SC60_OPEN, SC60_FIXED, SC60_DISMISSED]])).rows;
      if (rows.length !== 3) return false;
      const by = Object.fromEntries(rows.map((r) => [r.words, r.status]));
      return by[SC60_OPEN] === "open" && by[SC60_FIXED] === "fixed" && by[SC60_DISMISSED] === "dismissed";
    },
    async clear(db) {
      await db.query(`DELETE FROM bug_reports WHERE words = ANY($1)`, [[SC60_OPEN, SC60_FIXED, SC60_DISMISSED]]);
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/ops/bugs", actAsEmail: AD_EMAIL };
    },
    async build(db, c, i) {
      const bugs = await import("../netlify/lib/bugs.mjs");
      await bugs.recordBug(db, { source: "portal", personId: (await c.person(ALEX)).personId, page: "#/mail", words: SC60_OPEN });
      const fixed = await bugs.recordBug(db, { source: "portal", personId: (await c.person(DANA)).personId, page: "#/cases", words: SC60_FIXED });
      await bugs.setBugStatus(db, { id: fixed.id, status: "fixed", actorId: c.ad.personId });
      const dismissed = await bugs.recordBug(db, { source: "portal", personId: (await c.person(MORGAN)).personId, page: "#/membership", words: SC60_DISMISSED });
      await bugs.setBugStatus(db, { id: dismissed.id, status: "dismissed", actorId: c.ad.personId });
    },
  },
  {
    id: "SC-61", name: "Recruitment", workflow: "People and pipeline", kind: "recruitment",
    viewAs: ["Membership Coordinator"], urgency: "—", status: "standing",
    verifies: "The recruitment queue holds a waiting request, a handled request, an unsent campaign, and an approval that was never given. Steps: 1. Open Membership, then Recruitment. 2. One contact request waits, unhandled: a sophomore asking how people join. 3. One group request stands handled: a school counseling office asking for a classroom visit, marked handled by the Associate Director. 4. One campaign stands as a draft, written and not sent. The automation approval stands unapproved: the fingerprint of the current email, theme, and contact settings has never been approved, so no automatic recruitment email can go until it is. Reset: press Reset scenario on this row and confirm. The four items return as loaded.",
    async seeded(db) {
      const reqs = (await db.query(`SELECT status FROM recruitment_requests WHERE is_test`)).rows;
      if (reqs.length !== 2 || reqs.filter((r) => r.status === "open").length !== 1 || reqs.filter((r) => r.status === "done").length !== 1) return false;
      const camps = (await db.query(`SELECT status FROM recruitment_campaigns WHERE is_test`)).rows;
      if (camps.length !== 1 || camps[0].status !== "draft") return false;
      const rec = await import("../netlify/lib/domain/recruitment.mjs");
      return (await rec.automationReady(db)) === false;
    },
    async clear(db) {
      await db.query(`DELETE FROM recruitment_requests WHERE is_test`);
      await db.query(`DELETE FROM recruitment_campaigns WHERE is_test`);
    },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/membership?tab=recruitment", actAsEmail: MORGAN };
    },
    async build(db, c, i) {
      // The two requests stand the way submissions leave them (the submit path itself
      // is closed while recruitment is off, and turning it on to seed would leave the
      // switch moved); the handled one is then handled through the queue's own action.
      await db.query(
        `INSERT INTO recruitment_requests (kind, name, email, organization, purpose, message, is_test, command_id, body_hash, status, contact_modes)
         VALUES ('question', 'Jess Marlowe', 'jess.marlowe@example.org', '', '', $1, TRUE, '11111111-2222-4333-8444-555555555501', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'open', '{}')`,
        ["hi! i've seen your table in the SAC a few times and was wondering how to become a supporter. i'm a sophomore and haven't done anything like this before but i'm interested. is there training? i'm usually free on weekday evenings."]);
      const r2 = (await db.query(
        `INSERT INTO recruitment_requests (kind, name, email, organization, purpose, message, is_test, command_id, body_hash, status, contact_modes)
         VALUES ('group', 'Marcus Webb', 'marcus.webb@example.org', 'West High School counseling office', 'program', $1, TRUE, '11111111-2222-4333-8444-555555555502', '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824', 'open', '{}') RETURNING id, version`,
        ["Hello, I teach a peer mentoring elective at our school. Would someone from your program be available to visit our class for about 20 minutes this spring to talk about peer support in college? If not, we would appreciate any materials you can share."])).rows[0];
      const rec = await import("../netlify/lib/domain/recruitment.mjs");
      await rec.markHandled(db, { id: r2.id, expectedVersion: r2.version }, c.ad.personId);
      await rec.draftCampaign(db, {
        subject: "Spring supporter training — sign-ups open",
        message: "Hi!\n\nYou asked to hear about becoming a Student Supporter. Spring training sign-ups are now open on the Get Involved page, with the first session in April. You don't need previous peer-support experience to apply.\n\nWe hope to see you there!",
        contactMode: "legacy",
      }, c.ad.personId);
    },
  },
  guided({
    id: "SC-62", name: "Identity purge, previewed", workflow: "Guided states",
    viewAs: ["Admin"], urgency: "—",
    verifies: "The identity purge is previewed on a test SPILL and never run. Identity Mappings has its own permission, held apart from the rest of Operations. Steps: 1. Open Identity Mappings from the menu. 2. Choose a completed test SPILL. SC-26's closed case is the cleanest. 3. Run the preview. It names the exact SPILLs the selection covers, which are blocked and why — a workflow still open, a leadership review still open, an email to the writer still queued — which stores would change, and how many private links and sessions would stop. 4. Read what a purge cannot do, stated on the preview: it does not erase addresses from mailboxes, from the SPILL's own words, from spreadsheet history, exports, or backups. Do not execute. Close the preview and the selection is discarded. Switching testing off removes the test SPILL itself. Executing a purge is irreversible, and it is never part of a scenario."
  }),
  {
    id: "SC-63", name: "One in, this morning", workflow: "Responses and review",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "One response came in this morning, and the case stands claimed. Charlie Nguyen (supporter ID 9003) submitted it. Jordan Rivera, the Response Coordinator, is the coordinator on the case. Alex Moreno (9001) and Gray Lindqvist (9007) are still deciding their offers. Steps: 1. Open Today. The case stands under Responses to Review, with the coordinator's name on it. 2. Press the scenario name in this row to open the case. Open the Review Responses step. Charlie's response stands ready, submitted this morning. Reset: press Reset scenario on this row and confirm. The claimed case and this morning's response return.",
    content: { address: spiller("SC-63"), message: SC63_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "loneliness-and-isolation", secondary: "relationships" }, i);
      await offer(db, c, caseId, [CHARLIE, ALEX, GRAY]);
      const charlie = await assignmentFor(db, caseId, CHARLIE);
      await acceptAs(db, c, charlie, hoursAgo(6));
      await submitAs(db, c, charlie, SC63_RESPONSE, hoursAgo(2));
      const kase = await freshCase(db, caseId);
      await setCoordinator(db, c.rc, { caseId, version: kase.version, personId: c.rc.personId });
    },
  },
  {
    id: "SC-64", name: "Three in, waiting days", workflow: "Responses and review",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Three responses came in days ago, and no coordinator has taken the case. Alex Moreno (supporter ID 9001) wrote a strong response. Blake O'Neill (9002) wrote a short, generic one. Charlie Nguyen (9003) wrote one in between. Dana Walsh (9004) and Gray Lindqvist (9007) are still deciding their offers. Steps: 1. Open Today. The case stands under Responses to Review with no coordinator's name, beside SC-18's and SC-63's SPILLs. 2. Press the scenario name in this row to open the case. Open the Review Responses step and read the three responses. 3. The SPILL has been waiting since earlier in the week. Claiming it is the coordinator action this scenario sets up. Reset: press Reset scenario on this row and confirm. The three responses and the unclaimed state return.",
    content: { address: spiller("SC-64"), message: SC64_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, { ...this.content, now: hoursAgo(96) }, { primary: "adjusting-to-college", secondary: "identity" }, i);
      await offer(db, c, caseId, [ALEX, BLAKE, CHARLIE, DANA, GRAY], { at: hoursAgo(90) });
      const alex = await assignmentFor(db, caseId, ALEX);
      await acceptAs(db, c, alex, hoursAgo(84)); await submitAs(db, c, alex, SC64_STRONG, hoursAgo(80));
      const blake = await assignmentFor(db, caseId, BLAKE);
      await acceptAs(db, c, blake, hoursAgo(83)); await submitAs(db, c, blake, SC64_WEAK, hoursAgo(76));
      const charlie = await assignmentFor(db, caseId, CHARLIE);
      await acceptAs(db, c, charlie, hoursAgo(82)); await submitAs(db, c, charlie, SC64_MID, hoursAgo(72));
    },
  },
  {
    id: "SC-65", name: "Two questions open", workflow: "Responses and review",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "Two supporters have questions open on the same SPILL at the same time. Finley Adeyemi (supporter ID 9006) asks whether asking about the SPILLer's girlfriend crosses into relationship advice. Gray Lindqvist (supporter ID 9007) asks whether a specific place can be named. The case stands claimed by the Response Coordinator. Steps: 1. Open Today. Both questions stand under Student Supporter Question, with the coordinator's name on them. 2. Press the scenario name in this row to open the case. Open the Questions thread. Both questions stand unanswered. Reset: press Reset scenario on this row and confirm. The two open questions return.",
    content: { address: spiller("SC-65"), message: SC65_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, { ...this.content, now: hoursAgo(50) }, { primary: "adjusting-to-college", secondary: "loneliness-and-isolation" }, i);
      await offer(db, c, caseId, [FINLEY, GRAY, ALEX, BLAKE, CHARLIE]);
      const finley = await assignmentFor(db, caseId, FINLEY);
      await acceptAs(db, c, finley, hoursAgo(6));
      await ask(db, await c.person(FINLEY), { assignmentId: finley.id, question: "The SPILLer says their girlfriend is upset about the internship. Is it okay to ask in my response whether they've talked with her about it directly, or does that cross into relationship advice?" });
      const gray = await assignmentFor(db, caseId, GRAY);
      await acceptAs(db, c, gray, hoursAgo(5));
      await ask(db, await c.person(GRAY), { assignmentId: gray.id, question: "Can I name a specific place in my response — like the sublet board at Union South — or should I keep places general?" });
      const kase = await freshCase(db, caseId);
      await setCoordinator(db, c.rc, { caseId, version: kase.version, personId: c.rc.personId });
    },
  },
  {
    id: "SC-66", name: "Asked before writing", workflow: "Responses and review",
    viewAs: ["Student Supporter", "Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A supporter asked a question before writing anything, on a SPILL that arrived today. Dana Walsh (supporter ID 9004) accepted the offer and asked whether she can mention her own grandfather's death. No coordinator has taken the case. Wren Nakamura (9009) and Gray Lindqvist (9007) are still deciding their offers. Steps: 1. Open Today. The question stands under Student Supporter Question, with no coordinator's name. 2. Press the scenario name in this row to open the case. Open the Questions thread. Dana's question stands open, above an empty draft. Reset: press Reset scenario on this row and confirm. The question and the fresh case return.",
    content: { address: spiller("SC-66"), message: SC66_MESSAGE },
    async build(db, c, i) {
      const caseId = await cleared(db, c, this, this.content, { primary: "family", secondary: "adjusting-to-college" }, i);
      await offer(db, c, caseId, [DANA, WREN, GRAY]);
      const dana = await assignmentFor(db, caseId, DANA);
      await acceptAs(db, c, dana);
      await ask(db, await c.person(DANA), { assignmentId: dana.id, question: "Is it okay to tell the SPILLer I went through something similar when my grandpa was dying last year, or should I keep my own experience out of it completely?" });
    },
  },
  {
    id: "SC-67", name: "Compiled, waiting days", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A compiled package has waited since earlier in the week, with no coordinator on the case. Alex Moreno (supporter ID 9001) and Charlie Nguyen (supporter ID 9003) wrote the two approved responses, and one resource stands in the package, UHS Let's Talk. Steps: 1. Open Today. The case stands under Final Responses Ready for Approval, with no coordinator's name, beside SC-22's case. 2. Press the scenario name in this row to open the case. Open the Build Response step. The compiled package stands as loaded, unsent. Reset: press Reset scenario on this row and confirm. The waiting package returns.",
    content: { address: spiller("SC-67"), message: SC67_MESSAGE },
    async build(db, c, i) {
      await toPackage(db, c, this, { ...this.content, now: hoursAgo(120) }, { primary: "loneliness-and-isolation", secondary: "adjusting-to-college",
        writers: [{ email: ALEX, response: SC67_RESP_A }, { email: CHARLIE, response: SC67_RESP_B }], resources: ["mhs-let-s-talk"] }, i);
    },
  },
  {
    id: "SC-68", name: "Compiled this morning", workflow: "Package, sending, the SPILLer's view",
    viewAs: ["Response Coordinator"], urgency: "Non-Urgent", status: "cleared",
    verifies: "A package was compiled this morning, and the case stands claimed. Charlie Nguyen (supporter ID 9003) and Dana Walsh (supporter ID 9004) wrote the two responses, and the UHS Let's Talk resource stands in the package. The Response Coordinator is the coordinator on the case. Steps: 1. Open Today. The case stands under Final Responses Ready for Approval, with the coordinator's name on it. 2. Press the scenario name in this row to open the case. Open the Build Response step. The package stands compiled today, unsent. Reset: press Reset scenario on this row and confirm. The claimed case and its package return.",
    content: { address: spiller("SC-68"), message: SC68_MESSAGE },
    async build(db, c, i) {
      const { caseId } = await toPackage(db, c, this, this.content, { primary: "adjusting-to-college", secondary: "family",
        writers: [{ email: CHARLIE, response: SC68_RESP_A }, { email: DANA, response: SC68_RESP_B }], resources: ["mhs-let-s-talk"] }, i);
      const kase = await freshCase(db, caseId);
      await setCoordinator(db, c.rc, { caseId, version: kase.version, personId: c.rc.personId });
    },
  },
  {
    id: "SC-69", name: "More mail that matches nothing", workflow: "Mail and operations", kind: "inbound",
    viewAs: ["Operations Coordinator"], urgency: "—", status: "standing",
    verifies: "Three more messages match nothing, so four unmatched items of different ages stand in Today. The three stand in Exceptions beside SC-49's one. Their subjects are did my spill go through (today), thank you (three days ago), and Question, about joining (a week ago). Steps: 1. Open Mail, then Replies, then Exceptions. The four unmatched messages stand with their ages. 2. Open one. Its resolve actions stand on it: file it against a record, or close it. 3. Open Today. Four Unmatched Email items stand, one for each message, each of a different age. Reset: press Reset scenario on this row and confirm. The three messages return to Exceptions.",
    async seeded(db) {
      const rows = (await db.query(`SELECT provider_message_id, status, classification FROM inbound_messages WHERE provider_message_id = ANY($1)`,
        [["sc69-unmatched-today", "sc69-unmatched-thanks", "sc69-unmatched-joining"]])).rows;
      if (rows.length !== 3) return false;
      return rows.every((r) => r.status === "exception" && r.classification === "unmatched");
    },
    async clear(db) {
      const rows = (await db.query(`SELECT id FROM inbound_messages WHERE provider_message_id = ANY($1)`,
        [["sc69-unmatched-today", "sc69-unmatched-thanks", "sc69-unmatched-joining"]])).rows;
      if (!rows.length) return;
      const ids = rows.map((r) => r.id);
      await db.query(`DELETE FROM triage_items WHERE inbound_id = ANY($1)`, [ids]);
      await db.query(`DELETE FROM inbound_messages WHERE id = ANY($1)`, [ids]);
    },
    async clearOnSwitchOff(db, c) { await this.clear(db, c); },
    async live(db, c) {
      return { liveStatus: "standing", link: "#/mail", actAsEmail: AD_EMAIL };
    },
    async build(db, c, i) {
      const { processInbound } = await import("../netlify/lib/domain/inbound.mjs");
      const auth = "mx.google.com; dmarc=pass (p=REJECT) header.from=wisc.edu";
      // A confirmation that never arrived: a campus address, no token, no thread, no
      // reference — nothing for the worker to file it against, so it waits in Exceptions.
      const today = await processInbound(db, {
        gmailMessageId: "sc69-unmatched-today", from: "theo.brennan@wisc.edu",
        to: ["spill@badgerspill.org"], subject: "did my spill go through",
        plainBody: "hi i submitted a spill last night around midnight and i never got a confirmation email. i checked my spam too. did it go through? i don't want to submit it twice but i also don't want it to just be lost. it was kind of hard to write so i'd rather not redo it if i don't have to",
        date: hoursAgo(3), authenticationResults: auth,
      });
      if (today.disposition !== "exception") throw new Error(`scenario seed: SC-69 today's message filed as ${today.disposition}, not exception`);
      // A thank-you for responses already received: no reference to the SPILL it answers,
      // so the worker cannot file it either.
      const thanks = await processInbound(db, {
        gmailMessageId: "sc69-unmatched-thanks", from: "amara.diallo@wisc.edu",
        to: ["spill@badgerspill.org"], subject: "thank you",
        plainBody: "hi, i got my responses last week and i've read them like ten times. one of them said something i really needed to hear. i don't know who wrote it but i wanted to say thank you somehow. is there a way to pass that along? no worries if not, just wanted to try",
        date: hoursAgo(72), authenticationResults: auth,
      });
      if (thanks.disposition !== "exception") throw new Error(`scenario seed: SC-69 thank-you filed as ${thanks.disposition}, not exception`);
      // A question about joining, sent to the SPILL inbox: a person, not a SPILL, so
      // there is no record for the worker to file it against.
      const joining = await processInbound(db, {
        gmailMessageId: "sc69-unmatched-joining", from: "k.j.whitfield@wisc.edu",
        to: ["spill@badgerspill.org"], subject: "Question",
        plainBody: "hi is this the right email to ask about becoming a supporter? someone at the union told me spill takes volunteers in the spring and i'd like to help if i can. i'm a junior. let me know where i'm supposed to sign up, thanks",
        date: hoursAgo(168), authenticationResults: auth,
      });
      if (joining.disposition !== "exception") throw new Error(`scenario seed: SC-69 joining question filed as ${joining.disposition}, not exception`);
    },
  },
];

/* SC-23 is built second-to-last: its queued final mail must not be captured by another
 * scenario's mail flush, and building it near-last (with its send held out 30 days) keeps
 * every later flush away. SC-30 is built last of all: its pauses, away dates and suspension
 * would make its people ineligible, so they are seeded only after every scenario that
 * proposes to, writes for, or appoints those people has been built. */
export const BUILD_ORDER = [...SCENARIOS.filter((s) => s.id !== "SC-23" && s.id !== "SC-30").map((s) => s.id), "SC-23", "SC-30"];

/* The structured walkthrough for the scenario guide card (ops/scenario-guides.mjs),
 * attached to each definition so the catalogue and the case page carry it with the
 * scenario. A definition with no guide entry simply has no card content. */
for (const def of SCENARIOS) { const g = SCENARIO_GUIDES[def.id]; if (g) def.guide = g; }

export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id) || null;

export async function scenarioCaseIds(db, scenarioId) {
  return (await db.query(
    `SELECT case_id FROM case_events WHERE event = 'scenario_seeded' AND details->>'scenario' = $1 ORDER BY id`, [scenarioId])).rows.map((r) => r.case_id);
}

/* Whether a scenario's seeded state is in place. Case scenarios (SC-01…SC-26) answer from
 * their case markers; the Set 3 scenarios, whose records are not cases, answer for
 * themselves from the records they seed. */
async function isSeeded(db, def) {
  if (def.kind && def.kind !== "case") return def.seeded(db);
  return (await scenarioCaseIds(db, def.id)).length > 0;
}

/* A trainee activated from their Membership record during a session stands Active,
 * and the builds that send that trainee practice or read their stage refuse. A
 * trainee's seeded state carries no activation rows, so the clear of a scenario whose
 * premise names trainees removes them — the same restoration SC-41's clear makes for
 * Greta's years. Only the people a scenario names are touched; fixture supporters
 * keep their rows. */
async function clearActivation(db, email) {
  const id = await pidOf(db, email);
  if (!id) return;
  await db.query(`DELETE FROM supporter_years WHERE person_id = $1`, [id]);
  await db.query(`DELETE FROM supporters WHERE person_id = $1`, [id]);
}

/* One scenario's clear half, shared by the load below and the per-scenario reset:
 * a non-case scenario's seeded records go through its own clear; a case scenario's
 * go through deleteTestCases, with the automatic pauses its decliners fired cleared
 * (ruling D9), as the per-scenario reset has always done for its own cases. */
/* One scenario's clear and build, with a stop named: the error that reaches the
 * person who pressed Load says which scenario the load stopped at and keeps the
 * check's own detail - the validation errors, the eligibility list - instead
 * of the summary sentence alone (Nicholas, 25 November 2026: an error names
 * the exact item). A SpillError keeps its code and gains the scenario in
 * `extra`. Any other error is rethrown unchanged - the router answers it with
 * its reference id and logs only its tag - with the scenario attached as
 * plain fields the router passes through, so an unexpected stop is named too
 * without the error's raw text reaching the browser or the log. */
async function buildScenario(db, c, def) {
  try {
    await clearScenarioRecords(db, c, def);
    await def.build(db, c, SCENARIOS.indexOf(def));
  } catch (e) {
    if (e instanceof SpillError) {
      e.extra = { scenario: def.id, scenarioName: def.name, ...(e.extra || {}) };
      throw e;
    }
    e.scenario = def.id;
    e.scenarioName = def.name;
    throw e;
  }
}

async function clearScenarioRecords(db, c, def) {
  if (def.kind && def.kind !== "case") { await def.clear(db, c); return; }
  // A case scenario can seed records its case clear cannot reach — SC-26's feedback rows
  // are unlinkable by design — and names their clear as clearExtra.
  if (def.clearExtra) await def.clearExtra(db, c);
  const { deleteTestCases } = await import("../netlify/lib/testing.mjs");
  const ids = await scenarioCaseIds(db, def.id);
  const owned = ids.length
    ? (await db.query(`SELECT id FROM cases WHERE id = ANY($1) AND is_test`, [ids])).rows.map((r) => r.id)
    : [];
  const decliners = await declinersOn(db, owned);
  if (owned.length) await deleteTestCases(db, owned);
  await clearDeclinerPauses(db, c, decliners);
}

/* Loading fictional data on top of an existing world heals first (Nicholas,
 * 25 November 2026): every scenario's seeded records are cleared through the
 * same phase the catalogue's Reset All uses, and the load walk that follows
 * re-seeds the library in build order, so records used and moved during a
 * session never surface as a load error or wait on a hand reset. The clears
 * cover the whole library, not only the scenarios whose seeded check reads
 * true: an older or partial seed can leave one scenario's records standing in
 * another's way even when its own check no longer reads true — SC-30's pause
 * on Dana, seeded by an older library whose SC-30 check did not yet name
 * Jamie's pause, blocks SC-15's offers until it is cleared. And the walk — not
 * a rebuild of a cleared set alone — does the re-seeding, because one
 * scenario's clear can reach another's records (SC-27's clear removes SC-28's
 * attempts): build order puts SC-28 back before SC-40, which reads those
 * attempts, exactly as a from-empty load does. A world with nothing loaded
 * has nothing to heal. */
async function healLoadedScenarios(db) {
  const c = await ctx(db);
  const all = [];
  let anySeeded = false;
  for (const id of BUILD_ORDER) {
    const def = scenarioById(id);
    if (!def || def.kind === "guided") continue;
    all.push([id, def]);
    if (!anySeeded && (await isSeeded(db, def))) anySeeded = true;
  }
  if (!anySeeded) return null;
  await clearScenarioSet(db, c, all);
  return { healed: all.length };
}

/* Seed every scenario. On top of an existing world the library is healed first
 * (above); a scenario the walk still finds unseeded may hold partial or drifted
 * records — an older seed, a build stopped short — so its own clear runs before
 * its build, and the build starts from the same clean ground. */
export async function loadScenarios(db) {
  const c = await ctx(db);
  await healLoadedScenarios(db);
  let loaded = 0;
  for (const id of BUILD_ORDER) {
    const def = scenarioById(id);
    if (await isSeeded(db, def)) continue;
    await buildScenario(db, c, def);
    loaded++;
  }
  return { scenarios: SCENARIOS.length, loaded };
}

/* One step of the same load, for a caller that shows progress (Operations › Testing drives
 * the load this way): processes the next `count` entries of BUILD_ORDER from index `from`,
 * building each that is not already seeded, and reports where it got to. The heal runs on
 * a run's first step, before any scenario is attempted. loadScenarios above is the whole
 * run in one call; both walk the same order with the same skip and clear rules. */
export async function loadScenariosStep(db, { from = 0, count = 1 } = {}) {
  const c = await ctx(db);
  if ((from | 0) === 0) await healLoadedScenarios(db);
  const total = BUILD_ORDER.length;
  const start = Math.min(Math.max(0, from | 0), total);
  const end = Math.min(start + Math.max(1, count | 0), total);
  let loaded = 0;
  for (let i = start; i < end; i++) {
    const def = scenarioById(BUILD_ORDER[i]);
    if (await isSeeded(db, def)) continue;
    await buildScenario(db, c, def);
    loaded++;
  }
  return { done: end, total, loaded, more: end < total };
}

/* The catalogue's live read for a non-case scenario: whether it is loaded, the live status
 * of the record it names, a deep link to that record's existing screen, and the fictional
 * person to see it as. Case scenarios return null — the catalogue reads their cases
 * directly, as it always has. */
export async function scenarioLive(db, scenarioId) {
  const def = scenarioById(scenarioId);
  if (!def || !def.kind || def.kind === "case") return null;
  const c = await ctx(db);
  const loaded = await def.seeded(db);
  if (!loaded) return { loaded: false, liveStatus: null, link: null, actAsEmail: null };
  const live = await def.live(db, c);
  return { loaded: true, ...live };
}

/* Switch-off for the people scenarios (Set 3B) and the mail/reminder scenarios (Set 4):
 * clearFictional runs each one's own deletion for the record kinds switch-off does not
 * otherwise remove, so turning testing off removes exactly what the library seeded.
 * Where a def carries a clearOnSwitchOff it is the seeded-only form of its clear;
 * per-scenario reset below keeps using clear itself, unchanged. SC-27 is deliberately
 * not run here — its library scenarios persist by ruling D7 — and SC-28's attempts and
 * SC-29's applicants need no run: clearFictional's own fixture-practice and
 * test-applicant deletions already remove them. SC-34's case needs no run either —
 * deleteTestCases removes it and its reminder mail; only its away range is left for
 * its clearOnSwitchOff. */
export async function clearScenariosOnSwitchOff(db) {
  const c = await ctx(db);
  // The gaps build (SC-39…SC-47) joins the list on the same terms: each of its defs
  // carries a clearOnSwitchOff in the seeded-only form, except SC-40, whose attempts
  // are fixture practice work and are removed by clearFictional's own sweep, exactly
  // as SC-28's are. The gaps Set 2 defs (SC-49, SC-51, SC-52, SC-54) join likewise:
  // their inbound rows, form files, published custom template and portal-update mail
  // are kinds switch-off does not otherwise remove. SC-48 is a case scenario —
  // deleteTestCases removes its case and, by assignment and outbound, its two replies.
  // The gaps Set 3 def SC-60 joins for its bug reports, which carry no test marker;
  // SC-59's alumni rows and SC-61's recruitment rows carry is_test and are removed by
  // clearFictional's own sweep, so those defs are not run here. SC-69 joins the list
  // for its unmatched inbound rows, on the same terms as SC-49.
  for (const id of ["SC-30", "SC-31", "SC-32", "SC-33", "SC-34", "SC-39", "SC-41", "SC-42", "SC-43", "SC-44", "SC-45", "SC-46", "SC-47", "SC-49", "SC-51", "SC-52", "SC-54", "SC-60", "SC-69"]) {
    const def = scenarioById(id);
    if (!def) continue;
    if (def.clearOnSwitchOff) await def.clearOnSwitchOff(db, c);
    else if (def.clear) await def.clear(db, c);
  }
}

/* Put one scenario back to its seeded state: delete its cases through the same deletion path
 * switch-off uses for test cases, then re-run its builder. Only scenario-seeded test cases
 * are touched. The engine half of ruling D5; the catalogue button is a later set. */
/* Ruling D9: the fixture supporters whose declines on the given cases can have fired
 * the automatic pause, named while the assignments still stand. */
async function declinersOn(db, caseIds) {
  if (!caseIds.length) return [];
  return (await db.query(
    `SELECT DISTINCT a.person_id FROM assignments a JOIN people p ON p.id = a.person_id
      WHERE a.case_id = ANY($1) AND a.status = 'declined' AND p.account_kind = 'fixture'`, [caseIds])).rows.map((r) => r.person_id);
}

/* Clear the automatic (system-set) pause for each named supporter, so a rebuild can offer
 * to them again. A pause set by a person stands — it is not the library's to remove. */
async function clearDeclinerPauses(db, c, personIds) {
  for (const personId of personIds) {
    const pause = await openPause(db, personId);
    if (pause && pause.set_by === "system") await applyClear(db, c.rc, { personId, by: "coordinator" });
  }
}

export async function resetScenario(db, scenarioId) {
  const def = scenarioById(scenarioId);
  if (!def) throw new SpillError("testing.unknown_scenario", "unknown scenario", { status: 404 });
  // A guided scenario seeds nothing, so there is nothing to put back (Set 4).
  if (def.kind === "guided") throw new SpillError("request.invalid", "a guided scenario has nothing to reset", { status: 400 });
  const c = await ctx(db);
  // The clear half is clearScenarioRecords above — a non-case scenario's own clear
  // (the full form; switch-off uses the narrower clearOnSwitchOff where a def
  // carries one); a case scenario's cases through deleteTestCases, with the
  // automatic pauses its decliners fired cleared before the rebuild, because the
  // rebuild offers to the same supporter and an unavailable supporter cannot be
  // offered a case.
  await clearScenarioRecords(db, c, def);
  await def.build(db, c, SCENARIOS.indexOf(def));
  return { scenario: scenarioId, reset: true, cases: def.kind && def.kind !== "case" ? 0 : (await scenarioCaseIds(db, scenarioId)).length };
}

/* Put every loaded scenario back to its seeded state at once — the catalogue's Reset All
 * Scenarios control. Two phases, because a one-by-one pass cannot reproduce a load: the
 * builds offer to, write for and appoint people whose seeded state later scenarios put
 * in the way (SC-30's pauses, away dates, suspension and unavailable marks are seeded
 * last on a load precisely so they are not standing while the others build), and a pause
 * a spent scenario armed blocks any rebuild that offers to that supporter. So phase 1
 * clears every loaded scenario's seeded records through the same paths the per-scenario
 * reset uses — a non-case scenario's own clear; a case scenario's cases through
 * deleteTestCases — naming the decliners across all the cases first and clearing the
 * automatic pauses their declines fired, as resetScenario does for its own. The clear
 * runs over the whole library, not only the loaded set: a scenario whose seeded check
 * no longer reads true can still hold seeded records, and those block the rebuilds
 * (clearLoadedScenarios below). Phase 2 then
 * re-seeds the loaded set in BUILD_ORDER over the cleared world, which is the state a
 * load builds over. Guided scenarios seed nothing and are skipped. A scenario that is
 * not loaded is left unloaded — seeding it is Load's work, not a reset's — so the set
 * reset here is exactly the set the catalogue shows as loaded. Only scenario-seeded test
 * records move in either phase: the long-standing fictional SPILLs belong to no scenario
 * and stand, and nothing real is ever touched. */
export async function resetAllScenarios(db) {
  const c = await ctx(db);
  const loaded = await clearLoadedScenarios(db, c);
  let cases = 0;
  for (const [id, def] of loaded) {
    await def.build(db, c, SCENARIOS.indexOf(def));
    if (!def.kind || def.kind === "case") cases += (await scenarioCaseIds(db, id)).length;
  }
  return { scenarios: loaded.length, cases };
}

/* Phase 1 of a reset of the loaded set: the loaded scenarios' seeded records are
 * cleared through the same paths the per-scenario reset uses — a non-case
 * scenario's own clear; case scenarios' cases gathered across the set and
 * deleted together through deleteTestCases — naming the decliners across all
 * the cases first and clearing the automatic pauses their declines fired, as
 * resetScenario does for its own. The clears all run before any rebuild: the
 * builds offer to, write for and appoint people whose seeded state later
 * scenarios put in the way (SC-30's pauses, away dates, suspension and
 * unavailable marks are seeded last on a load precisely so they are not
 * standing while the others build). Guided scenarios seed nothing and are
 * skipped. Returns the loaded set in BUILD_ORDER.
 *
 * The clear itself covers the whole library, not only the loaded set — the
 * same widening the load's heal makes, for the same reason. A scenario's
 * seeded check reads its state exactly as seeded, so ordinary use flips it:
 * SC-30's check names Wren's away range, which ends three days after a load,
 * and a pause Dana or Jamie clears by hand — as SC-30's own steps invite —
 * flips it too. The scenario then reads as not loaded while its seeded
 * records still stand, and a rebuild that offers to one of its paused
 * supporters is refused (assignment.supporter_ineligible), so the whole
 * reset fails. Clearing the whole library whenever anything is loaded
 * removes those leftover records; the rebuild set stays the loaded set, so
 * a scenario that does not read as loaded is not re-seeded — putting it
 * back is Load's work, as it is for a scenario that was never loaded. */
async function clearLoadedScenarios(db, c) {
  const loaded = [];
  const all = [];
  for (const id of BUILD_ORDER) {
    const def = scenarioById(id);
    if (!def || def.kind === "guided") continue;
    all.push([id, def]);
    if (await isSeeded(db, def)) loaded.push([id, def]);
  }
  if (loaded.length) await clearScenarioSet(db, c, all);
  return loaded;
}

/* The clear phase itself, over a named set of scenarios: a non-case scenario's
 * records go through its own clear; case scenarios' cases are gathered across
 * the set and deleted together through deleteTestCases, with the decliners
 * named across all the cases first. A case scenario's clearExtra runs too, as
 * it does on the per-scenario path (clearScenarioRecords): SC-26's feedback
 * rows are unlinkable by design, so without it a reset of the set would seed
 * a second five on top of the standing five. */
async function clearScenarioSet(db, c, set) {
  const { deleteTestCases } = await import("../netlify/lib/testing.mjs");
  const owned = [];
  for (const [id, def] of set) {
    if (def.kind && def.kind !== "case") { await def.clear(db, c); continue; }
    if (def.clearExtra) await def.clearExtra(db, c);
    const ids = await scenarioCaseIds(db, id);
    if (ids.length) owned.push(...(await db.query(`SELECT id FROM cases WHERE id = ANY($1) AND is_test`, [ids])).rows.map((r) => r.id));
  }
  const decliners = await declinersOn(db, owned);
  if (owned.length) await deleteTestCases(db, owned);
  await clearDeclinerPauses(db, c, decliners);
  return set;
}
