## ドキュメント運用

- `docs/requirements.md`の履歴ログ（`| vX.XX | 日付 | ... |`の表）にリリース関連の
  作業（バージョン更新、ビルド、実機確認、ストア提出等）を追記したら、同じタイミングで
  `docs/development-history.md`の「現在地」表・「マイルストーン」表も更新すること。
  `requirements.md`側だけ更新して`development-history.md`側を忘れる、ということが
  実際に起きた（2026-10-04、Android 1.1.1のリリース作業で発覚。「マイルストーン」が
  数日分古いままになっていた）。両ファイルは役割が違う（`requirements.md`は詳細な
  作業ログ、`development-history.md`は俯瞰用の現在地・マイルストーン）ため、片方の
  更新がもう片方に自動で反映されるわけではない。
- GitHub Pages（`docs/`を公開）では、`docs/_config.yml`で**`.md`をすべて非公開にし、`privacy-policy.md`だけ
  `include`している**。`docs/`に`.md`を足してもサイトには出ない（既定で非公開）。サイトに出したい`.md`だけ
  `include`に足す。`privacy-policy.md`の`include`は外さない（URLがアプリ・両ストアに登録済みで、外すと404）。
  理由と経緯は`docs/requirements.md`のv2.101。
- **紹介ページは5言語（`docs/index.html`〔英〕・`docs/{ja,pt,ru,hi}/index.html`）で、同じ構成を手で保っている**（生成スクリプトは無い）。
  機能の一覧・プライバシーのカード・リンクを変えるときは、5ページとも直す（日英だけ直して、ほかを忘れない）。言語を足すときは、
  全ページの言語切り替え（`.lang-switch`）・`hreflang`・`og:locale:alternate`・JSON-LDの`inLanguage`も足す。
  **プライバシーポリシーは、言語を足してもURLを増やさず、`privacy-policy.md`に言語の節を並べる**（URLがアプリ・両ストアに登録済み。
  先頭の言語ジャンプは、kramdown（GFM）が付ける見出しのid〔`#português-brasil`など〕を使うので、見出しの文言を変えるとリンクが切れる）。

- **App Store用の素材（スクリーンショット・元画像・合成スクリプト・ダミーライブラリ）は、`docs/app-store-assets/`の1か所に置く**
  （`docs/private/`側に`app-store-assets`を作り直さない。2つに分かれていたのを2026-12-25に統合した）。**`.gitignore`は許可リスト方式で、
  公開（git管理）するのは`app_store_header_3840x1646.png`の1枚だけ**。中に旧iPhoneの実機キャプチャ（個人のライブラリ）があるので、
  許可リストを外さない・`git add -f`しない。**iOSのスクリーンショットは、1206x2622の1サイズだけ作る**（App Store Connectの
  「Dynamic Island搭載iPhone（中型ディスプレイ）」の欄。6.5・6.9インチの複数サイズは作らない。1290x2796を入れると「サイズが無効です」。
  利用者の判断。`docs/requirements.md`のv2.205）。

## RevenueCat / AdMob（Android/iOS共通）

- RevenueCat（`react-native-purchases`）とAdMob（`react-native-google-mobile-ads`）は
  Android・iOS両方に導入済み（iOS版は2026-10に追加）。`src/adInit.ts`・
  `src/components/AdBanner.tsx`・`src/purchases.ts`はどちらのプラットフォーム
  固有のネイティブ呼び出しも持たない（JS APIのみ）ため、**実装は1つに統一している。
  プラットフォーム別に分岐が必要なのはAdMobアプリID/広告ユニットID・RevenueCatの
  APIキーだけ**で、それぞれ`app.json`（`androidAppId`/`iosAppId`）、
  `src/adConfig.ts`、`src/purchasesConfig.ts`で`Platform.select`により分岐している。
  - 過去形として、iOS導入前は`package.json`の`expo.autolinking.ios.exclude`で
    この2パッケージをiOSのオートリンクから除外し、`purchases.ios.ts` /
    `adInit.ios.ts` / `AdBanner.ios.tsx`というno-opスタブで置き換えていた時期が
    あった。iOS導入時（2026-10）にこの除外設定とスタブは撤去し、共通実装へ一本化
    済み。**もし将来再びこの3ファイルが復活していたら、それは意図的な設計回帰では
    なく誤った復元なので、復活させずこの節の方針に合わせて削除すること。**
- `app.json`の`react-native-google-mobile-ads`プラグインは`androidAppId`に加え
  `iosAppId`も設定済み（iOS導入前は`iosAppId`未設定だったため、`GADDelayAppMeasurementInit`
  キーだけがInfo.plistに残り実害のない状態だったが、`iosAppId`設定後は
  `GADApplicationIdentifier`と合わせて実際に効くようになった）。`skAdNetworkItems`
  （Google公式のSKAdNetwork ID一覧、2026-10時点で50件）も設定済み。この一覧は
  Google側で更新されることがあるため、大きく変更する際は
  `https://developers.google.com/admob/ios/ios14`等の公式ガイドを都度確認すること
  （記憶や過去の値から書き起こさない）。
