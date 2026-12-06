// Switches the game from Google's TEST ads to your real AdMob ids, everywhere at once:
// src/config.ts (unit ids + testing:false), Android strings.xml, iOS Info.plist, docs/app-ads.txt.
//   node tools/set-admob.mjs <androidAppId> <banner> <interstitial> <rewarded>
// Example:
//   node tools/set-admob.mjs ca-app-pub-1234567890123456~1111111111 ca-app-pub-1234567890123456/2222222222 ca-app-pub-1234567890123456/3333333333 ca-app-pub-1234567890123456/4444444444
// iOS ids (optional, later): add --ios <iosAppId> <banner> <interstitial> <rewarded>
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const iosAt = args.indexOf('--ios');
const and = iosAt >= 0 ? args.slice(0, iosAt) : args;
const ios = iosAt >= 0 ? args.slice(iosAt + 1) : null;

const APP = /^ca-app-pub-\d{16}~\d{10}$/;
const UNIT = /^ca-app-pub-\d{16}\/\d{10}$/;
function check(list, label) {
  if (list.length !== 4 || !APP.test(list[0]) || !list.slice(1).every((u) => UNIT.test(u))) {
    console.error(`✗ ${label}: need 4 ids: appId (with ~) then banner, interstitial, rewarded (with /)`);
    process.exit(1);
  }
}
check(and, 'android');
if (ios) check(ios, 'ios');
const pub = and[0].match(/ca-app-pub-(\d{16})/)[1];

const edit = (file, fn) => {
  const f = resolve(root, file);
  const before = readFileSync(f, 'utf8');
  const after = fn(before);
  if (after === before) console.log('· unchanged', file);
  else {
    writeFileSync(f, after);
    console.log('✓', file);
  }
};
const units = (s, block, [, banner, inter, rew]) =>
  s.replace(new RegExp(`(${block}: \{[^}]*?banner: ')[^']+(',[^}]*?interstitial: ')[^']+(',[^}]*?rewarded: ')[^']+`), `$1${banner}$2${inter}$3${rew}`);

edit('src/config.ts', (s) => {
  s = s.replace(/testing: true/, 'testing: false');
  s = units(s, 'android', and);
  if (ios) s = units(s, 'ios', ios);
  return s;
});
edit('android/app/src/main/res/values/strings.xml', (s) => s.replace(/(<string name="admob_app_id">)[^<]+/, `$1${and[0]}`));
if (ios) edit('ios/App/App/Info.plist', (s) => s.replace(/(<key>GADApplicationIdentifier<\/key>\s*<string>)[^<]+/, `$1${ios[0]}`));
edit('docs/app-ads.txt', () => `google.com, pub-${pub}, DIRECT, f08c47fec0942fa0\n`);
console.log('\nDone. Now build: npm run build && npx cap sync && (cd android && gradlew bundleRelease)');
