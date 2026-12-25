# App Store 掲載文（コピペ用）

App Store Connectへ貼る順に並べてある。各ブロックの中身だけを、そのまま貼る。見出しの括弧内は字数と上限（2026-12-11時点。直したら数え直す）。
Androidだけの機能（通知操作、指定フォルダ除外）は、iOSの掲載文に入れない。

## 1. アプリ情報（App Store Connectの「アプリ情報」ページ）

### アプリ名（上限30）

英語・日本語（28）は同じ。

```text
RE:TR4CKS Local Music Player
```

ポルトガル語（ブラジル。26）

```text
RE:TR4CKS Player de Música
```

ロシア語（27）

```text
RE:TR4CKS Музыкальный плеер
```

ヒンディー語（25）

```text
RE:TR4CKS म्यूज़िक प्लेयर
```

**pt・ru・hiは、英語・日本語と別の名前にした**（2026-12-25）。経緯：App Store Connectでポルトガル語（ブラジル）を追加し、名前に`RE:TR4CKS Local Music Player`を入れたら、「入力したアプリ名はすでに使用されています」（商標の申し立てを案内する文）で保存できなかった。pt-BRとruの名前を別の名前（上の3つ）に替えても、同じエラーが出た（サブタイトルの「保存できませんでした」は、名前が無効なことの連鎖で、サブタイトル自体の不備ではない）。**ページを再読み込み（F5）したら、エラーは消えた**。文字列が他と被っていたのではなく、**画面の状態の不具合だった可能性が高い**（原因は分からない。調べた範囲のAppleのフォーラムには、似た症状と、別の名前にする回避策の書き込みがあったが、公式の説明ではない）。そのため、**「別の名前でないと通らない」わけではない**。名前を3言語で変えたのは、**検索のため**（Playと同じ判断。`docs/google-play-listing.md`の4節）。英語名のままにしたければ、そうしてよい（キーワード欄に各言語の語が入っているので、効き方の差は小さいと考えられるが、測っていない）。保存できなかったときは、まず再読み込みを試す。

### サブタイトル（上限30）

英語（29）

```text
Non-Stop Medley of Your Music
```

日本語（29）

```text
好きな位置から好きな秒数だけ再生する「メドレー」を楽しもう
```

ポルトガル語（ブラジル。30）

```text
Medley sem parar da sua música
```

ロシア語（26）

```text
Нон-стоп попурри из музыки
```

ヒンディー語（29）

```text
आपके संगीत का नॉन-स्टॉप मेडले
```

### カテゴリ

ミュージック（セカンダリなし）。言語共通。

## 2. 英語（U.S.）のバージョン情報

### プロモーション用テキスト（134/170）

```text
Choose where each song starts and how long it plays. Play your library like a DJ set and rediscover forgotten favorites. No streaming.
```

### 概要（2688/4000）

```text
Play your own music like a DJ set.

RE:TR4CKS is a music player built around Medley playback, playing each track from a start point and for a duration you choose. There is no streaming: it plays the music available in your device's media library, offline.

Chain songs together and forgotten favorites come back into rotation. Each shuffle makes a different mix.

Old favorites. Deep cuts from albums you used to love. Tracks you forgot were even in your library. Even with a large music collection, it's easy to end up listening to the same familiar songs again and again.

With Medley mode, you choose where playback starts and how long each track plays. RE:TR4CKS then moves through your shuffled music automatically, letting you revisit more of your collection in less time.

There are no DJ tools such as beat matching. RE:TR4CKS is a jukebox-style music player made for listening to your library non-stop.

When something catches your attention, switch to normal playback and enjoy the full song.

RE:TR4CKS isn't about finding new music. It's about rediscovering the music you already have.

Key features

• Offline playback of music available in your device’s media library (no streaming)
• Medley playback with adjustable start position, playback duration, fade-in, and fade-out
• Non-repeating shuffle that plays every track before starting another pass
• Shuffle progress is preserved, so you can listen to something else and return where you left off
• A "Resume" tab keeps the artists, albums and multi-selections you have played, so you can pick up where you left off at any time
• A "Recent" tab lists songs recently added to your device's media library, grouped by artist and by the day they were added, ready to play
• Switch between normal and Medley playback
• Browse and search by song, artist, and album
• Sorting and filters for short tracks and non-music audio
• Background playback and lock-screen controls
• Home-screen widget showing the currently playing track

Your music stays on your device

Your music library and listening activity are not uploaded or synced to any server, and no account is needed. To show ads (Google AdMob) and process Pro subscriptions (RevenueCat), device and purchase information is sent to those companies. Ads may be personalized, depending on your consent and device settings. See the Privacy Policy for details.

The App is free to use, with a banner ad shown in the free tier. Pro (monthly subscription) removes ads.

Music is not included. You need compatible music available in your device’s media library that you have the right to play.

Terms of Use (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

### このバージョンの最新情報（1.7.0。124/4000）

```text
Added Portuguese, Russian and Hindi. The app follows your device language, and you can also choose the language in Settings.
```

### キーワード（100/100）

ASCIIなので100文字＝100バイト。App Store Connectに入った（残り0。2026-12-11、利用者の報告）。

```text
offline,shuffle,mix,jukebox,library,album,artist,background,rediscover,audio,songs,tracks,mp3,random
```

## 3. 日本語のバージョン情報

### プロモーション用テキスト（69/170）

```text
好きな位置から好きな秒数だけ再生する「メドレー」で、クラブでDJがプレイするように曲を次々に。忘れていた曲に出会えるミックスが生まれます。
```

### 概要（1208/4000）

```text
クラブでDJがプレイするように、ライブラリの曲をメドレーで次々に。

RE:TR4CKSは、指定した位置から一定時間ずつ曲を再生する「メドレー」機能を備えた音楽プレイヤーです。ストリーミングは使わず、端末のメディアライブラリの曲をオフラインで再生します。次々と曲をつないでいくことで、忘れていた曲にも出会える、その日のミックスが生まれます。