- **広告はパーソナライズ可（1.3.3までは非パーソナライズ固定で、ATT・IDFAも使っていなかった。2026-12-12に利用者が変更を決めた。
  詳細は`docs/requirements.md` v2.139）。** `AdBanner.tsx`に`requestNonPersonalizedAdsOnly`を足し戻さない（足すと、ATTを許可した
  利用者にもパーソナライズされず、ストアの申告・プライバシーポリシーと食い違う）。Androidは`app.json`の`blockedPermissions`に
  `AD_ID`を入れない（入れると広告IDがゼロ埋めになり、パーソナライズが効かない）。
  - **iOSのATTは、`expo-tracking-transparency`などで自前では出さず、AdMobコンソールの「IDFA説明メッセージ」を、UMPが
    `gatherConsent()`の中で出す**（このライブラリにATTを呼ぶAPIは無い）。説明文は`app.json`の`userTrackingUsageDescription`で、
    日英は`ios-locales/`が上書きする（権限ダイアログの未翻訳でApp Storeに差し戻された前例があるので、足す文言は必ず日英とも）。
    **iOS Simulator（debugビルド）で、日本語の説明画面→ATTダイアログ（`InfoPlist.strings`の日本語の説明文）の順に出て、拒否しても
    アプリは通常どおり動き広告バナーが出ることを確認済み**（2026-12-13、`docs/requirements.md` v2.140。実機・英語・「許可」側は未確認）。
  - **Pro機能・無料機能をATTの許可と結びつけない**（審査で指摘される）。拒否しても、広告が出る以外は変わらない。
  - **Pro版の利用者には、`initAds()`・`canShowAds()`を呼ばない**（同意フォームもATTも広告のためのもの。広告を見ない利用者に
    許可を求めない）。`app/_layout.tsx`は`getIsPro()`が偽のときだけ呼び、`AdBanner`の広告可否のeffectは`isPro === false`のときだけ
    `canShowAds()`を呼ぶ（依存に`isPro`。失効して無料版に戻ったときも走り直す）。「起動時に無条件で呼ぶ」形へ戻さない
    （`docs/requirements.md` v2.141）。
  - **iOSのアプリ側マニフェストは、`app.json`の`ios.privacyManifests`で持つ。`NSPrivacyTracking`は`false`で、`NSPrivacyTrackingDomains`の
    キーは出さない。`true`にしない**：AppleのTN3181は「`true`で`NSPrivacyTrackingDomains`が空」を無効とし、1.4.0のビルド26はそれで
    `ITMS-91064`（Invalid Binary）になった（エラー文は「ドメインが空でないのに」と書くが、実際は逆。文言を信じず、TN3181で見る）。
    `true`にするには広告のドメインを載せる必要があるが、載せると、ATT未許可の利用者でそのドメインへの通信が遮断され、広告が出なくなる。
    ATTの確認画面（UMP）とApp Store Connectの「トラッキングに使用」は、マニフェストとは別なので、`false`でも変わらない。**Expoの
    `withPrivacyInfo`は`NSPrivacyTrackingDomains`を空配列でも必ず出力するので、`plugins/withIosPrivacyTrackingDomains.js`がキーごと消す。
    外さない**（`true`に戻すと、このpluginがprebuildを止める）。**ビルド後は、`npm run check:privacy-manifests -- <.xcarchive か展開した
    IPA>`で全マニフェストを見る**（出荷物の確認は、自分の想定でなくTN3181で行う。`docs/requirements.md` v2.151）。
    **必須理由APIの4件（`NSPrivacyAccessedAPITypes`）も、同じ場所で
    明示している**：新しい`expo prebuild`（`eas build --local`と同じ生成）は、`privacyManifests`を設定しないとアプリ側の
    `PrivacyInfo.xcprivacy`を作らず、`NSPrivacyTracking`だけを設定するとAPI型が空になる。4件を外さない。手元の`ios/`の
    ファイルは出荷物と同じとは限らないので、確かめるときは、リポジトリの一時コピーで新しく`expo prebuild`する（`docs/requirements.md` v2.142）。
- `src/purchasesConfig.ts`の`ENTITLEMENT_ID`（`pro`）は、Android（Play Console商品
  `pro`/`monthly` → RevenueCat `pro:monthly`）・iOS（App Store Connect製品
  `pro_monthly` → RevenueCat `pro_monthly`）の両方で同じEntitlementに紐付け済み
  （iOS側は2026-10設定）。両プラットフォームの商品は同じOffering `current`の
  同じPackage `$rc_monthly`に入っている。
  - **RevenueCatのOffering内Packageの識別子は、独自の`monthly`ではなく予約識別子
    `$rc_monthly`にすること。** `src/purchases.ts`が使う`offerings.current?.monthly`
    はSDK側で`$rc_monthly`識別子のPackageだけを拾う仕様で、`monthly`という
    見た目が紛らわしい独自識別子を付けるとCUSTOM種別扱いになり`.monthly`に
    載らない（RevenueCatダッシュボードでPackage作成時のデフォルト値が
    `$rc_monthly`なので、それを変更しなければ問題ない）。
- iOSの新規サブスクリプションは、実際にアプリのビルドへ組み込んで審査提出するまで
  RevenueCat側のProductsで「Missing Metadata」のままになることがある（Apple側の
  仕様で、未提出のサブスクリプションは価格等のメタデータが完全に同期されないため）。
  1.1.1ビルドの審査提出後に解消される想定。
