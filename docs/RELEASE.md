# Android release

## Smart Repair Worker

```
cd worker
npm install
npx wrangler login
npx wrangler secret put OPENAI_API_KEY   # paste the key at the prompt; never write it to a file
npx wrangler deploy                      # prints https://qslice-repair.<subdomain>.workers.dev
```

`WORKER_URL` in `src/config/aiRepair.ts` must hold that `https://` URL. Run `npx wrangler deploy` again after every
change under `worker/`. Set a monthly budget on the OpenAI project: the client header is not a secret and the rate limit only slows abuse.

## Build

`android/` must be regenerated so that the ads configuration is applied and the old INTERNET permission removal
disappears. `--clean` deletes `android/`: first move any `QSLICE_UPLOAD_*` lines from `android/gradle.properties` to
`~/.gradle/gradle.properties`, and keep a copy of `android/local.properties`.

```
npx expo prebuild --platform android --clean
cd android
./gradlew bundleRelease "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"
```

The larger Metaspace avoids a lint out-of-memory failure in `lintVitalAnalyzeRelease`.

After the build, check the merged manifest (`android/app/build/intermediates/merged_manifests/release/`) for
`INTERNET` and the Unity Ads entries. Test a rewarded ad and one repair with the minified release build.

## Unity Ads

- `app-ads.txt` in `website/public/` holds the Unity Ads lines (updated 2026-12-17); the former Google line is gone.
  Re-copy the list from the Unity dashboard if Unity changes it.
- Ad networks fetch `app-ads.txt` from the root of the developer website domain listed on the Play listing, so
  the file must be reachable at `https://muhammedesatdemir.github.io/app-ads.txt`. This repo's Pages site is a project
  site served under `/qparse-mobile/`, so that root URL needs the Play developer website set to the root domain
  and the file published there (a `muhammedesatdemir.github.io` user-site repo or a custom domain).
- No consent screen is built in yet; re-check EEA, UK and Switzerland requirements before widening distribution.

Output: `android/app/build/outputs/bundle/release/app-release.aab`.

Windows note: the SDK's bundled `ninja` is not long-path aware. Use a newer ninja and cmake outside the repo
(for example `C:\qs-tools\cmake`) and point `android/local.properties` at it with `cmake.dir=...`.
`android/` is generated and git-ignored; recreate `local.properties` after a clean prebuild.

## Signing

A generated project signs `release` with the debug key. That `.aab` is fine for a local check but Google Play will
not accept it as your permanent app key. Create an upload keystore once and keep it out of the repo:

```
keytool -genkeypair -v -storetype PKCS12 -keystore qslice-upload.keystore -alias qslice-upload -keyalg RSA -keysize 2048 -validity 10000
```

Keep the file and its passwords in a password manager or another safe place, and back them up: losing them blocks updates
(Play App Signing can reset an upload key, but only through a support request).

Pass them to Gradle without writing them into the repo, e.g. in `~/.gradle/gradle.properties`:

```
QSLICE_UPLOAD_STORE_FILE=C:/path/to/qslice-upload.keystore
QSLICE_UPLOAD_KEY_ALIAS=qslice-upload
QSLICE_UPLOAD_STORE_PASSWORD=...
QSLICE_UPLOAD_KEY_PASSWORD=...
```

The config plugin `plugins/withReleaseSigning.js` (listed in `app.json`) adds a `release` signing config that reads
these properties and points `buildTypes.release` at it on every `prebuild`, so nothing needs patching by hand.
`*.keystore` and `*.jks` are git-ignored.

Keep the properties in `~/.gradle/gradle.properties`, not in `android/gradle.properties`: `prebuild --clean` recreates
`android/` and would delete them. If they are missing, Gradle prints a warning and the release bundle is not signed
with your key. Verify any bundle before uploading:

```
keytool -printcert -jarfile android/app/build/outputs/bundle/release/app-release.aab
```

The owner must be your upload certificate, not `CN=Android Debug`.

## Play Console

1. Create the app, enable Play App Signing, upload the signed `.aab` to an internal testing track.
2. Fill the store listing from `docs/STORE_LISTING.md`, set the privacy policy URL, complete Data safety and content rating.
3. Bump `version` and `android.versionCode` in `app.json` for every upload.
