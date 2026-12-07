#!/usr/bin/env python3
"""Internal source consistency checks, not independent philological validation."""
from pathlib import Path
import json,re,collections
p=Path(__file__).resolve().parents[1]
bank=json.loads((p/'questions.json').read_text(encoding='utf-8'))
lines=(p/'Απαντήσεις_και_παραπομπές.txt').read_text(encoding='utf-8').splitlines()
headers={}
for i,line in enumerate(lines):
    m=re.match(r'^((?:THU|XEN)-\d+-\d+) \[',line)
    if m:
        assert m[1] not in headers, f'Duplicate source record {m[1]}'
        headers[m[1]]=i
assert len(bank)==len(headers)==170
assert {q['id'] for q in bank}==set(headers)
assert collections.Counter(q['type'] for q in bank)=={'true_false':70,'single_select':65,'matching':35}
for q in bank:
    expected=[f"{q['id']} [{q['type']}] (Φύλλο, σ. {q['sourcePage']})",q['question'],f"Απάντηση: {q['options'][q['answer']]}",f"Επεξήγηση: {q['explanation']}",f"Πηγή: {q['bookRef']}"]
    i=headers[q['id']]
    assert lines[i:i+5]==expected, f"Source mismatch: {q['id']}"
    assert q['sourceUrl']=='https://ebooks.edu.gr/ebooks/v/html/8547/2662/Archaioi-Ellines-Istoriografoi_A-Lykeiou_html-empl/indexab.html'
    assert len(set(q['options']))==len(q['options']), f"Repeated identical option: {q['id']}"
version=(p/'VERSION').read_text().strip()
assert re.fullmatch(r'\d+\.\d+(?:\.\d+)?',version)
assert f'version: "{version}"' in (p/'CITATION.cff').read_text()
assert f'(v{version})' in (p/'README.md').read_text()
assert f'v{version}' in (p/'index.html').read_text()
assert (p/f'RELEASE_NOTES_v{version}.md').is_file()
print(f'v{version}: 170/170 answer and reference records match, metadata consistent')
