/**
 * Keeps release builds signed with the upload key after every `expo prebuild`.
 * The generated android/app/build.gradle signs release with the debug key; Google Play rejects that.
 * Credentials are read from Gradle properties (QSLICE_UPLOAD_*), never stored in the repo.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_SIGNING = `        release {
            if (project.hasProperty('QSLICE_UPLOAD_STORE_FILE')) {
                storeFile file(QSLICE_UPLOAD_STORE_FILE)
                storePassword QSLICE_UPLOAD_STORE_PASSWORD
                keyAlias QSLICE_UPLOAD_KEY_ALIAS
                keyPassword QSLICE_UPLOAD_KEY_PASSWORD
            } else {
                logger.warn('QSLICE_UPLOAD_* properties are missing: the release build will not be signed for Google Play.')
            }
        }
`;

/** Pure text transform so it can be applied to an existing file as well as from the plugin. */
function patchAppBuildGradle(source) {
  if (source.includes('QSLICE_UPLOAD_STORE_FILE')) return source;
  const withBlock = source.replace(/(signingConfigs\s*\{\n)/, `$1${RELEASE_SIGNING}`);
  const patched = withBlock.replace(/(buildTypes\s*\{[\s\S]*?\n\s*release\s*\{[^}]*?)signingConfig signingConfigs\.debug/, '$1signingConfig signingConfigs.release');
  if (patched === withBlock || withBlock === source) {
    throw new Error('withReleaseSigning: could not patch android/app/build.gradle (template changed).');
  }
  return patched;
}

module.exports = (config) =>
  withAppBuildGradle(config, (mod) => {
    mod.modResults.contents = patchAppBuildGradle(mod.modResults.contents);
    return mod;
  });
module.exports.patchAppBuildGradle = patchAppBuildGradle;
