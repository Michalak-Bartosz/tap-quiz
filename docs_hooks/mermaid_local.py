"""Material loads Mermaid from unpkg.com (unpinned @11) when a page has a diagram. The docs promise no external CDN, so
after the build this hook copies the npm-pinned mermaid.min.js (devDependency `mermaid`) into the site and points
Material's bundle at that copy, resolved from site_url (so it works for the /docs/ and /docs/pl/ pages alike)."""

import re
import shutil
from pathlib import Path
from urllib.parse import urlparse

CDN_URL = 'https://unpkg.com/mermaid@11/dist/mermaid.min.js'
SOURCE = Path('node_modules/mermaid/dist/mermaid.min.js')


def on_post_build(config, **kwargs):
    site_dir = Path(config['site_dir'])
    if not SOURCE.is_file():
        raise FileNotFoundError(f'{SOURCE} not found: run `npm ci` before building the docs')
    target = site_dir / 'assets' / 'vendor' / 'mermaid.min.js'
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(SOURCE, target)
    base = urlparse(config['site_url'] or '/').path.rstrip('/')
    patched = 0
    for bundle in (site_dir / 'assets' / 'javascripts').glob('bundle.*.min.js'):
        text = bundle.read_text(encoding='utf-8')
        if CDN_URL in text:
            bundle.write_text(text.replace(CDN_URL, f'{base}/assets/vendor/mermaid.min.js'), encoding='utf-8')
            patched += 1
    if not patched:
        raise RuntimeError('Material no longer references the Mermaid CDN URL: update docs_hooks/mermaid_local.py')
