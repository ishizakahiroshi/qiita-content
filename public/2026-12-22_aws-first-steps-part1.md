---
title: AWSをはじめて触る【第1部】アカウントを作って守りを固めるまで
tags:
  - AWS
  - 初心者
  - IAM
  - MFA
  - Security
private: false
updated_at: '2026-12-22T14:08:44+09:00'
id: 622110c24ed91657c1d7
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![ヒーロー：AWSをはじめて触る #1 アカウントを作って守りを固めるまで](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-22_aws-first-steps-part1_hero.png)

先に、結論を3行で書きます。

- AWS を初めて触り、Free プランのアカウントを作って、root のパスキー MFA、月 10 USD の予算アラート、IAM のユーザーまで設定しました。サーバー（EC2）はまだ立てていません。
- つまずいたのは、独自ドメインの転送アドレスに AWS の確認コードが届かなかったこと、予算の通知先メールに確認が要ること、手順書の権限では IAM ユーザーが自分の MFA を付けられないことでした。
- 予算はお金を止める仕組みではなく、知らせる仕組みでした。使いすぎを止める役は、クレジットを使い切ったら有料に上げるか閉じるかになる、Free プランの側にあります。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-22_aws-first-steps-part1_infographic.png)

AWS は、実務で触ったことがありませんでした。お小遣いの範囲で触る、AWS の練習の記録です。分かった分だけ書いて、読み返してから次へ進む連載です。お金の決まりは 1 つで、財布からは出さず、Free プランのクレジットの中だけで触ります。各回の終わりに、その回で使ったクレジットと残りを、コンソールで見た値で書きます。第1部は、サーバーを立てる前の「アカウントを作って守りを固める」まで。2026 年 12 月 22 日に、実際に画面を操作した順に並べます。

## 地図と現在地

画面の操作の前に、地図を 2 枚置きます。画面の話だけでは、それが全体のどこの話なのかが分からないからです。

### 外の地図：AWS はどこにあるか

レンタルサーバー、VPS、Vercel、Cloudflare は使ったことがあり、AWS と Azure はまだ、という立場で並べました。今は VPS を 3 台動かしていて、Cloudflare では DNS、Workers、メールの転送を使っています。

![外の地図：だれが何の面倒を見て、どう払うか](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-22_aws-first-steps-part1_fig-outer-map.png)

- レンタルサーバー: 場所を借りてファイルを置く。機械・OS・ミドルウェアは事業者。決まった額
- VPS: サーバー 1 台を月額で借りる。OS から上は自分
- Vercel・Cloudflare: コードやサイトを置けば、サーバーは向こうが見る。無料の枠から始められ、有料のプランは月額＋使った量
- AWS: サーバー・ディスク・IP アドレス・データベース・権限などの部品を組み、部品ごとに使った分だけ払う。EC2 を選べば OS から上は自分、OS まで AWS が運用する部品もある

https://vercel.com/pricing

https://developers.cloudflare.com/workers/platform/pricing/

https://aws.amazon.com/compliance/shared-responsibility-model/

表を作りながら、「このほかにも枠組みはあるのか」「大きな機械を仮想的に分けて割り付けているイメージで合っているのか」と疑問が出ました。表の外側に、自分で面倒を見る範囲がいちばん広いオンプレミスと、いちばん狭い SaaS を足し、横に同じ種類のクラウド（Google Cloud や Oracle Cloud など）とほかの PaaS の事業者を並べれば、だいたいそろいます。AWS の説明でも、クラウドは IaaS・PaaS・SaaS に分かれ、置き方にもクラウド・オンプレミス・その 2 つの組み合わせがあります。オンプレミスの端は、以前の仕事で通ってきていました（自社に物理的なサーバーを置き、Windows の Web サーバーを、ファイアウォールと SSL の証明書で外から使えるようにしていました）。

https://aws.amazon.com/types-of-cloud-computing/

イメージは半分正解で、1 台の物理サーバーを仮想化で何台もの仮想マシンに分けるのが「分ける」側、たくさんの台数を 1 つに見せて自動で増減させるのが「束ねる」側（EC2 Auto Scaling）です。

https://aws.amazon.com/what-is/virtualization/

https://aws.amazon.com/ec2/autoscaling/

![1 本の線：自分で面倒を見る範囲が広い順](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-22_aws-first-steps-part1_fig-spectrum.png)

03 の表は、この線の真ん中を切り出したものです。印を付けた所のうち、初めてなのは今回の AWS だけです。

AWS は、クラウドを、IT のリソースをインターネット経由で要るときに使い、使った分だけ払う形だと説明し、200 を超えるサービスがあるとしています。料金は、要るサービスだけを使う間だけ、長期の契約なしで払う形です。

https://aws.amazon.com/what-is-cloud-computing/

https://aws.amazon.com/pricing/

