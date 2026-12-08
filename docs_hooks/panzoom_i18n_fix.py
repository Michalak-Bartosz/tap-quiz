"""mkdocs-panzoom-plugin pops some of its own options in on_config, so it fails when mkdocs-static-i18n runs the
config event again for every language. This hook runs before the plugins and puts the (default) options back."""

from mkdocs.plugins import event_priority  # noqa: E402

_POPPED_DEFAULTS = {
    'mermaid': True,
    'images': False,
    'exclude': [],
    'include_selectors': [],
    'exclude_selectors': [],
}


@event_priority(100)
def on_config(config, **kwargs):
    plugin = config.plugins.get('panzoom')
    if plugin is not None:
        for key, value in _POPPED_DEFAULTS.items():
            plugin.config[key] = value
    return config


def on_pre_build(config, **kwargs):
    """The plugin also appends its CSS/JS on every config event; keep each asset once."""
    for key in ('extra_css', 'extra_javascript'):
        seen: list = []
        for item in config[key]:
            if str(item) not in {str(s) for s in seen}:
                seen.append(item)
        config[key] = seen
