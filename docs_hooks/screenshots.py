"""Expands {{shot:name|alt text}} in docs pages into a light and a dark screenshot (Material shows the matching one).

The images are produced by `npm run docs:screenshots` into docs/<lang>/assets/screens/<theme>/<name>.jpg. Names starting
with `player-` are phone screenshots and get a narrower frame. Raw Markdown copies keep the token, which build-docs.sh strips.
"""

import re

_TOKEN = re.compile(r'\{\{shot:([a-z0-9-]+)(?:\|([^}]*))?\}\}')


def on_page_markdown(markdown, page, **kwargs):
    parts = page.file.src_uri.split('/')
    depth = len(parts) - 1
    if parts[0] in ('en', 'pl'):
        depth -= 1
    prefix = '../' * depth  # relative to the source file; MkDocs rewrites it for the built page

    def expand(match):
        name, alt = match.group(1), (match.group(2) or name.replace('-', ' ')).strip()
        kind = 'phone' if name.startswith('player-') else 'screen'
        base = f'{prefix}assets/screens'
        return (
            f'![{alt}]({base}/light/{name}.jpg#only-light){{ .shot .shot-{kind} loading=lazy }}\n'
            f'![{alt}]({base}/dark/{name}.jpg#only-dark){{ .shot .shot-{kind} loading=lazy }}'
        )

    return _TOKEN.sub(expand, markdown)