コンソールのホームの「AWS クレジットの獲得」には、Amplify、Lambda、Bedrock、Aurora か RDS、DynamoDB、EC2、AWS Budgets の 7 つが並んでいました。VPS で借りるサーバー 1 台も、AWS では部品の 1 つ（EC2）です。

### Cloudflare があるのに、AWS や Azure は何がうれしいのか

サイト、Workers、メールの転送、小さな API という今の個人の使い方なら、Cloudflare で足りていて、乗り換えるうれしさはあまりありません。AWS や Azure がうれしいのは、次の 3 つの場面です。

1. **OS から自由に使うサーバーが要る**: Workers はリクエストが来たときにコードが動く作りで、メモリは 128 MB、1 回のリクエストの CPU の時間は無料 10 ms・有料で最大 5 分（既定 30 秒）。HTTP で呼ばれる Workers の経過時間には上限が無く、上限があるのは CPU の時間。CPU を長く使う処理や、好きなソフトを入れる処理は、EC2（Intel・AMD・Arm で 1,000 を超えるインスタンスタイプ）のようにサーバーを丸ごと借りる形が向く
2. **会社のシステムに要る部品が要る**: データベース（Aurora・RDS・DynamoDB）や、IAM の細かい権限。何人もで大きなお金を扱う前提で作られている
3. **会社が使っている AWS・Azure を、仕事で守る・直す**: IAM・リージョン・セキュリティグループ・費用の見方といった作法が要る。Microsoft 365 を契約していれば、すでに Microsoft Entra ID を使っている

https://developers.cloudflare.com/workers/platform/limits/

https://aws.amazon.com/ec2/

https://learn.microsoft.com/en-us/entra/fundamentals/whatis

ただ、境目は近づいています。同じ日の Cloudflare の管理画面には、Containers、VPC（Beta）、Postgres と MySQL（Hyperdrive）が並んでいました。Containers は、Workers で作るアプリの一部として、どの言語・どの実行環境向けのコードでも動かせる仕組みです（Workers の有料プラン）。

https://developers.cloudflare.com/containers/

![Cloudflare が向く仕事、AWS・Azure が向く仕事、近づいている所](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-22_aws-first-steps-part1_fig-fit.png)

今の自分の使い方は「Cloudflare が向く仕事」に収まっています。AWS や Azure を学ぶいちばんの理由は 3 つ目です。

端的にまとめると、止まれない、アクセスが急に増える、そういうシステム全体を、自前で機械をそろえずに組めるのが AWS のうれしさです。Web の入口だけなら、Cloudflare でも耐えられます。混むときだけ台数を増やしてその分だけ払えるので、いちばん混む日に合わせて機械を買っておかなくて済みます（AWS の説明の「決まった出費を使った分だけの出費に置き換える」と、EC2 を決めた方針で自動で増減させる Auto Scaling）。

https://aws.amazon.com/what-is-cloud-computing/

https://aws.amazon.com/ec2/autoscaling/

### お金の大きさ。似たことを AWS でやるといくらか

これまでの金額は、レンタルサーバーが月 500 円か 1,000 円、VPS が月 2,000 円くらい、米国の VPS が 4 GB くらいで月 770 円、Cloudflare は基本 0 円で、アクセスが増えたら月 5 USD くらいです。AWS で似たことをやるといくらかを、2026-12-22 時点の公式の値段で、1 か月（730 時間）つけっぱなしとして計算しました（円は仮に 1 USD＝150 円）。

- EC2 t3.micro（1 GiB、東京）: 本体 0.0136 USD／時 → 9.93 USD、公開 IPv4 0.005 USD／時 → 3.65 USD、ディスク gp3 8 GB（0.096 USD／GB・月）→ 0.77 USD。計 約 14.35 USD（約 2,150 円）
- EC2 t3.medium（4 GiB、東京）: 本体 0.0544 USD／時 → 39.71 USD。計 約 44.13 USD（約 6,620 円）
- Lightsail（IPv4 つき）: 0.5 GB 5 USD／1 GB 7 USD／2 GB 12 USD／4 GB 24 USD（約 3,600 円）。地域ごとの値段の書き分けは無く、東京の値段かは未確認
- Lambda: 100 万リクエストあたり 0.20 USD ＋ メモリと時間の分。毎月 100 万リクエストと 40 万 GB 秒は無料。月 1,000 万回・128 MB・1 回 0.05 秒で約 1.80 USD（約 270 円）。バージニア北部の値段で、入口の料金は含まない
- 外へ出る通信は、全サービス・全地域の合計で毎月 100 GB まで無料

https://aws.amazon.com/ec2/pricing/on-demand/

https://aws.amazon.com/ebs/pricing/

https://aws.amazon.com/vpc/pricing/

https://aws.amazon.com/lightsail/pricing/

https://aws.amazon.com/lambda/pricing/