昔よく聴いたアルバムの一曲、好きだったアーティストの隠れた曲、存在すら忘れていた曲。たくさんの音楽を持っていても、いつの間にか聴く曲はいつも同じになりがちです。

メドレーでは、「20秒から60秒間」のように再生する位置と長さを指定し、シャッフルした曲をテンポよく聴いていけます。曲の聴きどころをフェードでつなぎながら、DJがフロアで曲を送り出していくように、次の曲へ進んでいきます。

ビート合わせなどのDJ機能はありません。ライブラリの曲を、止まらずに聴き進める、ジュークボックスのような音楽プレイヤーです。

主な機能

・端末のメディアライブラリで利用できる音楽をオフライン再生（ストリーミングは使いません）
・曲の開始位置、再生時間、フェードイン／フェードアウトを指定できるメドレー再生
・全曲を聴き終えるまで同じ曲を繰り返さないシャッフル
・シャッフルの進行状況を保持し、途中で別の曲を聴いても続きから再開
・「続きから」タブに、再生したアーティスト、アルバム、複数選択などを残し、いつでも途中から再開
・「最近追加」タブで、端末のメディアライブラリに最近追加した曲をアーティストごと・追加した日ごとに確認して再生
・通常再生とメドレー再生の切り替え
・楽曲、アーティスト、アルバムから検索・再生
・短い曲や音楽以外の音声を対象にした並べ替えとフィルター
・バックグラウンド再生とロック画面操作
・現在再生中の曲を表示するホーム画面ウィジェット
・日本語／英語表示

音楽と再生状況は端末内に

音楽ライブラリや再生状況をサーバーへアップロードしたり、クラウド同期したりすることはありません。アカウント登録も不要です。広告の表示（Google AdMob）とPro購読の処理（RevenueCat）のために、端末情報や購入情報などがそれぞれの会社へ送信されます。広告は、同意や端末の設定に応じて、パーソナライズされる場合があります。詳しくはプライバシーポリシーをご覧ください。

本アプリは無料でご利用いただけます（バナー広告表示）。Pro（月額購読）で広告を非表示にできます。

本アプリに音楽は含まれません。ユーザー自身が再生する権利を持ち、端末のメディアライブラリで利用できる対応楽曲が必要です。

利用規約（EULA）: https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

### このバージョンの最新情報（1.7.0。62/4000）

```text
ポルトガル語・ロシア語・ヒンディー語の表示に対応しました。端末の言語に合わせて切り替わり、設定から言語を選ぶこともできます。
```

### キーワード（94/100）

優先度の高い順（17語、94文字、244バイト）。上限は文字数で数える：全部がApp Store Connectに入った（2026-12-11、利用者の報告）。

```text
音楽,プレイヤー,オフライン,シャッフル,ミックス,ランダム再生,連続再生,アルバム,アーティスト,ミュージック,プレーヤー,楽曲,再発見,ウィジェット,ローカル,mp3,ジュークボックス
```

## 3-1. ポルトガル語・ロシア語・ヒンディー語のバージョン情報

アプリ本体がこの3言語に対応する版（要件 v2.191〜v2.192）を出すときに、App Store Connectの「アプリ情報」と「バージョン情報」で言語を追加して貼る（App Store Connect上の言語名は「ポルトガル語（ブラジル）」「ロシア語」「ヒンディー語」）。**まだ公開していない（版は1.7.0。リリース日は未定）**。**英語（U.S.）の概要にあった「Japanese and English interface」の行は、利用者の判断（2026-12-24）で削除した**（日本語の概要にはもともと無く、pt・ru・hiの文面にも入れていない）。アプリ名は3言語とも、英語・日本語と別の名前（上の1節。英語名では保存できなかった）。サブタイトルも上の1節。

文面はネイティブの確認を受けていない（公開前に、読める人に見てもらうのが望ましい）。スクリーンショットは、Androidは`docs/google-play-assets/screenshots/{pt,ru,hi}/`、iOSは`docs/app-store-assets/screenshots/{pt-BR,ru,hi}`（1206x2622の1サイズ。置き場の節）に作ってある（iOSはiPhone 18 Proの Simulator で撮影。作り方は`docs/requirements.md` 13.10と v2.193。**ロック画面とウィジェットの2枚は、日英の旧キャプチャの流用**で、システムの文字は日本語のまま）。App Store Connectへは未アップロード。**最新情報は、この版の内容だけを書く**（言語を足した旨だけ）。

### 3-1.1 ポルトガル語（ブラジル）

#### プロモーション用テキスト（138/170）

```text
Escolha onde cada música começa e quanto toca. Toque sua biblioteca como em um set de DJ e redescubra favoritos esquecidos. Sem streaming.
```

#### 概要（2951/4000）

