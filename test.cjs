'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'ControlCrashTest.html'),'utf8');
const scripts=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map(m=>m[1]);
const e=vm.runInNewContext(scripts[0]+'\nengine',{});
const same=(a,b,m)=>assert.equal(JSON.stringify(a),JSON.stringify(b),m);
const room=e.lab(e.makeBook(1),1),{typical,all,none}=e.PRESETS;
const on=(...ids)=>({on:Object.fromEntries(ids.map(id=>[id,e.byId[id].start??0])),rules:[]});
// A hand-written book. Every expected answer below was worked out on paper.
const HEAD='invoice,vendor,invoice_date,received_date,posted_date,paid_date,po,po_value,taxable,rate,gst,total,entered_by,approved_by,paid_to,agreed_rate,bank_on_file\n';
const book=(...lines)=>e.importBook(HEAD+lines.join('\n'));
const flagged=(b,id,value)=>{const base=e.index(b);return b.rows.filter(r=>(id==='rule'?e.compile(value):e.byId[id].flag)(r,base,value)).map(r=>r.id).join()};

test('the page compiles, ids are unique, controls exist and nothing can be sent',()=>{
  assert.equal(scripts.length,2);new vm.Script(scripts.join('\n'));
  const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const m of scripts[1].matchAll(/\$\('([\w-]+)'\)/g))assert.ok(ids.includes(m[1])||m[1]==='p-',m[1]);
  assert.match(html,/default-src 'none'/);assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/\bfetch\(|innerHTML|localStorage|<script src=|<link /i);
});
test('99 example books are genuine: sums agree, bills are approved and nothing arrives late',()=>{
  for(let seed=1;seed<100;seed++){
    const {rows,settings}=e.makeBook(seed);assert.equal(rows.length,60);
    for(const r of rows){
      assert.equal(r.taxable*r.rate%100,0);assert.equal(r.gst,r.taxable*r.rate/100);assert.equal(r.total,r.taxable+r.gst);
      assert.equal(r.approved_by,r.total>=settings.limit?'CFO':'Manager');
      assert.ok(r.invoice_date<=r.received_date&&r.received_date<=settings.periodEnd&&r.posted_date<=settings.periodEnd&&r.posted_date>=settings.periodEnd-29);
      assert.equal(r.paid_to,r.bank_on_file);assert.equal(r.rate,r.agreed_rate);
    }
    assert.equal(new Set(rows.map(r=>r.vendor+r.invoice)).size,60);
  }
  same(e.makeBook(7),e.makeBook(7));
  for(const bad of [0,100,1.5,'1'])assert.throws(()=>e.makeBook(bad));
});
test('every book gets 200 cases, 20 for each pattern, and each differs from the genuine invoice',()=>{
  for(let seed=1;seed<100;seed++){
    const b=e.makeBook(seed),cases=e.plantAll(b,seed);assert.equal(cases.length,200,'book '+seed);
    for(const p of e.PATTERNS){const mine=cases.filter(c=>c.pattern===p.id);assert.equal(mine.length,20);assert.equal(new Set(mine.map(c=>c.source.id+'/'+c.kind)).size,20);assert.equal(new Set(mine.map(c=>c.kind)).size,p.kinds.length)}
    for(const c of cases)for(const r of c.added)assert.ok(e.FIELDS.some(f=>r[f]!==c.source[f]));
  }
});
test('planting leaves the genuine book unchanged',()=>{
  const b=e.makeBook(4),before=JSON.stringify(b);const r=e.lab(b,4);e.score(r,all);e.changes(r,typical);e.testPack(r);assert.equal(JSON.stringify(b),before);
});
test('each planted error is what its name says',()=>{
  const L=e.SETTINGS.limit,end=e.SETTINGS.periodEnd;
  for(const c of room.cases){const [a,b]=c.added,s=c.source;
    if(c.pattern==='duplicate'){assert.equal(a.total,s.total);assert.ok(a.posted_date>s.posted_date&&a.posted_date<=end)}
    if(c.pattern==='split'){assert.equal(a.taxable+b.taxable,s.taxable);assert.ok(s.total>=L&&a.total<L&&b.total<L);for(const r of [a,b])assert.ok(r.invoice_date<=r.posted_date&&r.received_date<=r.posted_date)}
    if(c.pattern==='cutoff')assert.ok(a.received_date>end&&a.posted_date<=end);
    if(c.pattern==='gst')assert.notEqual(a.gst,s.gst);
    if(c.pattern==='digits'){const f=c.kind?'total':'taxable',sort=n=>String(n).split('').sort().join('');assert.equal(sort(a[f]/100),sort(s[f]/100));assert.ok(Math.abs(a[f]-s[f])>=s[f]/100)}
    if(c.pattern==='over')assert.ok(a.taxable>s.po_value);
    if(c.pattern==='bank'){assert.notEqual(a.paid_to,s.paid_to);assert.equal(a.paid_to===a.bank_on_file,c.kind===1)}
    if(c.pattern==='ghost'){assert.ok(e.distance(e.key(a.vendor),e.key(s.vendor),5)<=3);assert.ok(a.total<L)}
    if(c.pattern==='self')assert.equal(a.entered_by,a.approved_by);
    if(c.pattern==='early')assert.ok(a.paid_date<a.received_date);
  }
});
test('worked example: book 1 scores in the README are exact',()=>{
  const s=e.score(room,typical);same([s.caught,s.alarms,s.net],[63,2,61]);
  same(s.patterns.map(p=>p.caught),[5,0,0,12,10,6,10,0,20,0]);
  const w=s.controls.find(c=>c.id==='weekend');same([w.hits,w.noise],[0,2]);
  const full=e.score(room,all);same([full.caught,full.alarms],[163,15]);
  const par=e.par(room);same([par.caught,par.alarms,par.net],[177,11,166]);assert.equal(Object.keys(par.set.on).length,12);
  let tuned=typical,steps=0;for(let m;(m=e.changes(room,tuned)[0]);steps++)tuned=e.withStep(tuned,m.id,m.step);
  const t=e.score(room,tuned);same([steps,Object.keys(tuned.on).length,t.caught,t.alarms],[10,15,177,11]);
  const [first]=e.changes(room,typical);same([first.id,first.gain,first.noise],['cutoff',20,0]);
});
test('hand-worked book: approval, duplicates, sums, orders, accounts, names and dates',()=>{
  const b=book(
    'A-10,Alpha Tools,2026-06-01,2026-06-02,2026-06-03,2026-06-10,P1,40000,40000,18,7200,47200,Asha,Manager,1111,18,1111',   // 1
    'A10,Alpha Tools,2026-06-01,2026-06-02,2026-06-09,2026-06-16,P1,40000,40000,18,7200,47200,Asha,Manager,2222,18,1111',    // 2 same bill again
    'B-1,Alpha Tool,2026-06-04,2026-07-01,2026-06-06,2026-06-20,,,42372.88,18,7627.12,50000,Dev,Manager,3333,18,3333',       // 3 exactly at the limit, Saturday
    'C-1,Cargo Lane,2026-06-04,2026-06-05,2026-06-08,2026-06-20,P2,10000,10500,5,525,11026,Farah,farah,4444,18,4444');       // 4
  assert.equal(flagged(b,'dupExact',null),'');assert.equal(flagged(b,'dupPlain',null),'1,2');
  assert.equal(flagged(b,'dupAmount',3),'');assert.equal(flagged(b,'dupAmount',6),'1,2');
  assert.equal(flagged(b,'limit',null),'3');assert.equal(flagged(b,'nearLimit',5),'');assert.equal(flagged(b,'nearLimit',10),'1,2');
  assert.equal(flagged(b,'split',3),'');assert.equal(flagged(b,'split',7),'1,2');
  assert.equal(flagged(b,'duties',null),'4');assert.equal(flagged(b,'rate',null),'4');
  assert.equal(flagged(b,'sums',1),'','one rupee is within a tolerance of one rupee');
  assert.equal(flagged(b,'order',5),'','exactly 5% is not over 5%');assert.equal(flagged(b,'order',2),'4');
  assert.equal(flagged(b,'orderSum',10),'1,2');assert.equal(flagged(b,'bankFile',null),'2');assert.equal(flagged(b,'bankNew',null),'2');
  assert.equal(flagged(b,'lookalike',1),'1,2,3');assert.equal(flagged(b,'cutoff',null),'3');assert.equal(flagged(b,'early',null),'3');assert.equal(flagged(b,'weekend',null),'3');
});
test('a flag that the genuine invoice already raised earns no credit',()=>{
  const noise=room.probe('lookalike',2).noise;let seen=0;
  room.cases.forEach((c,i)=>{if(noise.has(c.source.id)){seen++;assert.equal(room.probe('lookalike',2).hits[i],false)}});assert.ok(seen>0);
});
test('scores add up for random sets, and suggested changes deliver what they promise',()=>{
  let x=5;const next=()=>(x=x*48271%2147483647)/2147483647;
  for(let n=0;n<60;n++){
    const set={on:{},rules:[]};for(const c of e.CONTROLS)if(next()<.5)set.on[c.id]=c.grid?Math.floor(next()*c.grid.length):0;
    const s=e.score(room,set),union=new Set(),alarms=new Set();
    for(const [id,step] of Object.entries(set.on)){const p=room.probe(id,e.valueOf(e.byId[id],step));p.hits.forEach((h,i)=>h&&union.add(i));p.noise.forEach(r=>alarms.add(r))}
    same([s.caught,s.alarms,s.net],[union.size,alarms.size,union.size-alarms.size]);
    assert.equal(s.patterns.reduce((t,p)=>t+p.caught,0),s.caught);
    for(const c of s.controls){const without=e.score(room,e.withStep(set,c.id,null));assert.equal(s.caught-without.caught,c.only,c.id)}
    for(const m of e.changes(room,set)){const t=e.score(room,e.withStep(set,m.id,m.step));same([t.caught-s.caught,t.alarms-s.alarms],[m.gain,m.noise]);assert.ok(m.gain>=0&&m.net>0)}
    const miss=s.by.findIndex(b=>!b.length);if(miss>=0)for(const m of e.closers(room,set,miss))assert.ok(e.score(room,e.withStep(set,m.id,m.step)).by[miss].length);
  }
});
test('par beats every control at its default setting in all 99 books',()=>{for(let n=1;n<100;n++){const r=e.lab(e.makeBook(n),n);assert.ok(e.par(r).net>e.score(r,all).net,'book '+n)}});
test('no single change improves a set at par',()=>{for(const seed of [1,2,50]){const r=e.lab(e.makeBook(seed),seed);assert.equal(e.changes(r,e.par(r).set).length,0)}});
test('own rules: precedence, dates, text and blanks',()=>{
  const b=e.makeBook(1),count=rule=>flagged(b,'rule',rule).split(',').filter(Boolean).length,by=f=>b.rows.filter(f).length;
  assert.equal(count('total >= 50000'),by(r=>r.total>=5000000));
  assert.equal(count('po = "" and total > 20000 or vendor = "KAVERI  beans"'),by(r=>r.po===''&&r.total>2000000||r.vendor==='Kaveri Beans'));
  assert.equal(count('not (po = "")'),by(r=>r.po!==''));
  assert.equal(count('days(received_date, paid_date) < 0'),by(r=>r.paid_date<r.received_date));
  assert.equal(count('posted_date >= "2026-06-15"'),by(r=>r.posted_date>=e.when('2026-06-15')));
  assert.equal(count('abs(taxable * rate / 100 - gst) > 0.5'),0);
  assert.equal(count('po_value > 0'),by(r=>r.po_value>0),'a blank order value never matches');
  assert.equal(count('vendor_count = 1'),3,'Quill Legal, Basil Events and Palm Travel bill once');assert.equal(count('weekday = 0 or weekday = 6'),by(r=>[0,6].includes(e.weekday(r.posted_date))));
  assert.equal(count('total - 2 * 10 - 5 > 49975'),by(r=>r.total/100-25>49975));
});
test('own rules: mistakes and code are refused',()=>{
  for(const bad of ['','total','total >','total > "x"','vendor > 5','foo = 1','total > 1 total','(total > 1','total > 1)','1 and 2','not total','days(total, 1) > 2','constructor = 1','alert(1)','total > 1; x','"a','total = = 1','('.repeat(60)+'total','x'.repeat(201),'- vendor > 1'])assert.throws(()=>e.compile(bad),undefined,bad);
});
test('links carry a set exactly and reject damaged codes',()=>{
  for(const s of [typical,all,none,e.par(room).set])same(Object.entries(e.decodeSet(e.encodeSet(s)).on).sort(),Object.entries(s.on).sort());
  for(const bad of [undefined,'','1','2'+'-'.repeat(17),'1'+'9'.repeat(17),'1'+'-'.repeat(16),'1x'+'-'.repeat(16)])assert.throws(()=>e.decodeSet(bad));
  const code=e.encodeSet(none);assert.throws(()=>e.decodeSet(code,['bad rule']));assert.throws(()=>e.decodeSet(code,Array(4).fill('total > 1')));
});
test('the example CSV loads back with the same cases and scores',()=>{
  const b=e.importBook(e.bookCSV(e.makeBook(1).rows));same(b.rows,e.makeBook(1).rows);same(b.settings,e.SETTINGS);
  same(e.score(e.lab(b,1),typical).patterns,e.score(room,typical).patterns);
});
test('bad files are refused with the invoice and the field',()=>{
  const line='A-1,V,2026-06-01,2026-06-01,2026-06-01,,,,100,18,18,118,a,b,1,18,1';assert.equal(book(line).rows[0].total,11800);
  for(const [from,to,why] of [['100','1.001',/Invoice 1, taxable/],['100','-5',/taxable/],['100','"1,00"',/taxable/],['2026-06-01','2026-02-30',/calendar/],['2026-06-01','01-06-2026',/YYYY/],['V','',/vendor: This value is blank/],['118,a','118',/16 values/],['18','100',/rate/]])assert.throws(()=>book(line.replace(from,to)),why);
  assert.throws(()=>e.importBook('a,b\n1,2'),/Missing columns/);assert.throws(()=>e.importBook(HEAD),/at least one/);assert.throws(()=>e.importBook(''),/empty/);
  assert.throws(()=>e.importBook(HEAD.replace('vendor','invoice')+line),/repeated/);assert.throws(()=>e.importBook(HEAD+'"A'),/closed/);
  assert.throws(()=>e.importBook('x'.repeat(5000001)),/5 MB/);assert.throws(()=>book(...Array(5001).fill(line)),/5,000/);
  assert.equal(book('"A, ""1""",V,,,02/06/2026,,,,"1,00,000",18,18000,"1,18,000",,,,,').rows[0].total,11800000);
});
test('a minimal file works and patterns without evidence are left out',()=>{
  const b=e.importBook('invoice,vendor,posted_date,taxable,rate,gst,total\nZ-9,Zed Stores,2026-02-10,1000,18,180,1180\n');
  assert.equal(e.iso(b.settings.periodEnd),'2026-02-28');const r=e.lab(b,1),s=e.score(r,all);
  assert.equal(s.patterns.find(p=>p.id==='bank').total,0);assert.ok(s.total>0);assert.equal(s.alarms,0);e.changes(r,typical);e.resultsCSV(r,typical);e.testPack(r);
});
test('exports neutralise spreadsheet formulas and list every case',()=>{
  assert.equal(e.toCSV([['=1+1','@x','-5','-x','a"b']]),'\ufeff\'=1+1,\'@x,-5,\'-x,"a""b"\r\n');
  const lines=e.resultsCSV(room,typical).trim().split('\r\n');assert.equal(lines.length,1+200+20,'a split case has two lines');
  assert.equal(lines.filter(l=>l.includes(',slipped,')).length,137+20,'all twenty split cases slip');
});
test('the test file hides one case of each pattern and the answers point to the right lines',()=>{
  for(const seed of [1,2,33]){const r=e.lab(e.makeBook(seed),seed),p=e.testPack(r);assert.equal(p.count,10);
    const rows=p.book.trim().split('\r\n'),answers=p.key.trim().split('\r\n').slice(1).map(l=>l.split(','));assert.equal(answers.length,11);
    for(const [line,invoice,vendor] of answers)assert.ok(rows[+line-1].startsWith(invoice+','+vendor+','));e.importBook(p.book)}
});
test('5,000 invoices finish quickly and match a direct check',()=>{
  const base=e.makeBook(1).rows,rows=Array.from({length:5000},(_,i)=>({...base[i%60],id:i+1,vendor:base[i%60].vendor+' '+String.fromCharCode(97+i%26,97+(i>>3)%26,97+(i>>6)%26,97+(i*7)%26),invoice:'X-'+(10000+i)}));
  const started=performance.now(),b=e.importBook(e.bookCSV(rows)),r=e.lab(b,1),s=e.score(r,all);e.changes(r,typical);
  assert.ok(performance.now()-started<20000);assert.equal(s.total,200);
  assert.equal(r.probe('limit',null).noise.size,rows.filter(x=>x.total>=5000000&&x.approved_by!=='CFO').length);
  assert.equal(r.probe('early',null).noise.size,rows.filter(x=>x.paid_date<x.received_date).length);
  assert.equal(r.probe('weekend',null).noise.size,rows.filter(x=>[0,6].includes(new Date(x.posted_date*864e5).getUTCDay())).length);
});