- ダッシュボード側（AdMob/App Store Connect/RevenueCat）の作業記録は
  `docs/private/revenuecat-admob-setup.md`参照。
- iOSビルド時、`[CP-User] [RNGoogleMobileAds] Configuration`スクリプトが
  `ios_app_id key not found in react-native-google-mobile-ads key in app.json`
  という警告を出すが、これは無害（ビルド成功・実機/Simulatorでの広告表示も確認済み）。
  このスクリプトはExpoのconfig plugin経由の設定を見ておらず、`app.json`直下に
  旧来の`react-native-google-mobile-ads`トップレベルキーがあるかどうかだけを
  チェックしている（警告文自体も「Expo config pluginを使っているなら無視してよい」
  と明記している）。このリポジトリはconfig plugin経由（`expo.plugins`内）でのみ
  設定しているため、追加対応は不要。

## Android R8（コード縮小・難読化・最適化。詳細は`docs/requirements.md` 13.8）

- リリースビルドのR8は`plugins/withAndroidR8.js`（`app.json`のplugins）が有効にしている。2027年2月から、
  Google PlayはDEX 10MB超のアプリに難読化・最適化・縮小の各25%以上を求める。**このpluginは外さない・簡略化しない**。
- **`proguard-android-optimize.txt`への置き換えと、`plugins/android-r8-rules.pro`（Expoの注釈インターフェース
  `@interface expo.modules.**`のkeep。`Field`・`Required`・`ServiceInterface`など）はセット**。テンプレートの
  `proguard-android.txt`は`-dontoptimize`を含み、最適化率が上がらない。一方、最適化を有効にしてkeepを外すと、
  ExpoのRecord変換がR8に壊され（注釈インターフェースの呼び出しが`throw null`になる）、Recordを引数に取る
  ネイティブ関数が`NullPointerException`になって、**リリースビルドだけ**で起動直後に落ちる。
  `tsc`・debugビルドでは検出できない。`-dontoptimize`へ戻して済ませない（要件の最適化率が不明になる）。
  keepを`Field`・`Required`の2つに絞らないこと（`ServiceInterface`など同種の注釈を、壊れない理由が不明なまま
  運に任せることになる）
- **AGPは`plugins/withAndroidR8.js`が8.12.3（8.12系の最新パッチ）に指定している。外さない**。Playが`r8.json`から率を読むのは
  「AGP 8.10以降の最新パッチ」のときだけで、React Nativeが固定する8.12.0のままだと、Play Consoleの率が
  難読化92%（算出方法は不明）・最適化率`-`・縮小率`-`になり、`-`が2027年2月の要件でどう扱われるかは不明（8.12.3では3つとも84%と表示された）。
  React Native・Expoの更新でAGPが変わったときや、8.12.4以降が出たときは、`AGP_VERSION`を見直してConsoleで率を確認する
- **`shrinkResources`は意図的に無効**。JSから`require()`している画像は`res/drawable-*`に入り、名前で探して読み込まれるので、
  リソース縮小に消される恐れがある。Playの要件はDEXの率だけで、リソース縮小は不要
- Expo・React Native・各ライブラリを更新したら、R8入りのリリースビルドを実機かエミュレータで動かして確認する
  （起動、再生、メドレー、ウィジェット。購入はエミュレータではできないので内部テストトラックで）
- `mapping.txt`はリリースごとに`docs/private/mapping/<version>-vc<code>/`へ圧縮して保管する（AABにも入っているが、
  手元でlogcatを読むのに要る）

## メドレー（区間再生）のON/OFF切り替え（Android、詳細は`docs/requirements.md` 7.4.2）

- **OFFも「次の曲から」適用。鳴っている曲の区間は外さない**（利用者の判断。外すには曲の差し替えが要り、約0.1秒の音切れが出る。
  音切れは許容しない）。実装は`SegmentController`の`segment`（設定）と`currentItemSegment`（鳴っている曲に効く区間）の分離で、
  OFFにしても区間付きの曲はフェードを残す。**`segment = null`でフェードを止める形に戻さない**（区間が残るので、0 dBのまま切れる。
  1.3.1で実際に報告された）。OFF後の最初の曲の音量の戻しも、`MIN_RISE_MS`の制限を外さない
- 「この曲を最初から」で退避した元の項目は、設定が変わったら`applySegmentToQueue()`が作り直す（`replaceFullPlaybackStash()`）。
  外すと、OFFにしたのに古いONの区間の曲が戻ってきて、フェードなしで切れる
- **「この曲を最初から」ボタンは、メドレーOFFでも出す**（アプリ画面もウィジェットも。OFFは次の曲から効くので、OFFにした直後の曲には区間が残る。
  利用者の判断）。`rushOn &&`や、ウィジェットの「OFFでは意味が無い」という前提に戻さない。OFFで押すときは、戻す控えを区間なしにし、
  `followSetting()`でOFF後に残ったフェードも外す（`playCurrentFromStart()`）