```text
Toque suas próprias músicas como em um set de DJ.

O RE:TR4CKS é um player de música criado em torno da reprodução em Medley: cada faixa toca a partir de um ponto de início e pela duração que você escolher. Não há streaming: ele toca a música disponível na biblioteca de mídia do seu dispositivo, offline.

Encadeie as músicas e os favoritos esquecidos voltam à rotação. Cada modo aleatório gera uma mixagem diferente.

Antigos favoritos. Faixas escondidas de álbuns que você amava. Músicas que você nem lembrava que estavam na biblioteca. Mesmo com uma coleção grande, é fácil acabar ouvindo sempre as mesmas músicas de sempre.

No modo Medley, você escolhe onde a reprodução começa e por quanto tempo cada faixa toca. O RE:TR4CKS então percorre sua música em ordem aleatória automaticamente, para você revisitar mais da sua coleção em menos tempo.

Não há ferramentas de DJ, como sincronização de batidas. O RE:TR4CKS é um player no estilo jukebox, feito para ouvir sua biblioteca sem parar.

Quando algo chamar sua atenção, mude para a reprodução normal e aproveite a música inteira.

O RE:TR4CKS não serve para descobrir música nova. Ele serve para redescobrir a música que você já tem.

Principais recursos

• Reprodução offline da música disponível na biblioteca de mídia do dispositivo (sem streaming)
• Reprodução em Medley com início, duração, fade-in e fade-out ajustáveis
• Modo aleatório sem repetição: todas as faixas tocam antes de uma nova rodada
• O progresso do modo aleatório é mantido: você pode ouvir outra coisa e voltar de onde parou
• A aba "Continuar" guarda os artistas, álbuns e seleções múltiplas que você tocou, para retomar de onde parou a qualquer momento
• A aba "Recentes" lista as músicas adicionadas há pouco à biblioteca de mídia do dispositivo, agrupadas por artista e por dia de adição, prontas para tocar
• Alterne entre a reprodução normal e o Medley
• Navegue e pesquise por música, artista e álbum
• Ordenação e filtros para faixas curtas e áudios que não são música
• Reprodução em segundo plano e controles na tela de bloqueio
• Widget na tela inicial que mostra a faixa em reprodução

Sua música fica no seu dispositivo

Sua biblioteca de música e seu histórico de reprodução não são enviados nem sincronizados com nenhum servidor, e não é preciso criar conta. Para exibir anúncios (Google AdMob) e processar as assinaturas Pro (RevenueCat), informações do dispositivo e da compra são enviadas a essas empresas. Os anúncios podem ser personalizados, conforme seu consentimento e as configurações do dispositivo. Veja a Política de Privacidade para mais detalhes.

O app é gratuito, com um banner de anúncio na versão gratuita. O Pro (assinatura mensal) remove os anúncios.

Não há música incluída. Você precisa de músicas compatíveis disponíveis na biblioteca de mídia do dispositivo que tenha o direito de reproduzir.

Termos de Uso (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

#### このバージョンの最新情報（153/4000）

```text
Agora o app também está disponível em português, russo e hindi. Ele segue o idioma do dispositivo, e você também pode escolher o idioma em Configurações.
```

#### キーワード（99/100）

```text
música,tocador,offline,aleatório,mix,medley,álbum,artista,biblioteca,mp3,jukebox,widget,faixas,fade
```

### 3-1.2 ロシア語

#### プロモーション用テキスト（139/170）

```text
Выберите, с какого места и сколько играет каждая песня. Слушайте коллекцию, как DJ-сет, и вспоминайте забытые любимые треки. Без стриминга.
```

#### 概要（2880/4000）

```text
Слушайте свою музыку, как DJ-сет.

Музыкальный плеер RE:TR4CKS построен вокруг режима «Попурри»: каждый трек играет с выбранного вами места и столько секунд, сколько вы зададите. Никакого стриминга: играет музыка из медиатеки устройства, без интернета.

Соединяйте песни одну за другой, и забытые любимые треки вернутся в ротацию. Каждое перемешивание даёт новый микс.

Старые любимцы. Редкие песни с альбомов, которые вы когда-то любили. Треки, о которых вы забыли, что они есть в вашей коллекции. Даже при большой коллекции легко снова и снова слушать одно и то же.

В режиме «Попурри» вы выбираете, с какого места начинается воспроизведение и сколько играет каждый трек. RE:TR4CKS сам проходит по вашей перемешанной музыке, и вы успеваете вспомнить больше песен за меньшее время.

Инструментов диджея, таких как подгонка битов, здесь нет. RE:TR4CKS задуман как плеер в духе музыкального автомата, чтобы слушать вашу коллекцию без остановки.

Когда что-то зацепит, переключитесь на обычное воспроизведение и дослушайте песню целиком.

RE:TR4CKS не про поиск новой музыки. Он про то, чтобы заново открыть музыку, которая у вас уже есть.

Основные возможности

• Воспроизведение музыки из медиатеки устройства без интернета (без стриминга)
• Режим «Попурри» с настраиваемыми началом, длительностью, нарастанием и затуханием
• Перемешивание без повторов: сначала играют все треки, и только потом начинается новый круг
• Прогресс перемешивания сохраняется: можно послушать что-то другое и вернуться на то же место
• Вкладка «Продолжить» хранит исполнителей, альбомы и наборы песен, которые вы включали, чтобы в любой момент продолжить с того же места
• Вкладка «Недавние» показывает песни, недавно добавленные в медиатеку устройства, сгруппированные по исполнителю и дню добавления, готовые к воспроизведению
• Переключение между обычным воспроизведением и «Попурри»
• Просмотр и поиск по песням, исполнителям и альбомам
• Сортировка и фильтры для коротких треков и не музыкальных файлов
• Воспроизведение в фоне и управление с экрана блокировки
• Виджет на главном экране с текущим треком

Ваша музыка остаётся на вашем устройстве

Ваша музыкальная библиотека и история прослушивания не загружаются и не синхронизируются ни с каким сервером, аккаунт не нужен. Чтобы показывать рекламу (Google AdMob) и обрабатывать подписки Pro (RevenueCat), данные об устройстве и покупках передаются этим компаниям. Реклама может быть персонализированной, в зависимости от вашего согласия и настроек устройства. Подробности есть в Политике конфиденциальности.

Приложение бесплатное: в бесплатной версии показывается баннерная реклама. Pro (ежемесячная подписка) отключает рекламу.

Музыка в приложение не входит. Вам нужна подходящая музыка в медиатеке устройства, которую вы вправе воспроизводить.

