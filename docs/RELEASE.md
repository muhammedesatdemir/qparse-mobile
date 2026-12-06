# Android release

## Build

```
npx expo prebuild --platform android
cd android
./gradlew bundleRelease
```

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

then reference these properties in the `release` `signingConfig` of `android/app/build.gradle` after prebuild
(`*.keystore` and `*.jks` are git-ignored).

## Play Console

1. Create the app, enable Play App Signing, upload the signed `.aab` to an internal testing track.
2. Fill the store listing from `docs/STORE_LISTING.md`, set the privacy policy URL, complete Data safety and content rating.
3. Bump `version` and `android.versionCode` in `app.json` for every upload.
