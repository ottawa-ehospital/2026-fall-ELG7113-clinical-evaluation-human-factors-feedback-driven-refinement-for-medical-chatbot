import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('production artifact serves browser modules and API without a static binding or exposing server code',async()=>{
 const root=await worker.fetch(new Request('https://evaluation.test/'),{},{});assert.equal(root.status,200);assert.match(await root.text(),/app.js/);
 for(const name of ['app.js','judge.js','judge-view.js','exam-engine.js','exam-import.js','exam-view.js','styles.css','schema.json','exam-assets.json'])assert.equal((await worker.fetch(new Request('https://evaluation.test/'+name),{},{})).status,200);
 const bank=await (await worker.fetch(new Request('https://evaluation.test/exam-assets.json'),{},{})).json();assert.equal(bank.items.length,80);assert.ok(bank.templates.basic);assert.ok(bank.templates.case);
 assert.equal((await worker.fetch(new Request('https://evaluation.test/server/index.js'),{},{})).status,404);
 const config=await (await worker.fetch(new Request('https://evaluation.test/api/judge/config'),{},{})).json();assert.equal(config.configured,false);assert.equal(config.model,'gpt-5.4-mini-2026-03-17');
 const post=await worker.fetch(new Request('https://evaluation.test/api/judge',{method:'POST'}),{},{});assert.equal(post.status,401);
});
