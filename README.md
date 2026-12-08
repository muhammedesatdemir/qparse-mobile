# QSlice

Turn your own two-column exam PDFs into interactive, resettable quizzes. On-device and offline, with an optional cloud Smart Repair.

> Status: v1.2.1. Android release; on-device OCR for scanned PDFs on native builds.

## What it does

Import a digital exam PDF from your phone. QSlice splits the two-column layout into
questions, matches them with the answer key, and lets you solve them one by one with instant
feedback. Reset and retry as often as you like; your history stays.

- Focus mode (one question) and List mode
- Instant correct/incorrect feedback
- History-preserving reset
- Quick in-app fix when a question is parsed wrong
- Turkish and English interface, "About, privacy and limits" screen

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

- Files are read on your device; no account, no first-party analytics. Only if you start Smart Repair are pages sent to a cloud service, at most six pages per repair, up to five repairs per deck depending on its length (see [PRIVACY_POLICY.md](PRIVACY_POLICY.md)).
- Smart Repair uses the Cloudflare Worker in `worker/`; rewarded ads use Google AdMob.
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

## Limitations (v1.0)

- Only text is imported: images, figures and formulas inside questions are dropped.
- Side-by-side or table-style options can be misread.
- Scanned PDFs rely on OCR (Android native builds only) and can contain mistakes; check and edit.
- Answer keys are detected automatically but not always; missing answers can be set by hand.
- Tuned for two-column Turkish exam PDFs.

## Release build (Android)

```
npx expo prebuild --platform android --clean   # regenerates android/ (see docs/RELEASE.md first)
cd android && ./gradlew bundleRelease          # app/build/outputs/bundle/release/app-release.aab
```

Release builds need your own upload keystore (never commit it): see `docs/RELEASE.md`.
Store copy draft: `docs/STORE_LISTING.md`. Privacy policy: [PRIVACY_POLICY.md](PRIVACY_POLICY.md).

## Tech Stack

React Native (Expo), TypeScript, `expo-sqlite`, pure-TypeScript parser, offline `pdf.js`, Vitest.

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Repo & Specs | Done |
| 2 | Pure-TS Parser + Synthetic Tests | Done |
| 3 | Expo Skeleton + SQLite | Done |
| 4 | Offline PDF Bridge + Quiz UI | Done (4A import, 4B quiz UI, 4C paper & ink design, TR/EN, one-tap flow, welcome + sample test, 25 MB import limit) |
| 5A | Native Android build + on-device OCR for scanned PDFs | Done |
| 5B | Icon & splash, privacy policy, license, About screen, release `.aab` | Done (v1.0.0); upload keystore and Play Console upload pending |

See [docs/SPEC.md](docs/SPEC.md) for the full specification and non-goals.

## License

Apache License 2.0, see [LICENSE](LICENSE).
