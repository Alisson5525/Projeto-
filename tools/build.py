"""Empacota o addon: dist/Solaris.mcaddon (BP + RP) e um .mcpack de cada pacote."""
import json, os, sys, zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PACKS = os.path.join(ROOT, 'packs')
DIST = os.path.join(ROOT, 'dist')
os.makedirs(DIST, exist_ok=True)

def add_dir(z, folder, arc_prefix):
    for base, _dirs, files in os.walk(folder):
        _dirs.sort()
        for name in sorted(files):
            full = os.path.join(base, name)
            rel = os.path.relpath(full, folder).replace(os.sep, '/')
            z.write(full, f'{arc_prefix}/{rel}' if arc_prefix else rel)

version = json.load(open(os.path.join(PACKS, 'Solaris_BP', 'manifest.json')))['header']['version']
tag = '.'.join(map(str, version))
out = os.path.join(DIST, 'Solaris.mcaddon')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for p in ('Solaris_BP', 'Solaris_RP'):
        add_dir(z, os.path.join(PACKS, p), p)
for p in ('Solaris_BP', 'Solaris_RP'):
    with zipfile.ZipFile(os.path.join(DIST, f'{p}.mcpack'), 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        add_dir(z, os.path.join(PACKS, p), '')
print(f'versao {tag}: {out} ({os.path.getsize(out) // 1024} KB)')