- **「通しで再生」の控え（`PlaybackService`の`fullPlaybackIndex`と退避項目）は、キューの差し替え（`setQueue`）で捨てる**（`clearFullPlayback()`）。
  控えを使うのは、曲（`mediaId`）が一致するときだけ。捨てないと、別のキューを始めたとき、前のキューの曲が新しいキューへ書き戻される
  （画面のキューと鳴る曲がずれる）。`main`にも元からあった不具合で、「最初から」をOFFでも出して当たりやすくなった
- 音量・フェード・切断の確認は、聴かずに、`dumpsys media.audio_flinger`の自分のトラックの`L dB`列を端末上で約100Hz採取して行う
  （手順は7.4.2の「測定」）。**release**ビルドで測る

## iOSビルド

- 現在のローカル環境はXcode 27（M4 MacBook Air、2026-09下旬に移行）。
- **Xcode 27 / iOS 27 SDKでビルドしたアプリは、UISceneライフサイクルに対応していないと
  起動直後にクラッシュする**（`___UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`）。
  Appleが2025年のWWDC25で予告済みの正式な仕様変更で、環境不備ではない。Expo 57 /
  React Native 0.86.3時点ではExpo・RN本体ともに公式のシーン対応が未実装のため、
  `plugins/withIosSceneDelegate.js`がconfig pluginとしてAppDelegate/SceneDelegateへ
  恒久的にシーン対応を注入している（`ios/`はprebuild生成物なので直接編集しても消える）。
  Expoが公式にUIScene対応した場合は、このプラグインと生成される`SceneDelegate.swift`を
  撤去し、公式の仕組みに乗り換えること。
  - このプラグインが生成する`SceneDelegate.swift`は`internal import Expo`・
    `internal import ExpoModulesCore`が必須（`AppDelegate.swift`が`internal import Expo`
    で生成されるため、暗黙アクセスレベルの`import Expo`と混在させると
    "ambiguous implicit access level"でビルドエラーになる）。
  - 姉妹プロジェクトfilto-appでは、上記に加えてXcode 27が`IPHONEOS_DEPLOYMENT_TARGET`
    15.0未満のPodのビルドを拒否する問題（`withIosPodsDeploymentTargetFix.js`で対応）も
    踏んでいるが、retracksはRevenueCat/AdMobをiOS autolinkingから除外済みのため
    2026-09-30時点のローカルビルドでは再現しなかった。Pod追加時に再発する可能性はある。
  - 2026-09-30、`expo prebuild` → `expo run:ios`（Xcode 27、iOS Simulator）で
    ビルド成功・crash無し・dev-clientからのJSバンドル読み込みとアプリ本体の表示まで確認済み。
    署名付きローカルビルド（`eas build --local`）・実機確認はまだ（ウィジェットの実機確認と
    まとめて行う予定）。
- （旧Mac・Xcode 26.3時点の既知問題）Xcode 26.3には`expo-modules-jsi`のヘッダーで
  コンパイルが失敗する既知のビルド問題があった（2026-09-14のEAS Build、Xcode 26.6
  ＋パッチなしのオリジナルヘッダーでビルド成功を確認済み）。新Mac（Xcode 27）への
  移行によりこの具体的な問題自体の再現環境は無くなったが、「Apple SDKのヘッダーへ
  パッチを当てて回避しない」という方針は今後も維持すること。
- 既にストア審査を通過したバージョン（例: 1.0.0）に対して新しいビルドをTestFlight/審査へ
  提出する場合は、`app.json`の`version`（マーケティングバージョン）を必ず引き上げること。
  `eas.json`が`appVersionSource: "remote"`でbuildNumberを自動採番していても、
  versionが同じままだとApple側で`ITMS-90186`/`ITMS-90062`によりリジェクトされる
  （2026-09-24、1回分のビルド・提出を無駄にして判明）。
- `react-native-google-mobile-ads`をv17系で使う場合、config pluginに
  `"androidSdk": "classic"`を明示指定すること。指定しないと、ライブラリ側の
  `android/app-json.gradle`がExpoの`app.json`（`{"expo": {...}}`構造）を、この
  ライブラリ独自の`app.json`設定（トップレベルに`react-native-google-mobile-ads`
  キーを持つ形式）と誤認識し、かつフォールバック処理のバグ（設定すべき
  プロパティ名が`googleAdsJson`になっていて、参照される`googleMobileAdsJson`と
  食い違う）により
  `Cannot get property 'googleMobileAdsJson' on extra properties extension`で
  ビルドが落ちる（2026-09-29、retracksでの初回リリースビルド時に発覚）。
- **`expo prebuild`（`--clean`を付けなくても）は`android/`ディレクトリの中身を
  丸ごと削除してから再生成する。** `android/app/release.jks`・
  `android/keystore.properties`はこの`android/`の中にしか存在しない
  （リポジトリ管理外）ため、**prebuildのたびに物理的に消える**。
  `android/app/build.gradle`への署名設定の手書き配線も同時に失われる
  （config plugin化されていないため）。RevenueCat/AdMobの値を追加した
  2026-09-29の作業で実際にこれを踏み、鍵ファイル自体が消えるのを確認した。
  `prebuild`を実行する前に必ず`release.jks`と`keystore.properties`を
  リポジトリ外へバックアップしておき、実行後は両ファイルを元の場所へ戻し、
  `android/app/build.gradle`の署名設定（`keystorePropertiesFile`の読み込みと
  `signingConfigs.release`/`buildTypes.release.signingConfig`）を手動で
  再配線すること（詳細は`docs/requirements.md` 13.5節）。
