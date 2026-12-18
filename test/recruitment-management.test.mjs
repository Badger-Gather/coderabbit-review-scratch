import { test,before,after } from "node:test";
import assert from "node:assert/strict";
import { freshDatabase,closeAdmin,loadApp,seed,sessionFor,api,sql } from "./helpers.mjs";
let db,member,director,supporter;
before(async()=>{
  db=await freshDatabase();await loadApp();await seed();
  member=await sessionFor("morgan.lee@example.org");director=await sessionFor("priya.natarajan@example.org");
  supporter=await sessionFor("alex.moreno@example.org");
  // Equal timestamps exercise the stable tie-breaker; records beyond every first-page cap must stay reachable.
  await sql(`INSERT INTO recruitment_subscribers(email,unsubscribe_hash,unsubscribe_secret,created_at)
    SELECT 'fictional.page.'||n||'@wisc.edu','fictional-page-'||n,'unused-fictional-secret','2000-01-01'::timestamptz FROM generate_series(1,501) n`);
  await sql(`INSERT INTO recruitment_requests(kind,email,message,command_id,body_hash,created_at)
    SELECT 'question','fictional.page.'||n||'@example.org','Fictional question '||n,gen_random_uuid()::text,'unused-fictional-hash','2000-01-01'::timestamptz FROM generate_series(1,301) n`);
  await sql(`INSERT INTO recruitment_campaigns(subject,message,created_at)
    SELECT 'Fictional campaign '||n,'Fictional message','2000-01-01'::timestamptz FROM generate_series(1,51) n`);
});
after(async()=>{await db?.close();await closeAdmin();});

for(const [list,table,size] of [["subscribers","recruitment_subscribers",500],["requests","recruitment_requests",300],["campaigns","recruitment_campaigns",50]]) {
  test(`recruitment ${list} remain reachable beyond the first ${size} records`,async()=>{
    const first=await api("member.recruitment",{},{cookie:member});
    assert.equal(first.ok,true);assert.equal(first[list].length,size);
    assert.ok(first.pages?.[list]?.next,"a bounded first page must expose its continuation");
    const after=first.pages[list].next;
    const next=await api("member.recruitment.page",{list,after},{cookie:member});
    assert.equal(next.ok,true);assert.equal(next.items.length,1);assert.equal(next.next,null);
    const expected=await sql(`SELECT id FROM ${table} ORDER BY created_at DESC,id DESC`);
    assert.deepEqual([...first[list],...next.items].map(x=>x.id),expected.map(x=>x.id));
    assert.deepEqual((await api("member.recruitment.page",{list,after},{cookie:director})).items,next.items);
    if(list==="requests")assert.equal((await api("member.recruitment.handled",{id:next.items[0].id,expectedVersion:next.items[0].version},{cookie:member})).ok,true);
  });
}

test("recruitment paging retains permission, realm and bounded-query guards",async()=>{
  assert.equal((await api("member.recruitment.page",{list:"requests"},{cookie:supporter})).status,403);
  assert.equal((await api("member.recruitment.page",{list:"people"},{cookie:member})).code,"request.invalid");
  assert.equal((await api("member.recruitment.page",{list:"requests",after:"not-a-cursor"},{cookie:member})).code,"request.invalid");
  const [other]=await sql(`INSERT INTO recruitment_requests(kind,email,message,command_id,body_hash,is_test)
    VALUES('question','fictional.other@example.org','Fictional other realm',gen_random_uuid()::text,'unused-fictional-hash',TRUE) RETURNING id`);
  assert.equal((await api("member.recruitment.page",{list:"requests",after:other.id},{cookie:member})).code,"request.invalid");
  const r=await api("member.recruitment.page",{list:"requests",limit:100000},{cookie:member});
  assert.equal(r.items.length,300);assert.ok(r.items.every(x=>x.id!==other.id));
});

test("a recruitment view keeps one captured realm if testing changes during its reads",async()=>{
  const previous=process.env.SPILL_TESTING_ALLOWED;
  process.env.SPILL_TESTING_ALLOWED="1";
  const {resetConfig}=await import("../netlify/lib/config.mjs");resetConfig();
  try {
    const {tx}=await import("../netlify/lib/db.mjs"),{view}=await import("../netlify/lib/domain/recruitment.mjs");
    const r=await tx(async db=>{
      let realmReads=0;
      return view({query:(text,params=[])=>params[0]==="testing.enabled"
        ? Promise.resolve({rows:[{value:realmReads++>0}]}) : db.query(text,params)});
    });
    assert.equal(r.isTest,false);
    assert.equal(r.subscribers.length,500);assert.equal(r.requests.length,300);assert.equal(r.campaigns.length,50);
    assert.ok(r.requests.every(x=>x.email!=="fictional.other@example.org"));
  } finally {
    if(previous===undefined)delete process.env.SPILL_TESTING_ALLOWED;else process.env.SPILL_TESTING_ALLOWED=previous;
    resetConfig();
  }
});
