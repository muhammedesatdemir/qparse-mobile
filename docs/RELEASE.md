# Android release

## Build

Development builds keep the INTERNET permission (Metro needs it). A release build removes it, so the OS itself
guarantees that the app cannot open network connections (see `app.config.js`). Set `QSLICE_RELEASE=1` for the prebuild:

```
QSLICE_RELEASE=1 npx expo prebuild --platform android      # PowerShell: $env:QSLICE_RELEASE='1'; npx expo prebuild --platform android
cd android
./gradlew bundleRelease "-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1g"
```

The larger Metaspace avoids a lint out-of-memory failure in `lintVitalAnalyzeRelease`. Run `prebuild` again without
`QSLICE_RELEASE` before going back to `npx expo run:android`. `prebuild` also recreates `android/`, so restore `local.properties` afterwards.

After the build, check the merged manifest (`android/app/build/intermediates/merged_manifests/release/`) for the absence of `INTERNET`.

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