- **`eas`コマンドはPATHに無い**（グローバルにもプロジェクトにも`eas-cli`は入っていない）。`npx --no-install eas-cli@25.3.0`
  （`npx`のキャッシュにある版）で呼ぶ。`npx eas-cli`だと最新（2026-10-28時点で26.0.0）を取りに行く。`eas submit`は
  EAS側のキューで20分以上「in queue」のままになることがあるが、止めずに待てば進む（`eas status`で状態が見える。
  詳細は`docs/requirements.md` v2.89）。

## 再生キューの保存とキュータブ（詳細は`docs/requirements.md` 6.2・10.4）

- **キュー・キー（`all` / `artist:` / `album:` / `songs:` / `seq:`）を分解して意味を取り出さない。**
  MediaStore がIDを持たない曲は、名前がIDの代わりに入り、名前のカンマで壊れる。何のキューかは
  `QueueMeta`（`src/queueKeys.ts`）を別に保存する。分解してよいのは旧データを救う`legacySrcIds()`だけ。
- **順番再生（`seq:`）の並びを`shuffle:v1:`に入れない**（`ordered:v1:`が別の名前空間）。起動時の復元は
  並びが一致すれば「シャッフル中」とみなすので、同じ場所に入れるとリピートの1巡ごとに順列を作り直す。
- **再生位置・カーソルは、シャッフル状態があるか`orderedLiveRef`が立っているときだけ書く。**
  どちらでもないキューは`queueKeyRef`が`'all'`のままで、書くと`position:all`を上書きする。
- **続きから再生は、保存位置を`setQueue()`の前に読み、シークは`seekWhenLoaded()`で読み込み後に送る。**
  余計な待ちに見えるが、戻さないこと（理由は`src/playback.tsx`のコメントと`docs/requirements.md` v2.48）。
- `playFrom()`は既定で並びを保存する。**保存しないのは、曲タブを複数選択なしでタップした再生と、
  検索結果のタップだけ**（`remember: false`。タップや検索語のたびに項目が増え、保存の10件枠から
  アーティスト／アルバムの途中経過を押し出す）。アーティスト／アルバム詳細の曲タップなど、ほかの
  再生は保存する（利用者の指示）。
- 詳細画面からの順番再生は`origin`を渡し、キーを並びのハッシュでなく出所のID（`seq:artist:`/
  `seq:album:`）にする。並びのハッシュだと、並べ替えや曲の増減のたびに同じアーティストの項目が増える。
  アルバム詳細の`id`は開いた経路で別の値になる（プレイヤー画面はアルバム名、ほかはalbumId）ので、
  出所には`albumOriginId()`でそろえた値を使う（そのまま使うと、同じアルバムの項目が2つ並ぶ）。
- `TabId`の`queues`は変えない（`normalizeTabs()`が未知のIDを捨て、利用者のタブ設定が初期化される）。
  要件 10.4 の未実装の「プレイリスト」とは別物で、`playlists`という名前も使わない。
- 再生位置の保存・復元を実機で確かめる手順は`docs/requirements.md` 13.6（**一時停止して保存位置を固定してから**
  記録する）。
- **鳴っているシャッフルと同じキューを始め直す操作（全曲のFAB、詳細画面のシャッフル等）は、`playTracks()`の入口で`canKeepActiveShuffle()`
  （`src/shuffleRestart.ts`）が真なら何もしない。積み直すと、最大5秒前に保存した位置まで巻き戻る。**条件の「曲の集合が同じ」を外さない**：
  積み直し（`prepareShuffle()` → `reconcile()`）は、再生中に増減した曲を順列へ反映する役割も持つ（キーは出所で決まり、再スキャンでも変わらない）。
  `shuffleRef`も見る（曲タブのタップで始めた再生は、キーが全曲のまま`shuffleRef`がnull）。検査は`npm run check:keep-playing`（詳細は`docs/requirements.md` 13.9）
- **再開で、曲の途中（保存位置）から鳴らすのは、全曲のFAB（`restorePosition`）と、同じキューの始め直しだけ**
  （`shouldSeekToSavedPosition()`。`startShuffleQueue()`・`resumeOrdered()`が使う）。シャッフルボタンや**キュータブの行**で
  別のキューから切り替えたときは、曲（カーソル）だけ戻して頭から鳴らす（利用者の判断。メドレーOFFで曲の途中から鳴り出すと
  違和感がある）。「保存した位置があるのに使っていない」と見えても、`seekWhenLoaded()`を常に呼ぶ形へ戻さない。
  FABだけが`restorePosition`を渡す（`playAll({ restorePosition: true })`）。行は何も渡さない
