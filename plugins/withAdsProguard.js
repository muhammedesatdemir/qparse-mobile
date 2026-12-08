/**
 * R8 keep rules for the ads SDK, added to android/app/proguard-rules.pro on every `expo prebuild`.
 * The SDKs ship their own consumer rules; these also keep what is only reached by reflection.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

/** Each block is added once, found again by its first line. */
const BLOCKS = [
  `# QSlice: Google Mobile Ads
-keep class io.invertase.googlemobileads.** { *; }
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.android.ump.** { *; }
`,
  // The ads SDK brings WorkManager, which starts with the app and builds its Room database by reflection.
  // R8 full mode drops constructors unless a rule names them: without these the release build crashes on launch.
  `# QSlice: WorkManager, Room and App Startup
-keep class * extends androidx.work.Worker { public <init>(...); }
-keep class * extends androidx.work.InputMerger { public <init>(); }
-keep class * extends androidx.room.RoomDatabase { public <init>(); }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep @androidx.room.Entity class *
-dontwarn androidx.room.paging.**
-keep class androidx.startup.** { *; }
`,
];

const addRules = (source) =>
  BLOCKS.reduce((text, block) => (text.includes(block.split('\n')[0]) ? text : `${text}\n${block}`), source);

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
