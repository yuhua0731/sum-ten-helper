"""Assemble the offline page from its sources and embedded assets."""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'


def read(name):
    return (SRC / name).read_text(encoding='utf-8')


def embed(data):
    return json.dumps(data, separators=(',', ':'))


board = [[int(d) for d in line] for line in read('sample.txt').splitlines()]
app = read('app.js').replace('[] /* SAMPLE */', embed(board))
app = app.replace('{} /* SAVED */', embed(json.loads(read('sample-route.json'))))
wasm = base64.b64encode((SRC / 'solve.wasm').read_bytes()).decode('ascii')
worker = read('worker.js').replace('WASM_BINARY', wasm)
modules = [read('model.js'), read('findGrid.js'), read('recognize.js'), app]
page = read('page.html').replace('/* STYLE */', read('style.css'))
page = page.replace('/* MODULES */', '\n'.join(modules)).replace('/* WORKER */', worker)
(ROOT / 'index.html').write_text(page, encoding='utf-8')