- **`playback.tsx`の1巡完了の処理（`onTrackChange`）は、`await startNextCycle()`の直後で、キーと**キューの世代**
  （`queueEpochRef`。`applyQueue()`のたびに増える）の両方を控えと比べ、違えば戻る。キーだけの比較に「簡略化」しない。**
  保存しない再生（`playFrom`の`remember: false`）はキーが`all`のまま同期的にキューを入れ替えるので、全曲シャッフルの
  1巡完了と重なるとキーだけでは素通りして、古いシャッフルのキューが新しいキューを上書きする（実測。詳細は
  `docs/requirements.md` 13.9）。以前は`queueRef`の配列の同一性で見ていたが、再生キューから1曲外す操作（下）が配列を
  替えるので、世代に変えた。戻る分岐の`writeJson(position, 0)`と全曲の`setAllProgress()`も外さない（続きの`setQueue()`が出す
  `onTrackChange(0)`がやっていた片付けで、戻ると走らない。外すと、あとで「続きから」を押したとき新しい巡の1曲目が前の巡の
  位置までシークされ、FABが前の巡のN/Nのままになる）。`applyQueue`は、キューを替えるときにしか呼ばない（世代の前提）。
- **再生キューの行のスワイプ（`removeFromQueue`）は、曲を端末から削除しない。アイコンをゴミ箱にしない・確認ダイアログを外さない**
  （利用者の判断、2026-12-10。ゴミ箱は端末からの削除と「続きから」の項目の削除用）。**外れるのは、シャッフルならその巡のあいだ
  だけ**：外した曲のIDは`skipped`（`StorageKeys.shuffleSkipped`）に保存し、`reconcile()`は「追加された曲」として入れ直さない。
  次の巡（`startNextCycle`）では戻す。`skipped`を持ち越さない・`skippedTracksRef`（アーティスト／アルバムの次の巡に足す）を
  外さない。**外す操作は`applyQueue()`を呼ばない**（世代が進み、直後の1巡完了が黙って止まる）。鳴っている曲と最後の1曲は
  外せない（音切れを許容しない）。ネイティブが返す新しい添字を、JSは`status`・`lastIndexRef`・カーソルに使う
  （鳴っている曲より前を外しても、曲の切り替えのイベントは出ない）。`canKeepActiveShuffle`には、順列だけでなく`idsInPass()`
  （順列＋`skipped`）を渡す。**`QueueRow`の`onPress`は、押してから離すまでの横ずれが`QUEUE_TAP_SLOP`を超えたら無視する。
  外さない**：外せない行（鳴っている曲）にはスワイプの枠が付かず、RNの`Pressable`は行の中で指が離れればなぞっても`onPress`を
  呼ぶので、なぞっただけで`skipTo`が走り、鳴っている曲が頭から鳴り直す（実測）。**キューの`FlatList`のkeyに添字を入れない**
  （`queueKeys`＝曲ID＋同じ曲が何番目か。添字入りだと、1曲外すたびに後ろの全行が作り直され、900曲で約2秒止まる。IDだけにもしない。
  同じ曲が2回入ることがある）。**Androidで外した直後の`saveState`は、鳴っている曲の添字を引数で渡す**（`onQueueItemRemoved(index, newCurrentIndex)`。
  コントローラ経由の命令の直後は、サービス側のプレイヤーが古い添字を返す。読ませると、落ちたあとの復元が1曲先から始まる。実測）。
  詳細は`docs/requirements.md` 10.2
- **リピートOFFで最後の曲まで鳴り終えたら、保存を先頭へ戻す（ネイティブの`onQueueEnd` → `playback.tsx`）。** 戻さないと、次に同じキュー
  （アーティストのシャッフルなど）を始めたとき、カーソルが最後の曲のままで、1曲だけ鳴って止まる（利用者の報告、2026-12-21）。シャッフルは
  1巡完了と同じ組み直し（`startNextCycleQueue()`）を**止めたまま**行う。**積み直す前に`RetracksPlayer.pause()`を呼ぶ。外さない**：Androidの
  プレイヤーは鳴り終えても再生の意図（`playWhenReady`）が立ったままで、止めずに`setQueue()`すると先頭の曲が鳴り出し、終了→積み直し→再生を繰り返す（エミュレータで実測）。保存だけ戻して
  プレイヤーを積み直さない形にもしない（JSの順列と保存の順列が食い違う）。**判定は`src/queueEnd.ts`（`npm run check:queue-end`）。イベントの`id`を、
  JSの持つキューの最後の曲と突き合わせるのを外さない**（入れ替え直後に古いイベントが届くと、新しいキューを止める）。JSが動いていない間に鳴り終えた分は、起動時の復元で
  `getStatus().ended`（Android）を見て同じ巻き戻しをする。**復元の関数の中から`rewindAfterQueueEnd`を直接呼ばない**：`endedRewindRequest`で予約し、
  `tracksRef`の同期の後の effect で実行する（全曲の作り直しは`tracksRef`を読み、空のままだとキューが空になる）。`startNextCycleQueue`の「元の曲が空なら何もしない」と、
  `rewindingRef`（二重実行の拒否）も外さない。予約の実行の直前に`getStatus().ended`を読み直し、偽なら捨てる検査も外さない（同じキューのまま通知の再生ボタンで鳴り直していても、世代は進まない）。iOSは、再生の**失敗**（`AVPlayerItemFailedToPlayToEndTime`）では送らない。詳細は`docs/requirements.md` 6.2
