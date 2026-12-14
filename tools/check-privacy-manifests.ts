/**
 * iOSのプライバシーマニフェスト（PrivacyInfo.xcprivacy）が、AppleのTN3181のtrackingの規則に合うかを確かめる。
 * 1.4.0（ビルド26）は、`NSPrivacyTracking`がtrueで`NSPrivacyTrackingDomains`が空の組み合わせで
 * ITMS-91064（Invalid Binary）になった。出荷物の確認は、自分の想定ではなく、この規則で行う
 * （詳細は docs/requirements.md v2.150）。
 *
 * 使い方（確認する対象のフォルダを渡す。省略すると`ios`）:
 *   npm run check:privacy-manifests                       新しく`expo prebuild`した`ios/`
 *   npm run check:privacy-manifests -- <path/to/X.xcarchive>   ビルドしたアーカイブ
 *   npm run check:privacy-manifests -- <unzipped IPA dir>      IPAを展開したフォルダ
 *
 * 全てのマニフェストに、TN3181が「無効」と書く組み合わせ（trueで空、falseでドメインあり）が無いことを見る。
 * 加えて、アプリ本体（`Pods`・`node_modules`・`*.bundle`・`*.framework`の外）のマニフェストは、
 * 「falseで空配列」も不可にする（Apple DTSが、falseでもキーが残っているとITMS-91064になることが
 * 多いと答えているため。ExpoLocalizationなどのbundleはその形で審査を通っているので、そちらは見ない）。
 * 配置・メドレーなどの動作は確かめない。
 */
// このプロジェクトは @types/node を入れていないので、型なしで読む
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const plist = require('@expo/plist').default;
const { findTrackingProblems } = require('../plugins/withIosPrivacyTrackingDomains');

type Manifest = Record<string, unknown>;

// 規則そのものの確認（TN3181の表）
function selfTest() {
  const ok = (m: Manifest) => assert.deepStrictEqual(findTrackingProblems(m), []);
  const ng = (m: Manifest) => assert.ok(findTrackingProblems(m).length > 0, JSON.stringify(m));
  ok({ NSPrivacyTracking: true, NSPrivacyTrackingDomains: ['ads.example.com'] });
  ok({ NSPrivacyTracking: false });
  ok({});
  ok({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: [] }); // 無効とは書かれていない。アプリ本体では別に弾く
  ng({ NSPrivacyTracking: true, NSPrivacyTrackingDomains: [] }); // 1.4.0のビルド26
  ng({ NSPrivacyTracking: true });
  ng({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: ['ads.example.com'] });
  ng({ NSPrivacyTrackingDomains: ['ads.example.com'] });
  ng({ NSPrivacyTracking: 'true' });
}

function findManifests(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) findManifests(full, out); // シンボリックリンクは辿らない
    else if (entry.isFile() && entry.name === 'PrivacyInfo.xcprivacy') out.push(full);
  }
  return out;
}

// アプリ本体のマニフェスト（SDK・ライブラリのものではない）
function isAppOwn(rel: string): boolean {
  return !rel.split(path.sep).some((s) => s === 'Pods' || s === 'node_modules' || /\.(bundle|framework)$/.test(s));
}

selfTest();
const root = path.resolve(process.argv[2] ?? 'ios');
if (!fs.existsSync(root)) {
  console.error(`見つからない: ${root}`);
  process.exit(2);
}
const files = findManifests(root);
let appOwn = 0;
const failures: string[] = [];
for (const file of files) {
  const rel = path.relative(root, file);
  let manifest: Manifest;
  try {
    manifest = plist.parse(fs.readFileSync(file, 'utf8')) as Manifest;
  } catch {
    // 展開したIPAなどはバイナリplistのことがある。plutilでXMLへ変換して読む
    const { execFileSync } = require('child_process');
    manifest = plist.parse(execFileSync('plutil', ['-convert', 'xml1', '-o', '-', file]).toString('utf8')) as Manifest;
  }
  const problems: string[] = findTrackingProblems(manifest);
  const own = isAppOwn(rel);
  if (own) {
    appOwn++;
    const d = manifest.NSPrivacyTrackingDomains;
    if (Array.isArray(d) && d.length === 0) problems.push('アプリ本体のマニフェストに、空のNSPrivacyTrackingDomainsが残っている');
  }
  const mark = problems.length ? 'NG' : 'ok';
  console.log(
    `${mark}  ${own ? '[アプリ本体] ' : ''}${rel}  tracking=${JSON.stringify(manifest.NSPrivacyTracking)} domains=${JSON.stringify(manifest.NSPrivacyTrackingDomains)}`
  );
  for (const p of problems) failures.push(`${rel}: ${p}`);
}
console.log(`\n${files.length}件のマニフェスト、うちアプリ本体 ${appOwn}件`);
if (appOwn === 0) failures.push('アプリ本体のマニフェストが見つからない（必須理由APIの宣言が無い）');
if (failures.length) {
  console.error('\n失敗:\n' + failures.map((f) => `- ${f}`).join('\n'));
  process.exit(1);
}
console.log('OK');
