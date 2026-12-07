import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** A missing keep rule only shows up in minified release builds, so guard the wiring here. */
const ANDROID_DIR = join(__dirname, '../../modules/qslice-ocr/android');
const read = (name: string) => readFileSync(join(ANDROID_DIR, name), 'utf8');

describe('qslice-ocr R8 rules', () => {
  it('ships its consumer rules with the module', () => {
    expect(read('build.gradle')).toMatch(/consumerProguardFiles\s+['"]consumer-rules\.pro['"]/);
  });

  it('keeps the constructors of ML Kit component registrars', () => {
    expect(read('consumer-rules.pro')).toMatch(
      /-keep class \* implements com\.google\.firebase\.components\.ComponentRegistrar\s*\{\s*public <init>\(\);\s*\}/,
    );
  });
});
