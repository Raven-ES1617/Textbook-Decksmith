# Textbook Decksmith

PWA for phone and desktop that:

- accepts a textbook photo or a PDF page;
- can work with OCR or with manually pasted text;
- preprocesses the page locally with `Balanced`, `Otsu`, and `Adaptive` image variants;
- sends OCR requests through OpenRouter vision models;
- builds Quizlet cards from unique words;
- supports an optional verification pack for glossary hints and word suggestions;
- exports `term<TAB>definition` text for the official Quizlet import flow.

## Current flow

1. Choose `OCR` or `manual text`.
2. If OCR is selected, upload an image or PDF, then run local preprocessing plus OpenRouter OCR.
3. Review the text and use find/replace if needed.
4. Select unique words in alphabetical order.
5. Generate or edit cards.
6. Export TSV and open `https://quizlet.new`.

## Commands

```bash
npm install
npm run dev
npm test
npm run lint
npm run build
npm run dist:desktop
npm run dist:android
```

## Release outputs

- `npm run dist:desktop`
  - creates `release/desktop/Textbook-Decksmith-windows-x64.zip`
  - this is a portable Windows build
- `npm run dist:android`
  - creates `release/android/Textbook-Decksmith-android-debug.apk`
  - also creates `release/android/Textbook-Decksmith-android-debug.zip`
  - this is a local Android build that can be copied to a phone and installed directly

## Verification pack

Supported formats:

- `TXT` corpus text
- `TSV` or `CSV` glossary text
- `JSON` like `{ "word": "translation" }`

If a line looks like `word<TAB>translation` or `word - translation`, the app can reuse that translation for `translationRu`.

## Notes

- PDF import currently renders the first page.
- Quizlet export uses the official import flow, not an unofficial API.
- OCR depends on the OpenRouter model selected on the OCR step.
- Current free defaults are `google/gemma-3-27b-it:free` for OCR and `qwen/qwen3-next-80b-a3b-instruct:free` for card enrichment.
- Desktop release works locally on Windows without hosting.
- Android release works locally from a copied APK without hosting.

## Main files

- `src/lib/preprocess.ts`: local image preprocessing
- `src/lib/ocr.ts`: OpenRouter vision OCR client
- `src/lib/verification.ts`: corpus and word suggestion logic
- `src/lib/parser.ts`: unique-word extraction and draft card building
- `src/lib/enrichmentClient.ts`: OpenRouter card enrichment
- `src/pages/*`: step-by-step UI