![月の金額：いつもの値段と、AWS の値段](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/06_2026-12-22_aws-first-steps-part1_fig-money.png)

同じ 4 GB で比べると、米国の VPS の 770 円に対して、Lightsail は約 4.7 倍、EC2 の t3.medium のつけっぱなしは約 8.6 倍です。伸び方も、VPS と Lightsail は月の決まった額、EC2 は動かした時間、Lambda は呼ばれた回数と時間の分です。1 台を同じ大きさでつけっぱなしにすると、AWS は安い VPS よりかなり高くつき、うれしくなるのは混むときだけ増やして要らないときは止める・消す使い方をしたとき、というのが今の理解です。Free プランの 120 USD のクレジットなら、t3.micro 1 台のつけっぱなしは 6 か月で約 86 USD で収まります。

並べてみた正直な印象は、値段も違うし、高そうで怖い、でした。VPS は月の額が決まっていますが、AWS は使った分だけかかり、予算も知らせるだけで止めてはくれません。ただ、今のアカウントは Free プランです。AWS の請求の説明のページでは、Free プランは使っている間に料金が発生しない、Paid プランはクレジットを超えた分を払う、と書き分けられていました（2026-12-22 に確認）。クレジットを使い切るか 6 か月たつと、続けるには Paid に上げる必要があり、上げなければアカウントは閉じ、中のデータは 90 日残ったあと消えます。気をつけたいのは、AWS Organizations に入る、AWS Control Tower のランディングゾーンを作る、などをすると、自分で選ばなくても Free プランが自動で Paid に上がることです。今回は最初から、この 2 つには触らないと決めていました。

https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html

https://aws.amazon.com/free/free-tier-faqs/

どの場面で使うにしても、部品ごとに料金がかかり、1 つのアカウントに人もプログラムも入れるので、何かを置く前に、お金の見張り（予算）と鍵の管理（root と IAM）を固めます。それが第1部です。

### AWS の中の地図：第1部はどこか

![AWS の中の地図と、連載の現在地](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/07_2026-12-22_aws-first-steps-part1_fig-aws-map.png)

- アカウント: 契約と請求のまとまり
- 人: root と、IAM のグループ・ユーザー・権限
- お金: クレジットと予算。請求はアカウントにまとめて 1 つ
- 置く物: リージョン（地域）ごと。EC2・ディスク・IP アドレス・セキュリティグループ

第1部は、アカウント、人（root と IAM ユーザーを作るまで）、お金の予算までです。第2部で IAM の権限と MFA、第3部で東京に EC2 を 1 台立てて SSH、第4部で止める・消す・残り物の確認と費用の見方に進みます。

## この順でやると迷いにくい

### 1. 作る前に、古いアカウントが無いかを確かめる

AWS の無料枠の FAQ には、今アカウントを持っている人や過去に持っていた人は、Free プランも無料のクレジットも受けられない、とあります。

https://aws.amazon.com/free/free-tier-faqs/

- root のサインイン画面で「Root user」を選び、メールアドレスを入れて「Next」を押す
- 無ければ `An AWS account with that sign-in information does not exist` と出る
- この方法で分かるのは、そのアドレスに今あるアカウントだけ。昔閉じたものは分からない

### 2. 「Sign up for AWS (advanced)」から登録する

入口は `new` と `advanced` の 2 つがあります。root ユーザー、IAM、リージョンの選択が全部そろっているのは `advanced` です。

- root のメールは、アカウントを取り戻す最後の手段。**確実に届くアドレス**にする
- 独自ドメインの転送アドレスでは、AWS の確認コードが 2 回とも届かなかった（試しのメールは届いた。理由は未確認）
- Gmail の `+` 付きアドレス（`user+aws@example.com` の形）は受け付けられ、すぐ届いた
- 待っていると `Your session has expired` で最初に戻る

### 3. プランは Free を選ぶ

- Free（6 months）: 6 か月が終わるかクレジットを使い切ったら、有料に上げるかを選ぶ。上げなければ自動で閉じる
- Paid: クレジットのあとは使った分だけ請求。**Paid から Free へは戻せない**（FAQ）
- Paid のボタンはオレンジで目立ち、Free のボタンは白。押し間違えに注意
- Free でもカードと電話の確認は要る
- 入った直後: 残りのクレジット 100.00 USD、残りの日数 183 日
- サポートは、Free プランではベーシックだけ選べる

### 4. root に MFA を付ける

- 右上のアカウント名、「セキュリティ認証情報」、「MFA デバイスの割り当て」
- 画面はパスキーかセキュリティキーを勧めている。今回はパスキー
- root の**アクセスキーは作らない**（0 個のまま）
- サインアウトして入り直し、MFA を聞かれるかを確かめる
- 予備の MFA を足すことを、画面も勧めている

