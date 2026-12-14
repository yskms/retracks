const { withFinalizedMod, IOSConfig } = require('expo/config-plugins');
// `@expo/plist`はExpoのconfig-pluginsが使っているもので、package.jsonには入れていない
// （node_modulesの直下に巻き上がっている前提。無ければprebuildが止まるので、気づかないまま通ることはない）。
const plist = require('@expo/plist').default;
const fs = require('fs');
const path = require('path');

// アプリ本体の`PrivacyInfo.xcprivacy`から、空の`NSPrivacyTrackingDomains`を取り除く。
//
// 背景（詳細は docs/requirements.md v2.151）:
// 1.4.0（ビルド26）は、`NSPrivacyTracking`をtrue、`NSPrivacyTrackingDomains`を空配列にして
// 提出し、ITMS-91064（Invalid tracking information）でInvalid Binaryになった。
// AppleのTN3181は、この組み合わせ（trueで空配列）を無効としている。有効なのは次の形。
//   - `NSPrivacyTracking`がtrueで、`NSPrivacyTrackingDomains`に1つ以上のドメイン
//   - `NSPrivacyTracking`がfalse（またはキー無し）で、`NSPrivacyTrackingDomains`のキー自体が無い
// このアプリは、ATTを拒否した利用者にも広告を出したいので、広告のドメインを載せられない
// （iOSは、ATTを許可していない利用者について、`NSPrivacyTrackingDomains`のドメインへの
// 通信を遮断する）。そのため`app.json`の`ios.privacyManifests`で`NSPrivacyTracking`をfalseにし、
// このpluginでドメインのキーを消す。
//
// 【重要】このpluginは外さない。Expoの`withPrivacyInfo`（`@expo/config-plugins`）は、
// `NSPrivacyTrackingDomains`を空配列でも必ず出力する。「false＋空配列」が通るかは確証が無い
// （Apple DTSは、falseでもキーが残っていると`ITMS-91064`になることが多い、と答えている）ので、
// キーごと消す。
// なお、ATTの確認画面は`NSUserTrackingUsageDescription`とUMPが出すもので、
// このマニフェストの値とは無関係に出る。App Store ConnectのApp Privacyの申告
// （トラッキングに使用）も、このマニフェストとは別に残る。
//
// 「ファイルを書いたあと」に走らせるため、`withFinalizedMod`（全てのmodの後に走る）を使う。

const TRACKING_DOMAINS_KEY = 'NSPrivacyTrackingDomains';

// TN3181が「無効」と明記している組み合わせを、文字列の配列で返す（問題が無ければ空）。
// 「falseで空配列」は、ここでは問題にしない（ExpoLocalizationなどのbundleがその形で、審査を通っている）。
// `tools/check-privacy-manifests.ts`もこれを使う。
function findTrackingProblems(manifest) {
  const problems = [];
  const tracking = manifest.NSPrivacyTracking;
  const domains = manifest[TRACKING_DOMAINS_KEY];
  if (tracking !== undefined && typeof tracking !== 'boolean') {
    problems.push('NSPrivacyTrackingがBooleanではない');
  }
  if (domains !== undefined && !Array.isArray(domains)) {
    problems.push('NSPrivacyTrackingDomainsが配列ではない');
    return problems;
  }
  const hasDomains = Array.isArray(domains) && domains.length > 0;
  if (tracking === true && !hasDomains) {
    problems.push('NSPrivacyTrackingがtrueなのに、NSPrivacyTrackingDomainsが空（または無い）');
  }
  if (tracking !== true && hasDomains) {
    problems.push('NSPrivacyTrackingがtrueでないのに、NSPrivacyTrackingDomainsにドメインがある');
  }
  return problems;
}

// 空の`NSPrivacyTrackingDomains`を消す。消したらtrueを返す。
// 空配列を消しても無効なままの組み合わせ（trueで空、falseでドメインあり）は、黙って直さず止める。
function removeEmptyTrackingDomains(manifest) {
  const tracking = manifest.NSPrivacyTracking;
  const domains = manifest[TRACKING_DOMAINS_KEY];
  const isEmptyArray = Array.isArray(domains) && domains.length === 0;
  if (isEmptyArray && tracking !== true) {
    delete manifest[TRACKING_DOMAINS_KEY];
    return true;
  }
  return false;
}

const withIosPrivacyTrackingDomains = (config) =>
  withFinalizedMod(config, [
    'ios',
    async (cfg) => {
      const { projectRoot, platformProjectRoot } = cfg.modRequest;
      const projectName = IOSConfig.XcodeUtils.getProjectName(projectRoot);
      const file = path.join(platformProjectRoot, projectName, 'PrivacyInfo.xcprivacy');
      if (!fs.existsSync(file)) {
        // `ios.privacyManifests`を外したときは、ファイルが無い。直す対象が無いので何もしない。
        return cfg;
      }
      const manifest = plist.parse(fs.readFileSync(file, 'utf8'));
      if (removeEmptyTrackingDomains(manifest)) {
        fs.writeFileSync(file, plist.build(manifest));
      }
      const problems = findTrackingProblems(manifest);
      if (problems.length > 0) {
        throw new Error(
          `${file} がAppleのTN3181に合わない（ITMS-91064）: ${problems.join(' / ')}。` +
            ' docs/requirements.md v2.151 を参照。'
        );
      }
      return cfg;
    },
  ]);

module.exports = withIosPrivacyTrackingDomains;
module.exports.findTrackingProblems = findTrackingProblems;
module.exports.removeEmptyTrackingDomains = removeEmptyTrackingDomains;
