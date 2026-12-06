# QSlice

Turn your own two-column exam PDFs into interactive, resettable quizzes. Fully on-device, fully offline.

> Status: early development (Phase 4 done; Phase 5A adds on-device OCR for scanned PDFs on Android native builds).

## What it does

Import a digital exam PDF from your phone. QSlice splits the two-column layout into
questions, matches them with the answer key, and lets you solve them one by one with instant
feedback. Reset and retry as often as you like; your history stays.

- Focus mode (one question) and List mode
- Instant correct/incorrect feedback
- History-preserving reset
- Quick in-app fix when a question is parsed wrong

## How it works

```
+-----------+     +-------------------+     +----------------+     +--------+     +------------------+
| Local PDF | --> | Offline Extractor | --> | Pure TS Parser | --> | SQLite | --> | Interactive Quiz |
| (device)  |     | (pdf.js, coords)  |     | (Vitest-tested)|     | (local)|     | (Expo / RN)      |
+-----------+     +-------------------+     +----------------+     +--------+     +------------------+
```

The parser core (`src/core/parser`) has no React Native or Expo dependency, so it is
unit-tested in isolation with synthetic data.

## Privacy & Copyright

- Your files never leave your device. No server, no account, no analytics.
- The app ships with no exam content. You import only files you already own.
- This repository contains no real exam PDFs or questions; tests use synthetic data only.

## Scanned PDFs (Android)

PDFs without a text layer are read by an on-device OCR (Android `PdfRenderer` + bundled ML Kit
Latin model, no network, no Play Services download). It lives in the local Expo module
`modules/qslice-ocr` and needs a native build; Expo Go cannot run it and shows a notice instead.

```
npx expo run:android   # builds and installs on a USB-connected device (JDK 17+, Android SDK)
```

The generated `android/` folder is git-ignored (Expo CNG); `modules/qslice-ocr/` is source.

## Tech Stack

React Native (Expo), TypeScript, `expo-sqlite`, pure-TypeScript parser, offline `pdf.js`, Vitest.

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Repo & Specs | Done |
| 2 | Pure-TS Parser + Synthetic Tests | Done |
| 3 | Expo Skeleton + SQLite | Done |
| 4 | Offline PDF Bridge + Quiz UI | Done (4A import, 4B quiz UI, 4C paper & ink design, TR/EN, one-tap flow, welcome + sample test, 25 MB import limit) |
| 5A | Native Android build + on-device OCR for scanned PDFs | In progress |
| 5 | Polish & Release Prep | Planned |

See [docs/SPEC.md](docs/SPEC.md) for the full specification and non-goals.

## License

To be decided. All rights reserved until a license is added.
