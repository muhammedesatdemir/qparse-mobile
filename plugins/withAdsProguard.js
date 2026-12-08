/**
 * R8 keep rules for the ads SDK, added to android/app/proguard-rules.pro on every `expo prebuild`.
 * The SDKs ship their own consumer rules; these also keep what is only reached by reflection.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARKER = '# QSlice: Google Mobile Ads';
const RULES = `
${MARKER}
-keep class io.invertase.googlemobileads.** { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
`;

const addRules = (source) => (source.includes(MARKER) ? source : `${source}${RULES}`);

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (mod) => {
      const file = path.join(mod.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      fs.writeFileSync(file, addRules(fs.readFileSync(file, 'utf8')));
      return mod;
    },
  ]);
module.exports.addRules = addRules;