Условия использования (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

#### このバージョンの最新情報（134/4000）

```text
Теперь приложение доступно также на португальском, русском и хинди. Оно следует языку устройства, а язык можно выбрать и в настройках.
```

#### キーワード（96/100）

```text
музыка,плеер,офлайн,перемешать,микс,попурри,альбом,исполнитель,библиотека,mp3,виджет,треки,песни
```

### 3-1.3 ヒンディー語

#### プロモーション用テキスト（134/170）

```text
चुनें कि हर गाना कहाँ से शुरू हो और कितनी देर चले। अपनी लाइब्रेरी DJ सेट की तरह सुनें और भूले पसंदीदा गाने फिर खोजें। स्ट्रीमिंग नहीं।
```

#### 概要（2663/4000）

```text
अपना संगीत DJ सेट की तरह सुनें।

RE:TR4CKS एक म्यूज़िक प्लेयर है, जो "मेडले" प्लेबैक पर बना है: हर ट्रैक आपके चुने हुए शुरुआती बिंदु से और आपकी चुनी अवधि तक चलता है। इसमें स्ट्रीमिंग नहीं है: यह आपके डिवाइस की मीडिया लाइब्रेरी में मौजूद संगीत ऑफ़लाइन चलाता है।

गानों को एक के बाद एक जोड़ें, और भूले हुए पसंदीदा गाने फिर से सुनने में आने लगते हैं। हर शफ़ल एक नया मिक्स बनाता है।

पुराने पसंदीदा गाने। उन एल्बमों के छिपे हुए गाने, जिन्हें आप कभी बहुत पसंद करते थे। ऐसे ट्रैक, जो लाइब्रेरी में हैं यह आप भूल चुके थे। बड़ा संगीत संग्रह होने पर भी बार-बार वही जाने-पहचाने गाने सुनना आसान है।

मेडले मोड में आप चुनते हैं कि प्लेबैक कहाँ से शुरू हो और हर ट्रैक कितनी देर चले। फिर RE:TR4CKS आपके शफ़ल किए हुए संगीत में अपने आप आगे बढ़ता रहता है, ताकि आप कम समय में अपने संग्रह का ज़्यादा हिस्सा दोबारा सुन सकें।

इसमें बीट मैचिंग जैसे DJ टूल नहीं हैं। RE:TR4CKS जूकबॉक्स जैसा म्यूज़िक प्लेयर है, जो आपकी लाइब्रेरी को बिना रुके सुनने के लिए बना है।

कोई गाना पसंद आए तो सामान्य प्लेबैक पर जाएँ और पूरा गाना सुनें।

RE:TR4CKS नया संगीत खोजने के लिए नहीं है। यह आपके पास पहले से मौजूद संगीत को दोबारा खोजने के लिए है।

मुख्य सुविधाएँ

• डिवाइस की मीडिया लाइब्रेरी में मौजूद संगीत का ऑफ़लाइन प्लेबैक (स्ट्रीमिंग नहीं)
• शुरुआत, अवधि, फ़ेड इन और फ़ेड आउट बदलने योग्य मेडले प्लेबैक
• बिना दोहराव का शफ़ल: हर ट्रैक एक बार चलने के बाद ही नया दौर शुरू होता है
• शफ़ल की प्रगति सुरक्षित रहती है, इसलिए आप कुछ और सुनकर वहीं लौट सकते हैं जहाँ छोड़ा था
• "जारी रखें" टैब में आपके चलाए कलाकार, एल्बम और एक साथ चुने गए गाने रहते हैं, ताकि आप कभी भी वहीं से सुनना जारी रख सकें
• "हाल के" टैब में डिवाइस की मीडिया लाइब्रेरी में हाल में जोड़े गए गाने कलाकार और जोड़ने के दिन के अनुसार समूह में दिखते हैं, चलाने के लिए तैयार
• सामान्य और मेडले प्लेबैक के बीच बदलाव
• गाने, कलाकार और एल्बम के अनुसार ब्राउज़ और खोज
• छोटे ट्रैक और संगीत के अलावा ऑडियो के लिए क्रम और फ़िल्टर
• बैकग्राउंड प्लेबैक और लॉक स्क्रीन से नियंत्रण
• चल रहे ट्रैक को दिखाने वाला होम स्क्रीन विजेट

आपका संगीत आपके डिवाइस पर ही रहता है

आपकी म्यूज़िक लाइब्रेरी और सुनने की गतिविधि किसी सर्वर पर अपलोड या सिंक नहीं होती, और खाते की ज़रूरत नहीं है। विज्ञापन दिखाने (Google AdMob) और Pro सदस्यता प्रोसेस करने (RevenueCat) के लिए डिवाइस और खरीदारी की जानकारी उन कंपनियों को भेजी जाती है। आपकी सहमति और डिवाइस की सेटिंग के अनुसार विज्ञापन आपके हिसाब से दिखाए जा सकते हैं। ब्योरे के लिए गोपनीयता नीति देखें।

ऐप मुफ़्त है; मुफ़्त संस्करण में बैनर विज्ञापन दिखता है। Pro (मासिक सदस्यता) विज्ञापन हटा देती है।

संगीत ऐप में शामिल नहीं है। आपके डिवाइस की मीडिया लाइब्रेरी में आपके पास ऐसा संगीत होना चाहिए जिसे चलाने का आपको अधिकार हो।

उपयोग की शर्तें (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
```

#### このバージョンの最新情報（125/4000）

```text
ऐप अब पुर्तगाली, रूसी और हिन्दी में भी उपलब्ध है। यह डिवाइस की भाषा के अनुसार चलता है, और आप सेटिंग में भी भाषा चुन सकते हैं.
```

#### キーワード（93/100）

```text
संगीत,म्यूज़िक,प्लेयर,ऑफ़लाइन,शफ़ल,मिक्स,मेडले,एल्बम,गाने,कलाकार,लाइब्रेरी,mp3,विजेट,जूकबॉक्स
```

## 4. App Reviewに関する情報

### 連絡先

- 名: `masashi`
- 姓: `yasaka`
- 電話番号: App Store Connectに登録した国際形式の番号
- メール: `masashi.yasaka@gmail.com`

### メモ

```text
RE:TR4CKS is a music player designed around a specific listening experience: rediscovering music already available in the user’s media library. It plays that music offline and does not stream.

Users with large personal music libraries often return to the same familiar tracks while older album tracks and forgotten music remain untouched. RE:TR4CKS is designed to bring those tracks back into rotation.

Its primary differentiating feature is Medley mode. The user can choose a start position and playback duration—for example, starting 20 seconds into each track and playing for 60 seconds—together with fade-in and fade-out settings. The app plays the configured portion and then automatically advances to the next track, allowing more of a personal library to be revisited in a shorter time.

The shuffle system supports this experience by avoiding repeats until the current pass is complete. Shuffle progress is preserved, so the user can temporarily play a specific song and later return to the previous shuffle session. Normal full-track playback remains available at any time.

No account or sign-in is required. The app contains no music and provides no streaming service. It plays compatible music already available in the device’s media library.

To test the primary experience:
1. Launch RE:TR4CKS and allow access to the media library. In the free tier, an ad-consent screen from Google AdMob and then the App Tracking Transparency prompt may follow; the app works the same with either answer.
2. Select a track from Songs, Artists, or Albums.
3. Start shuffle playback.
4. Open the player and enable Medley mode.
5. Adjust the start position, playback duration, fade-in, and fade-out.
6. Verify that playback automatically advances after the configured duration.
7. Select another song manually, then return to the shuffle session to verify that its progress is preserved.
8. Lock the device to verify background playback and lock-screen controls.
9. Open Settings > Pro to view the subscription offer and (optionally, using a Sandbox Apple ID) complete a purchase to verify that the banner ad disappears.

IMPORTANT FOR REVIEW:
Because RE:TR4CKS plays music from the device media library and does not include or download music, a review device with no compatible music may show an empty library.

A screen recording demonstrating the primary experience is attached.

The app does not include streaming, cloud synchronization, or accounts, and it has no analytics or tracking code of its own. Data is collected only by the third-party SDKs declared in App Privacy: the Google Mobile Ads SDK (ads may be personalized; in the free tier the app asks for App Tracking Transparency permission before using the IDFA, through the message configured in Google AdMob's consent tool, and nothing in the app depends on the answer; Pro subscribers see no ads and are not asked) and RevenueCat (purchases). The free tier shows a banner ad (Google AdMob); a Pro monthly auto-renewable subscription (RevenueCat) removes it. The Pro screen is reachable from Settings. To test the subscription without a real charge, please use a Sandbox Apple ID (Settings > App Store > Sandbox Account on the review device, or App Store Connect > Users and Access > Sandbox Testers).

Photo Library APIs are referenced by an included image-processing library. RE:TR4CKS does not provide a photo picker and does not upload photos or music.
```

審査用の添付ファイルは、実機操作の画面収録 `RPReplay_Final1789391595.mp4`。

---

## 履歴・設定の記録

RE:TR4CKS iOS版のApp Store Connect入力用テキスト。1.1.0でホーム画面ウィジェット（表示専用）を追加。1.1.1でAdMobバナー広告とRevenueCatによるPro月額購読（広告非表示）を追加。通知操作、指定フォルダ除外はAndroid限定の機能のため、引き続き掲載文へ含めない。

### 最新情報の書き方の方針（言語を足す版）

**今回の版の内容だけを書く**（1.4.1からの方針のまま）。中身は、ポルトガル語・ロシア語・ヒンディー語の追加の1行だけ（要件 v2.191・v2.192）。**言語の追加はiOSにも入るので、Androidの掲載文と同じ趣旨で書く**（イコライザーはAndroidだけなので入れない）。英語（U.S.）・日本語・ポルトガル語（ブラジル）・ロシア語・ヒンディー語の5言語に入れる（3-1節の3言語は、ここで先に書いたものを、その節にも置いてある）。

### 最新情報の書き方の方針（1.5.0）

1.4.1と同じく、**今回の版の内容だけを書く**。1.5.0のiOSに入る利用者向けの変更は、リピートOFFで最後まで再生し終えたあとの続きの保存を先頭へ戻す修正（要件 v2.166〜v2.169）だけなので、日英とも1行にした。**イコライザーはAndroidだけの機能なので、iOSの掲載文に入れない**。症状（同じアーティストなどをもう一度再生すると、最後の1曲だけで止まる）で書く。

### 最新情報の書き方の方針（1.4.1）

**今回の版の内容だけを書く**（利用者の指示、2026-12-15：「リリースノートは今回だけの内容にしたい」。広告のパーソナライズやATTの確認は、インストールすれば分かり、アプリ内の案内も出るので、前の版の項目を残さない）。1.4.1の中身は、再生キューから外すときの確認メッセージの文言だけなので、日英とも1行にした。症状のある不具合ではないので「読みやすくしました」にとどめる。以下は、1.4.0で採った方針（前の版の項目を残していた。1.4.1で、やめた）。

### 最新情報の書き方の方針（1.4.0）

英語：新しい内容は、広告のパーソナライズ可と、ATTの確認が出ること（Proには出ない。要件 v2.139・v2.141）の1項目。**ATTの確認が出ることを、正直に書く**（審査でも、利用者にも、見て分かる変更のため）。1.3.3は公開から間もなく、更新していない利用者もいるので、1.3.3の目玉だった「最近追加」とキューのスワイプ削除は残し、残りの項目（「最初から」・軽微な不具合）は省いた。

日本語：英語版と同じ考え方（292文字）。

### 共通設定

- アプリ名: `RE:TR4CKS Local Music Player`
- サポートURL: `https://yskms.github.io/retracks/`
- マーケティングURL: `https://yskms.github.io/retracks/`
- プライバシーポリシーURL（英語・日本語共通）: `https://yskms.github.io/retracks/privacy-policy.html`
- バージョン: `1.5.0`（ビルド29を作成済み）。**`app.json`は1.7.0（Android versionCode 18）へ上げてある**（2026-12-25。iOSの次のビルドも1.7.0になる。1.6.0・1.6.1の変更〔イコライザーのスライダーと、その並びの入れ替え〕はAndroidだけなので、iOSの掲載文には入れない。1.7.0は、ポルトガル語・ロシア語・ヒンディー語の表示への対応で、iOSにも出す）。1.4.1は、ビルド28で審査を通過して公開済み（2026-12-20、利用者の報告。要件定義書 v2.163）。1.4.0は、ビルド27で審査を通過した（2026-12-15、利用者の報告と、Appleのメール。要件定義書 v2.155）
- 著作権: `2026 yskms`
- ビルド: 1.5.0はビルド`29`（App Version `1.5.0`、2026-12-22に`eas build --local --profile production`で作成し、検査済み。`build-output/retracks-1.5.0-b29.ipa`。直前のリモート番号は28。同日`eas submit`でApp Store Connectへアップロード〔提出ID `166b3eeb-01f5-43a1-930f-3993c1419e6e`〕）。App Store審査へ提出済み〔2026-12-22、利用者の報告。審査の結果は未確認〕。IPAは削除済み。1.4.1はビルド`28`（公開済み。App Version `1.4.1`、2026-12-15に`eas build --local --profile production`で作成し、検査済み。`build-output/retracks-1.4.1-b28.ipa`。同日`eas submit`でApp Store Connectへアップロード〔提出ID `fbee6f3c-d39b-426b-8a31-20cd2ed2fe99`。Apple側の処理の完了は未確認〕。直前のリモート番号は27）。1.4.0は、下のビルド`26`が`ITMS-91064`でInvalid Binaryになったため、ビルド`27`に差し替えて審査を通過した（2026-12-15、要件定義書 v2.151〜v2.155）。ビルド`26`（App Version `1.4.0`、2026-12-14に`eas build --local --profile production`で作成し、同日`eas submit`でApp Store Connectへアップロード〔提出ID `66efe548-34fa-4426-85eb-e6a3df34e692`〕。TestFlightでの確認は行わず〔利用者の判断〕、App Store審査へ提出済み〔2026-12-14、利用者の報告。審査の結果は未確認〕。直前のリモート番号は25）。1.3.3はビルド25（App Version `1.3.3`、2026-12-10に`eas build --local --profile production`で作成し、2026-12-11に`eas submit`でApp Store Connectへアップロード〔提出ID `0bd4ea92-c2f4-434e-8043-4d38701bd52c`〕。TestFlightで確認済み、App Store審査へ提出済み〔2026-12-11、いずれも利用者の報告。審査の結果は未確認〕。直前のリモート番号は24）。1.3.2はビルド24（公開済み。2026-12-11のApp Store Connectの表示が「配信準備完了」。App Version `1.3.2`、2026-10-30に`eas build --local --profile production`で作成し、同日`eas submit`でApp Store Connectへアップロード〔提出ID `62ab4ebe-374f-4994-aeb6-170ad00ee088`〕。TestFlightでの確認とApp Store審査への提出は未。直前のリモート番号は23）。1.3.1はビルド23で公開済み（2026-10-30に利用者の報告で確認。ビルド23：App Version `1.3.1`、2026-10-29に`eas build --local --profile production`で作成し、同日`eas submit`でApp Store Connectへアップロード〔提出ID `34364134-8b47-45ae-9aed-140f68802931`〕。TestFlightで確認済み、App Store審査へ提出済み〔2026-10-29、いずれも利用者の報告。審査の結果は未確認〕。直前のリモート番号は22）。1.3.0はビルド22で公開済み（2026-10-29に確認、利用者の報告。ビルド22は2026-10-28に`eas build --local --profile production`で作成し、同日`eas submit`でApp Store Connectへアップロード〔提出ID `23d695ba-fb7b-4b59-9d57-050c333d42d6`。EAS側のキューで約20分待った〕。TestFlightで確認済み、App Store審査へ提出済み〔2026-10-28、利用者の報告〕、公開された〔2026-10-29に確認、利用者の報告〕。`appVersionSource: remote`で自動採番、直前のリモート番号は21）。1.2.0はビルド21で公開済み（2026-10-18に作成・アップロード〔提出ID `50dfb682-10fb-458a-96a2-6de76ba6fb58`〕。TestFlightで確認済み、App Store審査へ提出済み、2026-10-20に公開済みを確認〔いずれも利用者の報告〕。直前のリモート番号は20）。1.1.1はビルド18で公開済み（ビルド17は2026-10-02に`eas build --local` → `eas submit`でTestFlightへアップロード）
- サインインが必要: いいえ
- リリース方法: 自動リリース（1.3.3で確認、2026-12-11、利用者の報告。1.3.2以前の記録は「手動リリース」）
- 価格: 無料（アプリ内課金あり: Pro月額購読）
- 配信方法: 公開
- 配信地域: 175か国または地域
- Appleシリコン搭載Macでの配信: なし
- Apple Vision Proでの配信: なし
- 年齢制限指定: `4+`（上書きなし、年齢適合性URLなし）
- データ収集: あり（6種類、いずれもユーザに関連付けないデータとして申告済み、
  2026-10-02）。姉妹アプリfiltoの既存申告（同じAdMob＋RevenueCat構成）に倣った内容。

  | カテゴリ | データタイプ | 用途 |
  |---|---|---|
  | ID | デバイスID | サードパーティ広告、アプリの機能 |
  | 購入 | 購入履歴 | アナリティクス、アプリの機能 |
  | 使用状況データ | 製品の操作 | サードパーティ広告、アプリの機能 |
  | 使用状況データ | 広告データ | アプリの機能、サードパーティ広告 |
  | 診断 | クラッシュデータ | アプリの機能 |
  | 診断 | パフォーマンスデータ | アプリの機能 |

  クラッシュデータ・パフォーマンスデータはアプリ自体ではなくGoogle Mobile Ads SDKが
  収集するもの。上の表と「トラッキングには使用しない」は、1.3.3までの申告（ATT/IDFA不使用）。
  - **1.4.0（パーソナライズ広告を出す版）の申告は、2026-12-14に次のとおり決めた**：
    「トラッキングに使用」を、**デバイスID・製品の操作・広告データの3つ**に付ける（Appleの定義は「デバイスIDなどを、
    ターゲティング広告や広告効果測定のために、第三者のデータと結びつけること」。IDFAを広告に使うため）。購入履歴・
    クラッシュデータ・パフォーマンスデータには付けない。アプリの`PrivacyInfo.xcprivacy`の`NSPrivacyTracking`は、`false`で、
    `NSPrivacyTrackingDomains`のキーも無い（`app.json`の`ios.privacyManifests`と`plugins/withIosPrivacyTrackingDomains.js`。
    trueにするとAppleの規則で広告のドメインを載せる必要があり、載せると、ATTを拒否した利用者で広告が出なくなるおそれがある。
    ビルド26はtrueで`ITMS-91064`になった。要件 v2.151。ストア側の「トラッキングに使用」の申告は、マニフェストとは別）。「ユーザに関連付ける」かは、デバイスIDは
    IDFAそのものなので「関連付ける」が正確と考えるが、Appleの文書に明記が無く、入力時に画面の説明で判断する（1.3.3までは、
    姉妹アプリの申告に倣って、全て「関連付けない」）。GoogleのSDKのデータ開示のページは、データ種別の列挙のみで、
    「トラッキングに使用」の対応表は無い（2026-12-12に確認）。申告はApp Store Connectで、アプリの更新なしに変えられる。
  - **2026-12-14に、App Store Connectへ入力して公開した（公開後の画面で確認）**：デバイスID・製品の操作・広告データの3つとも、
    「ユーザの個人情報に関連付けられる」「トラッキング目的に使用」。目的は変えていない。購入履歴・クラッシュデータ・
    パフォーマンスデータは、「関連付けられない」のまま。「関連付ける」は、Appleの定義の原文は確かめず、IDFAが端末を識別する値で
    あることと、少なめに申告するより多めのほうが安全なことで決めた（要件 v2.146）。App Privacyはビルドの審査と別に反映される。
- ユーザプライバシー選択URL: なし
- コンテンツ配信権: ユーザーのメディアライブラリにある第三者コンテンツへアクセスするため「はい」。必要な権利・許可があることを確認
- 使用許諾契約: Appleの標準使用許諾契約
- カテゴリ: ミュージック（セカンダリなし）
- ルーティングアプリカバレッジファイル: なし
- App Clip: なし
- iMessageアプリ: なし
- App Storeサーバ通知URL: なし
- Sandboxサーバ通知URL: なし
- 1.1.1の経過: ビルド18を審査へ再提出（2026-10-04）→ 公開済み（2026-10-18時点、利用者の報告）。ビルド17の2回の
  差し戻し（メタデータのEULAリンク不足、権限ダイアログの多言語未対応＋アプリ内
  EULAリンク不足）とその対応、ビルド18の作成、却下メッセージへのスクリーン
  レコーディング返信の経緯は`docs/requirements.md` v2.38〜v2.40参照。実機
  （iPhone 8、TestFlight経由）でのバナー広告表示・Sandbox購入・復元・広告
  非表示化は確認済み（ビルド17）。1.1.0はTestFlightへのアップロードのみ
  （2026-09-30、ビルド16。ビルド15はローカルビルド後のsubmitが完了せず
  欠番）で、広告・Pro購読を同時に含めるため審査提出せず1.1.1へまとめた
- 前回申請（1.0.0・ビルド7）: 申請済み・承認済み（2026-09-15）

### スクリーンショットの置き場

**App Store用の素材は、`docs/app-store-assets/`の1か所だけ**（2026-12-25に、`docs/private/app-store-assets/`をここへまとめた）。`.gitignore`は許可リスト方式で、**公開（git管理）するのは`app_store_header_3840x1646.png`の1枚だけ**。ほかは、新しいファイルを足しても無視される（旧iPhoneの実機キャプチャを含むため。外さない）。

- **提出用（現行）: `docs/app-store-assets/screenshots/{pt-BR,ru,hi}/`**。各7枚（メドレー・シャッフル・続きから・最近追加・ライブラリ・ロック画面・ウィジェット。`01-medley.png`〜`07-widget.png`）。**サイズは1206x2622の1つだけ**（App Store Connectの「Dynamic Island搭載iPhone（中型ディスプレイ）」の欄の対応サイズ。ほかに1179x2556も入る）。**6.5インチ・6.9インチの2つは作らない**（利用者の判断、2026-12-25。1290x2796をこの欄へ入れると「サイズが無効です」になる）。
  合成は`docs/app-store-assets/build-assets-v3.sh`（1290x2796のレイアウトで作り、最後に1206x2622へ縮める）。画面はiOS Simulator（iPhone 18 Pro、1206x2622）の実機能キャプチャ（`emulator-capture/ios_capture.py`）で、見出しはAndroidと共通の訳。ロック画面（Simulatorでは再生中の表示が出せない）とウィジェットは、旧iPhone 8のキャプチャを全言語で流用している（システムの表示は日本語のまま）。**pt・ru・hiの1.7.0は、これを使って審査に提出した**。
- **旧版（英語・日本語。公開中）**: `docs/app-store-assets/en-US/`・`ja-JP/`（1290x2796。1.5.0までに上げたもの。6.5インチ版は整理で捨てた）。**新しい見出しの版（v2、2026-12-11）**は`docs/app-store-assets/v2/{en-US,ja-JP}/`（合成は`build-assets-v2.sh`。メドレー・シャッフル・ライブラリ・ロック画面・ウィジェットの5枚。**iPhone 8での新規撮影は見送り**〔2026-12-12、利用者の判断〕、旧ジャケットの既存キャプチャへ新しい見出しを当てた。作り方と代用の箇所は`docs/requirements.md` 13.10）。**v2はApp Store Connectへ未アップロード**。次に英語・日本語を更新するときは、`build-assets-v3.sh`と同じ方法で、1206x2622の1サイズに縮めて上げる。
- そのほかの中身：`dummy-library/`（撮影用のダミー曲）、`covers/`（ダミーのジャケット）、`source_dir/`・`edited-source/`（旧iPhoneの元キャプチャ）、`emulator-capture/`（撮影スクリプト）、`ios-subscription-review/`（サブスクの審査用画像）。

### 過去の最新情報（英語）

#### 1.5.0（ビルド29。公開済み）

```text
Fixed an issue where, with repeat off, playing the same artist or list again after it had finished stopped after just the last song.
```

#### 1.4.1（ビルド28。公開済み）

Made the confirmation message for removing a song from the play queue easier to read.

#### 1.3.2（ビルド24。公開済み）

1.3.2。1.3.1も公開済みだが、更新を遅らせている利用者にも1.3.0の変更が伝わるよう、1.3.0の2項目を残し、1.3.1の巻き戻りの修正は「軽微な不具合」にまとめた。**iOSには、メドレーOFFで鳴っている曲が切れる不具合は無かったはず**（コードを読んだ限り：`activeSegment`が曲ごとに決まり、OFFにしても鳴っている曲は区間のままフェード付きで終わる。iOSで実行して確かめてはいない）なので書かない。足すのは「この曲を最初から」がOFFでも使える、の1行だけ。

```text
Added a new "Recent" tab. Songs you recently added to your device's media library are listed by artist and by the day they were added.
Resuming from the "Resume" tab now also restores that queue's repeat and Medley on/off settings.
"Play this track from the start" is now available with Medley off too.
Fixed minor playback issues.
```

#### 1.3.1（公開済み）

1.3.1。1.3.0の公開から間もないので、Androidの1.3.1（`docs/google-play-listing.md`）と同じく、更新前の利用者にも1.3.0の変更が
伝わるよう、1.3.0の3項目を残して1行を足す（足す1行は、鳴っているシャッフルを始め直す操作の修正）。

```text
Added a new "Recent" tab. Songs you recently added to your device's media library are listed by artist and by the day they were added.
Resuming from the "Resume" tab now also restores that queue's repeat and Medley on/off settings.
Fixed a minor playback issue.
Fixed an issue where tapping the shuffle button for the shuffle that is already playing could jump playback back by a few seconds.
```

#### 1.3.0（公開済み）

1.3.0。新しいタブ「最近追加」、続きから再開でのリピート・メドレーのON/OFFの復元、軽微な不具合の修正の3項目。
文面はAndroidのリリースノート（`docs/google-play-listing.md`の1.3.0）と同じ考え方：メドレーは**ON/OFFだけ**が戻る
（開始位置・秒数・フェードの数値は全体で1つのまま）ので「設定」とは書かず、1巡完了の競合の修正は当てはまる人がほとんど
いないので症状を書かずに「軽微な不具合」とまとめる。iOSでは追加日が`MPMediaItem.dateAdded`なので、Androidの「端末に」ではなく
本文の「端末のメディアライブラリ」に合わせて書く。

```text
Added a new "Recent" tab. Songs you recently added to your device's media library are listed by artist and by the day they were added.
Resuming from the "Resume" tab now also restores that queue's repeat and Medley on/off settings.
Fixed a minor playback issue.
```

#### 1.2.0（公開済み）

iOSでは「端末からの削除」は提供しないので、書かなかった。

```text
Added a new "Resume" tab. The artists, albums and multi-selections you have played are kept in a list, and tapping one picks up where you left off (you can delete any you no longer need).
Fixed an issue where resuming a shuffle could start from the beginning of the track instead of the saved position.
```

#### 1.1.1（公開済み）

正確には1.1.0のウィジェットと1.1.1の広告/Proをまとめて1.1.1として公開した
（1.1.0は審査未提出のため、公開版のユーザーから見るとこの2つが同時に「新機能」になった）。

```text
Added a home-screen widget that shows the currently playing track.
Added a banner ad in the free tier. A new Pro monthly subscription removes ads.
```

### 過去の最新情報（日本語）

#### 1.5.0（ビルド29。公開済み）

```text
リピートOFFで最後まで再生し終えたあと、同じアーティストなどをもう一度再生すると、最後の1曲だけで止まる不具合を修正しました。
```

#### 1.4.1（ビルド28。公開済み）

再生キューから外すときの確認メッセージを、読みやすくしました。

#### 1.3.2（ビルド24。公開済み）

1.3.2（英語版と同じ考え方）。

```text
新しいタブ「最近追加」を追加しました。端末のメディアライブラリに最近追加した曲が、アーティストごと・追加した日ごとに並びます。
「続きから」で再開したとき、そのキューのリピートとメドレーのON/OFFも元に戻るようになりました。
「この曲を最初から」ボタンを、メドレーOFFのときにも使えるようにしました。
再生に関する軽微な不具合を修正しました。
```

#### 1.3.1（公開済み）

1.3.1（英語版と同じ考え方で、1.3.0の3項目を残して1行を足す）。

```text
新しいタブ「最近追加」を追加しました。端末のメディアライブラリに最近追加した曲が、アーティストごと・追加した日ごとに並びます。
「続きから」で再開したとき、そのキューのリピートとメドレーのON/OFFも元に戻るようになりました。
再生に関する軽微な不具合を修正しました。
再生中のシャッフルと同じシャッフルボタンを押すと、再生位置が数秒前に戻ってしまうことがある不具合を修正しました。
```

#### 1.3.0（公開済み）

```text
新しいタブ「最近追加」を追加しました。端末のメディアライブラリに最近追加した曲が、アーティストごと・追加した日ごとに並びます。
「続きから」で再開したとき、そのキューのリピートとメドレーのON/OFFも元に戻るようになりました。
再生に関する軽微な不具合を修正しました。
```

#### 1.2.0（公開済み）

```text
新しいタブ「続きから」を追加しました。再生したアーティスト、アルバム、複数選択したものなどが一覧に残り、タップすると途中から再開できます（不要なものは削除できます）。
シャッフルなどの「続きから再生」で、保存した再生位置まで戻れないことがある不具合を修正しました。
```

#### 1.1.1（公開済み）

```text
現在再生中の曲を表示するホーム画面ウィジェットを追加しました。
無料版にバナー広告を追加しました。Pro（月額購読）で広告を非表示にできます。
```