- **リピートもメドレーのON/OFFも、キューごとに控えず、「続きから」の入口（キュータブの行・全曲のFAB）でも戻さない**
  （どの入口から始めても、いまの設定のまま。利用者の判断、2026-12-10：「いま聴いている設定のまま再生したい」。
  1.3.0・1.3.1は戻していたが、メドレーOFFで聴いていると、行やFABでONへ勝手に切り替わると指摘された。リピートだけ戻す形は、
  同じ行・同じFABで片方だけ変わって分かりにくいので採らなかった）。控えの保存・復元・`ResumeOptions.restoreSettings`・
  保存層・`check:queue-settings`は消した。**足し戻さない**。`playback-settings:v1:*`は、起動時に`purgeLegacyPlaybackSettings()`が
  掃除する（`StorageKeys.playbackSettings`は、その接頭辞のためだけに残してある）
- **`rushOn`（メドレーのON/OFF）は、全体で1つ`StorageKeys.settings`に保存する**（区間設定のeffectで書く）。`useState(true)`だけに
  戻さない。ネイティブは区間を引き継ぐので、JSが毎回ONで始まると、OFFの区間を起動の350ms後にONで組み直す

## 最近追加タブ（詳細は`docs/requirements.md` 10.4・13.9）

- **一覧を保存しない。** `src/recentGroups.ts`が`Track.addedAt`から開くたびに組み立てる（アーティスト × 端末の暦日、
  新しい順に30行）。キュータブのように登録簿（`queueStore.ts`）へ持たせない：持った時点からしか追加が分からず、
  アプリを開いていない間に足した曲を取りこぼす。上限での押し出しも、端末から消した曲が外れるのも、組み立て直しだけで成り立つ。
- **`Track`にフィールドを足したら、`library.ts`のキャッシュ版（`LibrarySnapshot.version`と`readCache()`の比較）を上げる**
  （上げないと、旧キャッシュの曲が新フィールドを持たないまま使われる。`addedAt`で5→6にした）。`playback.tsx`の
  `fallback()`は`Track`を返す関数なので、足し忘れは型エラーで止まる。
- **詳細画面（`app/recent/[day].tsx`）の曲は、行から持たず`tracksOfGroup()`で曲一覧から引き直す**（開いている間に行が
  上限から押し出されても中身が消えないように）。`RecentGroup.key`は分解しない（キュー・キーと同じ理由）。
- **シャッフルは`playTracks('songs', …, { names })`。`'artist'`にしない。** `artist:`のキューは「そのアーティストの全曲」の
  続きとして復元されるので、一部の曲だけで始めると、アーティスト詳細のシャッフルを上書きする。
- **詳細画面からの再生（「順番に」・曲タップ）に`origin`を渡さないのは、利用者の判断**（同じ日に曲が増えると「続きから」に
  同じ見出しの項目が増えるが、削除できるので許容）。`origin`を足して「直さない」。見出しに日付を添える案も採っていない。
- 選択の種類は`app/index.tsx`の`LibrarySelectionKind`。`library.ts`の`SelectionKind`に`'recent'`を足さない
  （`tracksForSelection()`は行を引けない）。端末からの削除は最近追加の選択では出さない（意図的）。
- タブバーのラベルは`numberOfLines={1}`・`adjustsFontSizeToFit`。外すと、5タブの360dp幅で「アーティスト」が折り返す。
- 動作確認で日をまたいだ追加日が要るときは、`content update`が`date_added`を無視するので、端末の時計を動かしてスキャンする（13.9）。

## イコライザー（Androidのみ。詳細は`docs/requirements.md` 10.6）

- **設定（曲線）の正本はネイティブ側（`EqualizerStore`）。JSに保存を持たせず、JSから起動のたびに渡す形にしない。**
  `PlaybackService.onCreate`が自分で読んで適用する。ウィジェットでJSなしにサービスだけが起きることがあり、JS経由だとその場合に効かない
  （`rushOn`と同じ型の事故）。
- **プリセットは、バンド番号でなく周波数の曲線（60Hz・230Hz・910Hz・3.6kHz・14kHz）で持ち、端末のバンドの中心周波数で補間して読み出す。**
  番号で持つと、バンド数の違う端末で同じプリセットが別の音になる。ブーストは、プリセットで+4dB、スライダーで+6dBまで（標準の`Equalizer`にプリアンプが無い）。
- **スライダーは5本固定（曲線の5点）・1段2dB・±3段。端末のバンド数でスライダーの本数を変えない。保存するのは5つの段で、プリセットのIDではない**
  （プリセットは段の並びのショートカット。どれと一致するかは`fromSteps()`が読むたびに決め、一致しなければ`custom`）。**プリセットの値は、2dB刻みに載せたまま**
  （スライダーが指せなくなる）。プリセット同士の段を同じにしない。段の定数は`src/equalizer.ts`と`EqualizerPresets`（Kotlin）の2か所にある。
  **画面の並びは上が高音（14 kHz）、下が低音（60 Hz）（利用者の判断、2026-12-23。1.6.0までは逆だった）。逆にするのは表示だけ（`settings.tsx`の`BAND_DISPLAY_ORDER`）で、
  `steps`・`EQUALIZER_BAND_LABELS`・Kotlinの`ANCHOR_HZ`は低→高のまま。配列の側を逆にしない（保存済みの曲線とプリセットの意味が変わる）。**
