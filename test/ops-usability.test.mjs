import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {freshDatabase,closeAdmin,loadApp,seed,seedMasterAccount, api,sessionFor,sql,cookieValue,personId} from './helpers.mjs';
let db,admin,tech,director;
const account='fictional.usability@example.org';
before(async()=>{
 db=await freshDatabase();Object.assign(process.env,{SPILL_MASTER_ADMINS:account});
 (await import('../netlify/lib/config.mjs')).resetConfig();await loadApp();await seed();
 await seedMasterAccount(account, 'fictional-usability-password');
 const signed=await api('auth.master',{user:account,password:'fictional-usability-password'});assert.equal(signed.ok,true,JSON.stringify(signed));
 admin=cookieValue(signed.setCookies,'__Host-spill_staff');tech=await sessionFor('casey.kim@example.org');director=await sessionFor('priya.natarajan@example.org');
});
after(async()=>{await db?.close();await closeAdmin();});
test('network addresses stay Admin-only in history, filters, bans and historical audit records',async()=>{
 const ban=await api('ops.ban.add',{pattern:'203.0.113.187',note:'Fictional network'},{cookie:admin});assert.equal(ban.ok,true,JSON.stringify(ban));
 for(const cookie of [tech,director,await sessionFor('taylor.brooks@example.org')]){
  const history=await api('ops.signins',{}, {cookie});assert.equal(history.ok,true,JSON.stringify(history));
  assert.equal(history.addresses,false);assert.equal('yourIp' in history,false);assert.equal('bans' in history,false);
  assert.ok(history.log.every(row=>!('ip' in row)));assert.ok(history.people.every(row=>!('last_ip' in row)));
  assert.equal((await api('ops.signins',{ip:'203.0.113.187'},{cookie})).code,'perm.denied');
  assert.equal((await api('ops.ban.add',{pattern:'192.0.2.9'},{cookie})).code,'perm.denied');
  assert.equal((await api('ops.ban.lift',{id:ban.id},{cookie})).code,'perm.denied');
  const audit=await api('ops.audit',{}, {cookie});assert.equal(audit.ok,true);
  assert.ok(audit.rows.filter(row=>row.target_type==='ip_ban').every(row=>Object.keys(row.details).length===0));
 }
 const visible=await api('ops.signins',{}, {cookie:admin});assert.equal(visible.addresses,true);assert.ok(visible.bans.some(row=>row.pattern==='203.0.113.187'));
 assert.equal((await api('ops.ban.lift',{id:ban.id},{cookie:admin})).ok,true);
});
test('summary omits retired Admin and proven Connect alias without name-based merging or history deletion',async()=>{
 const alias=await personId('casey.kim@example.org');const other=await personId('priya.natarajan@example.org');
 const subject=(await sql('SELECT intranet_subject FROM people WHERE id=$1',[alias]))[0].intranet_subject;
 await sql('UPDATE master_accounts SET connect_subject=$1 WHERE account=$2',[subject,account]);
 const [retired]=await sql(`INSERT INTO people(account_kind,master_user,name,email) VALUES('master','fictional.retired@example.org','Same Fictional Name','fictional.retired@example.org') RETURNING id`);
 await sql(`UPDATE people SET name='Same Fictional Name' WHERE id IN ($1,$2)`,[alias,other]);
 const {recordSignin}=await import('../netlify/lib/signins.mjs');await recordSignin(db.adapter,{personId:alias,method:'connect',ip:'192.0.2.25'});
 const view=await api('ops.signins',{}, {cookie:admin});assert.equal(view.ok,true,JSON.stringify(view));
 assert.equal(view.people.some(row=>row.id===retired.id||row.id===alias),false);assert.ok(view.people.some(row=>row.id===other));
 assert.ok(view.log.some(row=>row.person_id===alias));
 await sql('UPDATE master_accounts SET connect_subject=NULL WHERE account=$1',[account]);
});
test('the existing Associate Director response additions are now defaults; pending roles still wait',async()=>{
 const {CAPABILITIES,buildPrincipal}=await import('../netlify/lib/roles.mjs');
 const {cleanOverrides,effectiveCapabilities,addRefusal}=await import('../netlify/lib/permissions.mjs');
 assert.equal(addRefusal('technical_coordinator','ops.ban'),'master');
 const additions=CAPABILITIES.response_coordinator;
 assert.deepEqual(cleanOverrides({associate_director:{add:additions}}),{});
 assert.deepEqual(effectiveCapabilities({associate_director:{add:additions}}).associate_director,CAPABILITIES.associate_director);
 const person={id:'00000000-0000-4000-8000-000000000511',account_kind:'intranet',intranet_active:true,intranet_roles:['Associate Director of Badger SPILL']};
 assert.equal(buildPrincipal({person}).has('case.read'),false);
 assert.equal(buildPrincipal({person,confirmations:[{role:'associate_director',status:'confirmed'}]}).has('case.read'),true);
});
test('a stale reviewed deadline policy cannot replace the newer policy',async()=>{
 const old=await api('ops.settings',{}, {cookie:admin});const version=old.settings.find(row=>row.key==='deadlines.policy_version').version;
 const body={decision_hours:12,standard_hours:24,overnight_hours:36,finals_hours:48,overnight_start:0,overnight_end:8,note:'Fictional deadline review',makeCurrent:true,expectedVersion:version};
 const first=await api('ops.policy.create',body,{cookie:admin});assert.equal(first.ok,true,JSON.stringify(first));
 const stale=await api('ops.policy.create',{...body,standard_hours:25},{cookie:admin});assert.equal(stale.code,'version.conflict');
 const now=await api('ops.settings',{}, {cookie:admin});assert.equal(now.settings.find(row=>row.key==='deadlines.policy_version').value,first.version);
});
