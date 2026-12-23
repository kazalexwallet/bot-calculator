#!/usr/bin/env python3
"""Build a self-contained offline renderer. The committed HTMLs remain immutable unless --replace."""
import argparse
import base64
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

ROOT=Path(__file__).resolve().parents[1]
VERSIONS=['1.3.0','1.3.1','1.3.2','1.3.3','1.3.4','1.3.5','1.3.6','1.3.7','1.3.8','1.4.0','1.4.1','1.5.0','1.5.0_laser_fix','1.6.0']

def script_json(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('<','\\u003c')

def initial_garage(model):
    with (ROOT/'data/garage.csv').open(encoding='utf-8',newline='') as stream:
        rows=list(csv.reader(stream))
    data=json.dumps(dict(snapshot=model,rows=rows),ensure_ascii=False)
    return json.loads(subprocess.check_output(['node',str(ROOT/'tools/garage-seed.cjs')],input=data,text=True))

def build(ver,model):
    archived_hashes={'1.5.0_laser_fix':'83408a8bd2b2006d08c1a516d306f1679dae03ff06697fd7ee7e3b4e646b7c22','1.5.0':'0ba5302634897a622eb13f76ae092175092c1061d23389390c0c879fd516d55a','1.4.1':'6556d61bc7906cec734d6da4ecdfe7d4b71ed66178d6a72346e533f9ac49e9e2','1.4.0':'800abed31f1a0225aa78db51916b42350c87656a6a8e8e3c8cb4ab424c5c612f','1.3.8':'74e585358c4ec214dfe8778ffe939855457528c2d628d847e33809d4206184a9','1.3.7':'c74417bc0d10ed8c32ad0cd7807633c9bd9dace5081fa2ed150f205625eec649','1.3.6':'8d555052e66d2119bfec608222432c6a93c534e5f6328eead61b177fc277297b','1.3.5':'45bee3fcd4bc3fbb489f1f8c503174937a684a43e5f2d8cca0a2be082f347745','1.3.4':'6d7b4cc61a6619f01890037974b5a3a30866250349404733f3ab483e68b8fac9','1.3.3':'ece2381111b72ee1e764dd81808b9806897159fdf7422f112aa96f70daa7bd41','1.3.2':'377a95468d11b0a2bcd7331ddc3d25cefec9af3b026e4dd207f8618da49917be','1.3.0':'fbdf4d78ce1c51ef76f117e51eecdeba2763c8551e87c1763fbbcede73bfbde5','1.3.1':'df8fe5e50780df5e3a895d444a5582877b13c963d4421a4603a902b7073e8a86'}
    if ver in archived_hashes:
        archived=(ROOT/'releases'/f'{ver}.html').read_bytes()
        if hashlib.sha256(archived).hexdigest()!=archived_hashes[ver]:
            raise ValueError(f'Нарушена целостность архивной версии {ver}')
        return archived.decode('utf-8')
    def load(name):
        return (ROOT/'work'/name).read_text(encoding='utf-8')
    schema=json.loads((ROOT/'data/schema.json').read_text(encoding='utf-8'))
    mounts=json.loads((ROOT/'data/mounts.json').read_text(encoding='utf-8'))
    globals_js='globalThis.BOT_RELEASE='+script_json(ver)+'; globalThis.BOT_SCHEMA='+script_json(schema)+'; globalThis.BOT_MOUNTS='+script_json(mounts)+';'
    globals_js+=' globalThis.BOT_INITIAL_GARAGE='+script_json(initial_garage(model))+';'
    globals_js+=' globalThis.BOT_GAME_LOCALE='+script_json(json.loads((ROOT/'data/locale-game.json').read_text(encoding='utf-8')))+';'
    globals_js+=' globalThis.BOT_LOCALE_EXTRA='+script_json(json.loads((ROOT/'data/locale-extra.json').read_text(encoding='utf-8')))+';'
    thumbnails={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode('ascii')
                for p in sorted((ROOT/'data/thumbnails').glob('*.webp'))}
    globals_js+=' globalThis.BOT_THUMBNAILS='+script_json(thumbnails)+';'
    scripts=[globals_js]+[load(n) for n in ('engine.js','full-engine.js','garage-codec.js','garage-api.js','sync.js','google-auth.js','locale-main.js','locale-full.js','i18n.js','build-names.js','build-picker.js','full-ui.js','ui.js')]
    if any('</script' in js.lower() for js in scripts):
        raise ValueError('Literal closing script tag in JavaScript')
    return ('<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="color-scheme" content="light"><meta name="referrer" content="no-referrer">'
            '<title>B.O.T. Calculator · Renderer '+ver+'</title><style>'+load('design.css')+'\n'+load('features.css')+'</style></head><body>'+
            load('body.html')+'<script type="application/json" id="model-data">'+script_json(model)+'</script>\n'+
            ''.join('<script>\n'+js+'\n</script>\n' for js in scripts)+'</body></html>\n')

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--version',choices=VERSIONS+['all'],default=VERSIONS[-1])
    parser.add_argument('--snapshot',type=Path,default=ROOT/'data/snapshot.json')
    parser.add_argument('--out',type=Path,default=ROOT/'build',help='Output directory')
    parser.add_argument('--replace',action='store_true',help='Explicitly replace different artifacts in output')
    a=parser.parse_args()
    subprocess.run(['node',str(ROOT/'tools/validate.cjs'),str(a.snapshot)],check=True)
    for source in (ROOT/'work').glob('*.js'):
        subprocess.run(['node','--check',str(source)],check=True)
    model=json.loads(a.snapshot.read_text(encoding='utf-8'))
    a.out.mkdir(parents=True,exist_ok=True)
    for ver in VERSIONS if a.version=='all' else [a.version]:
        content=build(ver,model).encode('utf-8')
        dest=a.out/(ver+'.html')
        if dest.exists() and dest.read_bytes()!=content and not a.replace:
            parser.error(f'{dest} уже существует. Выберите новый каталог для нового выпуска.')
        with tempfile.NamedTemporaryFile(dir=a.out,delete=False) as tmp:
            tmp.write(content)
        Path(tmp.name).replace(dest)
        print(ver,hashlib.sha256(content).hexdigest(),dest)

if __name__=='__main__':
    main()