- **フラットのときは`Equalizer`を作らない（0dBで付けない）。セッション0（出力全体）には付けない。** 前者は、選ばない利用者の音の経路を
  変えないため。後者は、ほかのアプリの音まで変わるため。**ただし、すでに付いている`Equalizer`は、フラットになっても3秒は0dBで残す**
  （`FLAT_RELEASE_DELAY_MS`。外さない：スライダーが0を通るたびに付け外しが起き、再生中の付け外しは音切れ・クリックの元になる）。
- **「カスタム」（最後にスライダーで作った曲線、`custom`キー）は、プリセットやオフを選んでも残す。** 消すと、オフとの聴き比べで曲線が失われる。
- プリセットIDは`src/equalizer.ts`と`EqualizerPresets.ALL`（Kotlin）の2か所にある。ずれると、選んでもオフのままになる。
- **iOSには無い**（AVPlayerにEQが無い）。JSは`Platform.OS === 'android'`のときだけネイティブを呼ぶ（iOSのモジュールに関数が無く、呼ぶと例外）。
  ストアの説明・リリースノートには「Androidのみ」と書く。
- 計算の検査は`android/`で`./gradlew :retracks-player:testDebugUnitTest`。

## 多言語（i18n。詳細は`docs/requirements.md`「言語の手動切り替え」）

- **Hermesには`Intl.PluralRules`が無い**ので、`src/i18n/pluralRules.ts`が、CLDRの複数形の規則を代わりに入れる（i18nextの初期化の前に、
  ネイティブが無い・合わないときだけ差し替える）。**外さない。`_one`/`_other`だけの形に戻さない**：外すと、i18nextが英語の規則に落ち、
  ロシア語の「5 песни」のような誤りが、tscでも検査でも検出されずに出る。**言語を足したら、`RULES`にも足し、`npm run check:plural-rules`を通す**。
- 訳には、その言語のCLDRの区分すべての`_<区分>`キーが要る（ruは`_few`・`_many`も、ptは`_many`も）。`npm run check:i18n`が、キー・`{{…}}`・
  区分の抜けを検出する。足したら、両方（`check:i18n`と`check:plural-rules`）を通す。
- 言語を足す手順の一式（iOSの権限文言、Androidのウィジェット文字列、ストア掲載文、スクリーンショット）は要件定義書にある。**iOSの権限文言は
  未翻訳だとApp Storeに差し戻される**（前例あり）ので、足す言語は3文言すべて。

## iOSウィジェット（`'widget'`ディレクティブの制約）

- `expo-widgets`の`createWidget()`に渡す、関数本体先頭に`'widget';`と書く関数は、
  `babel-preset-expo`のwidgets-pluginによって**関数本体だけがソース文字列化**される
  （クロージャ捕捉もスコープ巻き上げも無い）。この文字列がネイティブ側で
  `JSContext`に単独evaluateされて実行される（`WidgetsJSRuntime.swift`）。
- そのため、**関数の外にあるものは一切参照できない**。import・モジュールスコープの
  定数やヘルパー関数を参照すると、実機で`ReferenceError`になる。使えるのは
  `props`/`environment`と、ウィジェットランタイムが`globalThis`へ載せる
  `@expo/ui/swift-ui`のコンポーネント・modifiers・React・react-nativeスタブだけ。
  色などの定数は関数の中で完結させて定義すること（例: `widgets/NowPlayingWidget.tsx`）。
- この失敗はRELEASEビルドでは無言で`EmptyView()`になり（`expo-widgets`の
  `DynamicView.swift`）、ホーム画面のウィジェットが真っ黒になる以外の手がかりが
  一切出ない。`tsc`はこの種の失敗を検出できない（型としては正しいimportのため）。
- 事前チェック方法：変換後の関数文字列に、使っている変数の定義が実際に含まれているかを
  babelで直接確認できる（正規表現でその場所だけ抜き出そうとすると、コメントや文字列に
  バッククォートが含まれた時に途中で切れて誤判定するので、変換結果全体をそのまま出力する）。
  ```
  node -e "
  const babel = require('@babel/core');
  const { widgetsPlugin } = require('babel-preset-expo/build/plugins/widgets-plugin');
  const src = require('fs').readFileSync('widgets/NowPlayingWidget.tsx', 'utf8');
  const out = babel.transformSync(src, {
    filename: 'w.tsx',
    presets: [['@babel/preset-typescript', { isTSX: true, allExtensions: true }]],
    plugins: [widgetsPlugin], babelrc: false, configFile: false,
  }).code;
  console.log(out);
  "
  ```
  出力全体を目視し、参照している変数がすべて`props`/`environment`／この中で定義した
  もの／ランタイム提供のAPIであることを確認する。
- 2026-09-24、この制約に気づかずEASビルドを3回消費して原因特定した
  （`containerBackground`のiOS 17未満での挙動という別の実在する問題と重なっていたため
  特定が長引いた。詳細はdocs/ios-release-checklist.md「実機確認の経緯」参照）。
