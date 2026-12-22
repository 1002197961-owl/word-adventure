# My A-Z Word Adventure

Static bilingual personal dictionary, served by GitHub Pages.

## Missing-word suggestions

- After 1.2 seconds with no dictionary match, a dialog looks up the typed word. Enter can request an exact lookup even when partial matches exist.
- MyMemory supplies an English–Hebrew translation (Hebrew input also supports the reverse direction). Free Dictionary API provides optional English definitions. Both requests omit credentials and referrer; only the search term is sent, never the learner's name or saved dictionary.
- Suggested categories use the existing category list, related dictionary entries and conservative lexical rules. The UI labels them as suggestions and allows edits. If no existing category fits, a matching topic can be proposed as a new group (for example cactus → Plants), or the learner can name a new group. The new group is staged until the word is saved; cancellation creates nothing. Custom groups are restored from localStorage and included in backup/export/import. A normalized existing name reuses its group instead of creating a duplicate.
- One click adds the reviewed word to `dict.mine` in this device's localStorage. Words are personal to that device, not published to the shared base vocabulary. Export in Settings backs them up.
- Debounce, per-session cache, timeout, abort, duplicate checks and filter checks avoid unnecessary lookups or repeated additions. Outages, translation quotas and storage failures show explicit recovery options without inventing a translation or reporting a false save.

Services: [MyMemory API](https://mymemory.translated.net/doc/spec.php), [Free Dictionary API](https://dictionaryapi.dev/). No paid API or API key is required. Public services may impose availability or quota limits; category inference continues locally if the optional definition service fails.

## Validation

With Node >=20.19: `npm install` then `npm test`.

The tests cover translation validation, reverse lookup, category suggestions, provider failure and quotas, cancellation, one-click saving/reload, edits, duplicates and hidden matches under category filters. DOM interaction tests use mocked network responses so they do not consume the public translation quota.

Serve the root with any static HTTP server; no build step is required.
