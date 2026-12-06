# QSlice website

Static, bilingual (EN/TR) site. Isolated from the app: no npm, no bundler, not part of Metro/Gradle/Vitest/tsc.

- `public/` is the deployable output (committed). Deployed by `.github/workflows/deploy-pages.yml`.
- `content.py` holds all copy (EN, TR, privacy). `build.py` renders HTML, JSON-LD, sitemap, robots, llms files: `python build.py` (stdlib only).
- `tools/images.py <source_dir>` regenerates optimized WebP/PNG assets (needs Pillow).

GitHub Pages setting: repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Site URL: https://muhammedesatdemir.github.io/qparse-mobile/ , privacy: .../privacy/
