"""Run offline Russian/English UI checks against the specified release HTML."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

from webkit_gtk import LocalBrowser

ROOT = Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('html', nargs='?', type=Path, default=ROOT/'releases/1.5.0.html')
parser.add_argument('--report',type=Path)
args=parser.parse_args()
path=args.html.resolve()
cases=(ROOT/'qa/locale-smoke.js').read_text(encoding='utf-8')
results=[]
with tempfile.TemporaryDirectory() as profile:
    for key in ('XDG_CACHE_HOME','XDG_CONFIG_HOME','XDG_DATA_HOME'):
        os.environ[key]=profile
    view=LocalBrowser()
    view.read_uri(view.view,path.as_uri().encode())
    view.document_ready()
    for phase in ('desktop','reopen','mobile360','mobile390'):
        if phase=='reopen':
            view.reload(view.view)
            view.document_ready()
        if phase.startswith('mobile'):
            width=int(phase[6:])
            view.resize(view.window,width,820)
            view.until(lambda: int(view.js('window.innerWidth'))==width)
        results.extend(view.cases(cases,path.stem,phase))
    if path.stem in ('1.3.3', '1.3.4', '1.3.5', '1.3.6', '1.3.7', '1.3.8','1.4.0','1.4.1','1.5.0'):
        auth=(ROOT/'qa/auth-smoke.js').read_text(encoding='utf-8')
        phases=['auth-memory','auth-persist','auth-restore','auth-forget']
        if path.stem in ('1.3.5','1.3.6','1.3.7','1.3.8','1.4.0','1.4.1','1.5.0'): phases+=['auth-secret','auth-export']
        for phase in phases:
            view.reload(view.view);view.document_ready()
            if phase=='auth-export':
                view.js((ROOT/'qa/garage-test-transport.js').read_text(encoding='utf-8'))
            results.extend(view.cases(auth,path.stem,phase))
    version='WebKitGTK '+view.version()
    view.destroy(view.window)
for case in results:
    print('PASS' if case['ok'] else 'FAIL',case['case'],case.get('detail',''))
if args.report:
    args.report.write_text(json.dumps({'engine':version,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'results':results},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(version,sum(r['ok'] for r in results),'/',len(results))
raise SystemExit(int(any(not r['ok'] for r in results)))
