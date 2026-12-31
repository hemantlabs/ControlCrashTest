"""Check every verdict with a second implementation of the controls.

The app looks up only the rows a planted case can affect. This script rebuilds the
whole book for each case, applies each control again from its written definition and
compares the answers. Python standard library only. Node.js supplies the cases.
"""
import json
import re
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOOKS = [int(n) for n in sys.argv[1:]] or [1, 2, 3, 26, 99]
STARTER = {'dupExact': None, 'limit': None, 'duties': None, 'sums': 10, 'order': 10, 'bankFile': None, 'weekend': None}
DUMP = r"""
const html=require('fs').readFileSync(process.argv[1],'utf8');
const src=html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const e=new Function(src+';return engine')();
const out=process.argv.slice(2).map(Number).map(seed=>{
  const book=e.makeBook(seed),room=e.lab(book,seed);
  const runs=e.CONTROLS.flatMap(c=>(c.grid||[null]).map(value=>{const r=room.probe(c.id,value);return{id:c.id,value,hits:r.hits,noise:[...r.noise]}}));
  const s=e.score(room,e.PRESETS.typical);
  return{seed,book,cases:room.cases,runs,caught:s.caught,alarms:s.alarms};
});
process.stdout.write(JSON.stringify(out));
"""


def low(v):
    return ' '.join(str(v).split()).lower()


def number(v):
    v = re.sub('[^A-Z0-9]', '', v.upper())
    return v[:-1] if re.search(r'\d[A-Z]$', v) else v


def half_up(paise, rate):
    return (paise * rate * 2 + 100) // 200


def edits(a, b):
    table = {(i, 0): i for i in range(len(a) + 1)} | {(0, j): j for j in range(len(b) + 1)}
    for i, x in enumerate(a, 1):
        for j, y in enumerate(b, 1):
            table[i, j] = min(table[i-1, j] + 1, table[i, j-1] + 1, table[i-1, j-1] + (x != y))
    return table[len(a), len(b)]


def flags(control, n, rows, genuine_names, cfg, only=None):
    """Return the positions in rows that a control flags."""
    found = set()
    for i, r in enumerate(rows):
        if only and i not in only:
            continue
        peers = [x for j, x in enumerate(rows) if j != i and low(x['vendor']) == low(r['vendor'])]
        small = r['total'] < cfg['limit']
        gap = lambda x: abs(x['posted_date'] - r['posted_date'])
        if control == 'dupExact':
            hit = any(low(x['invoice']) == low(r['invoice']) for x in peers)
        elif control == 'dupPlain':
            hit = any(number(x['invoice']) == number(r['invoice']) for x in peers)
        elif control == 'dupAmount':
            hit = any(x['total'] == r['total'] and gap(x) <= n for x in peers)
        elif control == 'limit':
            hit = not small and r['approved_by'] != cfg['senior']
        elif control == 'nearLimit':
            hit = small and (cfg['limit'] - r['total']) * 100 <= cfg['limit'] * n
        elif control == 'split':
            near = [x['total'] for x in peers if x['total'] < cfg['limit'] and gap(x) <= n]
            hit = small and bool(near) and sum(near) + r['total'] >= cfg['limit']
        elif control == 'duties':
            hit = r['entered_by'] == r['approved_by']
        elif control == 'sums':
            hit = abs(half_up(r['taxable'], r['rate']) - r['gst']) > n * 100 or abs(r['taxable'] + r['gst'] - r['total']) > n * 100
        elif control == 'rate':
            hit = r['rate'] != r['agreed_rate']
        elif control == 'order':
            hit = r['po_value'] is not None and (r['taxable'] - r['po_value']) * 100 > r['po_value'] * n
        elif control == 'orderSum':
            billed = sum(x['taxable'] for x in rows if x['po'] == r['po'])
            hit = bool(r['po']) and (billed - r['po_value']) * 100 > r['po_value'] * n
        elif control == 'bankFile':
            hit = r['paid_to'] != r['bank_on_file']
        elif control == 'bankNew':
            before = {x['paid_to'] for x in peers if (x['posted_date'], x['id']) < (r['posted_date'], r['id'])}
            hit = bool(before) and r['paid_to'] not in before
        elif control == 'lookalike':
            me = low(r['vendor'])
            hit = len(me) > 4 and any(edits(me, o) <= n for o in genuine_names if o != me and len(o) > 4)
        elif control == 'cutoff':
            hit = r['posted_date'] <= cfg['periodEnd'] < r['received_date']
        elif control == 'early':
            hit = r['paid_date'] < r['received_date']
        elif control == 'weekend':
            hit = (date(1970, 1, 1) + timedelta(days=r['posted_date'])).isoweekday() > 5
        else:
            raise SystemExit('No second definition for ' + control)
        if hit:
            found.add(i)
    return found


html = ROOT / 'ControlCrashTest.html'
books = json.loads(subprocess.run(['node', '-e', DUMP, str(html), *map(str, BOOKS)], capture_output=True, text=True, check=True).stdout)
checked = 0
for item in books:
    rows, cfg = item['book']['rows'], item['book']['settings']
    names = {low(r['vendor']) for r in rows}
    # The starter set is seven named controls. Total it here without the app's scoring code.
    caught, alarms = set(), set()
    for run in item['runs']:
        clean = {rows[i]['id'] for i in flags(run['id'], run['value'], rows, names, cfg)}
        if clean != set(run['noise']):
            raise SystemExit(f"Book {item['seed']}: false alarms differ for {run['id']} {run['value']}")
        for c, hit in zip(item['cases'], run['hits']):
            planted = [r for r in rows if r['id'] not in c['removed']] + c['added']
            size = len(c['added'])
            touched = set(range(len(planted) - size, len(planted)))
            mine = bool(flags(run['id'], run['value'], planted, names, cfg, touched)) and c['source']['id'] not in clean
            if mine != hit:
                raise SystemExit(f"Book {item['seed']}, case {c['no']}: {run['id']} {run['value']} says {hit}, second check says {mine}")
            checked += 1
            if mine and STARTER.get(run['id'], '') == run['value']:
                caught.add(c['no'])
        if STARTER.get(run['id'], '') == run['value']:
            alarms |= clean
    if (len(caught), len(alarms)) != (item['caught'], item['alarms']):
        raise SystemExit(f"Book {item['seed']}: starter totals differ")
    print(f"Book {item['seed']}: {len(item['cases'])} cases, {len(item['runs'])} control settings agree. Starter set {item['caught']} caught, {item['alarms']} false alarms.")
print(f'{checked:,} verdicts agree.')
