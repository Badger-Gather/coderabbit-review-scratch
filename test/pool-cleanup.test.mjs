import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { poolCloser } from "./helpers.mjs";

test("temporary database cleanup waits for client end after the pool's end promise resolves",async()=>{
  const pool=new EventEmitter(),client=new EventEmitter();
  let poolEnded=false,closed=false;
  pool.end=async()=>{poolEnded=true;};
  const close=poolCloser(pool);
  pool.emit("connect",client);
  const finished=close().then(()=>{closed=true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(poolEnded,true);assert.equal(closed,false,"dropping the database now would race the client socket");
  client.emit("end");await finished;
  assert.equal(closed,true);
});

test("temporary database cleanup does not swallow a failed pool shutdown",async()=>{
  const pool=new EventEmitter();pool.end=async()=>{throw new Error("Fictional pool failure");};
  await assert.rejects(poolCloser(pool)(),/Fictional pool failure/);
});
