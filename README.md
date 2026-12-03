# Prompt Drift Check

A free, 100% local tool to compare two LLM checkpoint outputs side-by-side and catch silent regressions before they hit production:

- **Strict JSON check** (catches markdown ```json fences and conversational wrappers)
- **Required key validation** (spots dropped fields)
- **Value type drift** (catches `number` → `string` schema changes)
- **Verbosity drift** (flags sudden word-count spikes or truncation)

## Run Locally

Open `index.html` in your browser, or run:

```bash
python3 -m http.server 8000
```

No backend, no API keys stored, and no data leaves your browser.

## License

MIT