ずいぶん前の、以前の仕事で、端末に秘密鍵の入った証明書（クライアント証明書）を入れ、それを持つ端末からしか Web サービスに入れない仕組みを作っていました。パスキーも公開鍵暗号の仕組みを使い、秘密は自分の端末に置かれます。秘密を自分の端末に置いて入る、という考え方は近いと気づきました。AWS は同期するパスキーと、1 台の端末に結び付いたパスキー（セキュリティキー）の両方に対応していて、仕組みは第2部でもう少し見ます。

https://fidoalliance.org/passkeys/

https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_enable_fido.html

### 5. 予算のアラートを作る

- コンソールのホームの「AWS クレジットの獲得」から「AWS Budgets を使用してコスト予算をセットアップする」を始めると、作り終えたときに 20 USD のクレジットが付いた
- テンプレートの月次コスト予算で、金額を 10 USD にした
- テンプレートの通知は、実際の 85%・100% と予測の 100%。10% と 50% を足して 5 本にした
- この予算は `請求タイプ: Credit, Refund` を除いて数える。クレジットを引く前の額で気づける

![月 10 USD の予算と 5 本の通知](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/08_2026-12-22_aws-first-steps-part1_fig-budget-alerts.png)

実際の支出 1・5・8.5・10 USD と、予測 10 USD で知らせます。予算は「上限」ではなく「知らせ」です。

注意点が 2 つあります。

- テンプレートで作った予算の「編集」を押すと、**新しい予算を作る画面**が開いた。直すときは、予算の詳細の「アラート」タブから「アラートの編集」に入る
- 2026 年 9 月 30 日以降に足した通知先のメールは、**受け取る側の確認が要る**。確認するまで予算の通知は届かない

### 6. 請求まわりの設定

- 請求設定の「AWS 無料利用枠アラート」は最初「配信されない」。オンにすると root のメールに届く
- 「CloudWatch 請求アラート」は「一度有効にすると無効にできない」と書いてあるので、今回はオンにしていない
- アカウントの「IAM ユーザーおよびロールによる請求情報へのアクセス」を有効にする（root でしか変えられない）
- Cost Explorer は初回に「24 時間後にもう一度」と出る。開いたあと、コスト異常検知を自動で設定したという無料の案内メールが来た

### 7. IAM のグループとユーザーを作る

グループに付けた AWS 管理ポリシーは 4 つです。

```text
AmazonEC2FullAccess         EC2 まわり
AWSCloudShellFullAccess     ブラウザの中の端末
IAMReadOnlyAccess           IAM を見るだけ
AWSBillingReadOnlyAccess    請求と予算を見るだけ
```

- AdministratorAccess は付けない
- ユーザーは「AWS マネジメントコンソールへのユーザーアクセスを提供する」をオン
- パスワードは「カスタムパスワード」。自動生成だと作成後の画面に表示される
- IAM ユーザーの入口は `https://<アカウントID>.signin.aws.amazon.com/console`。root の入口とは別

## IAM ユーザーが、自分の MFA を付けられなかった

![グループの 4 つの権限と、入っていなかった権限](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/09_2026-12-22_aws-first-steps-part1_fig-iam-permissions.png)

上の 4 つの権限では、IAM ユーザーが自分の MFA を登録できません。IAMReadOnlyAccess の中身は、IAM に対して「フル: リスト」と「制限あり: 読み取り」だけでした。MFA の登録は書き込みにあたります。AWS の公式の一覧で 4 つの中身を確かめても、MFA の登録に使う操作（`EnableMFADevice` など）は、どれにも入っていませんでした（IAM への書き込みは、EC2 の権限にサービス用のロールを作る操作が 1 つだけ）。

https://docs.aws.amazon.com/aws-managed-policy/latest/reference/IAMReadOnlyAccess.html

直すには、root からそのユーザーに MFA を付けるか、自分の MFA だけを管理できる権限を足すかです。どちらにするかは、第2部で権限の考え方から整理します。

## おわりに

守りの設定だけで午前中いっぱいかかりました。サーバーはまだ 1 台も立てていません。予算の通知先メールの確認も、まだ済んでいません。

この回のクレジットは、予算を作った直後の残りが 120.00 USD でした。第1部はサーバーを動かさない設定だけで、第1部の終わりの残りは、第2部の初めにコンソールで確かめて書きます。

第2部で IAM の権限と MFA、第3部で東京に EC2 を 1 台立てて SSH、第4部で止める・消す・残り物の確認と費用の見方、と進めるつもりです。第5部では、いま自分が VPS と Cloudflare で動かしている構成を AWS に置き換えたら、月にいくらで、何がうれしいのかを見積もります。

内部の仕組みや、ここに至るまでの経緯は、個人サイトの記事に書きました。

[詳細を読む（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-22_aws-first-steps-part1/#detail)

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
