---
title: AWSをはじめて触る【第2部】サーバーを立てる前に、EC2とお金の仕組みを自分の言葉にする
tags:
  - AWS
  - EC2
  - 初心者
  - IAM
  - Cloud
private: false
updated_at: '2026-12-22T20:24:45+09:00'
id: 07f7f25943e9d6ad2763
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![ヒーロー：AWSをはじめて触る #2 EC2とお金を自分の言葉にする](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-22_aws-first-steps-part2_hero.png)

先に、結論を3行で書きます。

- AWS の IAM ユーザーに、自分の MFA だけを管理できる権限を足し、パスキーを登録しました。途中で「アクセスが拒否されました」が並びましたが、故障ではなく、MFA なしで入った人をほぼ全部断る決まりが効いていただけでした。
- EC2 は仮想サーバー、AMI はその型です。Docker ならイメージとコンテナ、オブジェクト指向ならクラスとインスタンスに置き換えると、すっと入りました。
- EC2 本体のお金は、立てている時間で決まる「ただの電気代」でした。ただしメーターは 1 つではなく、同じ小さい 1 台でも、外へ出す通信が増えると月 約 2,150 円が約 17,540 円になります。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-22_aws-first-steps-part2_infographic.png)

お小遣いの範囲で触る AWS の練習、第2部です。前回は、アカウントを作って root と予算の守りを固め、ふだん使いの IAM ユーザーを作りました。残した宿題は、その IAM ユーザーが自分の MFA を付けられないことです。

前回の記事：
https://qiita.com/ishizakahiroshi/items/622110c24ed91657c1d7

今回はその宿題を片付けてから、サーバー（EC2）を立てずに一度止まりました。手順は進んだのに、何をしたのかを自分で説明できなかったからです。EC2 の話は全部、触る前の理解で、サーバーはまだ 0 台です。

![AWS の中の地図と、連載の現在地](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-22_aws-first-steps-part2_fig-aws-map.png)

## MFA は、カードと暗証番号の仲間だった

MFA は Multi-Factor Authentication、日本語で多要素認証です。本人だと示す材料には「知っている物」「持っている物」「自分自身」の 3 種類があり、違う種類を 2 つ以上使うのが MFA です。

https://pages.nist.gov/800-63-4/sp800-63.html

![MFA を身近な例で整理した図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-22_aws-first-steps-part2_fig-mfa-society.png)

- マイナンバーカード: カード（持っている物）と暗証番号（知っている物）。MFA の考え方に合う
- パスワードと第2パスワード: どちらも「知っている物」。関門は 2 つでも、種類は 1 つ
- マイナンバーカードに暗証番号が複数あるのは、番号ごとに開く中身が違うから。AWS でいうと、MFA より IAM の許可に近い

https://www.jpki.go.jp/

## IAM ユーザーが、自分の MFA を付けられるようにする手順

直し方は 2 つです。root からそのユーザーに MFA を付けるか、自分の MFA だけを管理できる権限を足すか。root から付けると、足す・替えるたびに root が要るので、権限を足すほうにしました。

### 1. ポリシーを作る（root か、IAM を管理できる人）

IAM の「ポリシー」から「ポリシーの作成」を開き、「JSON」に切り替えて、次を貼ります。AWS の公式の例のままです。

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowViewAccountInfo",
      "Effect": "Allow",
      "Action": "iam:ListVirtualMFADevices",
      "Resource": "*"
    },
    {
      "Sid": "AllowManageOwnVirtualMFADevice",
      "Effect": "Allow",
      "Action": ["iam:CreateVirtualMFADevice"],
      "Resource": "arn:aws:iam::*:mfa/*"
    },
    {
      "Sid": "AllowManageOwnUserMFA",
      "Effect": "Allow",
      "Action": [
        "iam:DeactivateMFADevice",
        "iam:EnableMFADevice",
        "iam:GetUser",
        "iam:GetMFADevice",
        "iam:ListMFADevices",
        "iam:ResyncMFADevice"
      ],
      "Resource": "arn:aws:iam::*:user/${aws:username}"
    },
    {
      "Sid": "DenyAllExceptListedIfNoMFA",
      "Effect": "Deny",
      "NotAction": [
        "iam:CreateVirtualMFADevice",
        "iam:EnableMFADevice",
        "iam:GetUser",
        "iam:ListMFADevices",
        "iam:ListVirtualMFADevices",
        "iam:ResyncMFADevice",
        "sts:GetSessionToken"
      ],
      "Resource": "*",
      "Condition": {
        "BoolIfExists": { "aws:MultiFactorAuthPresent": "false" }
      }
    }
  ]
}
```

https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_examples_aws_my-sec-creds-self-manage-mfa-only.html

- 前半の 3 つは、自分の MFA だけを自分で管理してよい、という許可
- 最後の `DenyAllExceptListedIfNoMFA` は、MFA を使わずに入った人に、登録など一部を除いて全部断る、という決まり

:::note warn
CLI や API をアクセスキーで使っている人に付けると、MFA のトークンを取るまでほとんどの操作が断られます。また、登録する前にパスワードが漏れると、他人が先に MFA を登録できてしまいます。付けたら、間を空けずに登録まで済ませてください。
:::

### 2. グループに付ける

IAM の「IAM ユーザーグループ」から対象のグループを開き、「許可を追加」で、作ったポリシーを付けます。終わったら root からサインアウトします。

### 3. IAM ユーザーで入って、MFA を登録する

入ると「アクセスが拒否されました」が並びます。これで正しい状態です。

![MFA を使って入ったかどうかで分かれる 2 つの状態](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-22_aws-first-steps-part2_fig-mfa-gate.png)

- IAM の「セキュリティ認証情報」を開き、「MFA を割り当てる」を押す
- デバイス名を入れ、「パスキーまたはセキュリティキー」を選んで登録する

公式の例のページには「パスキー」という言葉は見当たりませんでしたが、パスキーの手順のページにある必要な権限は全部入っていて、実際に登録できました。

https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_enable_fido.html

### 4. サインアウトして、入り直す

登録しただけでは、拒否は消えません。入ったときに MFA を使っていないからです。一度サインアウトして、パスキーで入り直すと、EC2 と請求の画面が開きました。

## 会社だと、自分がやるのはどこか

仕事で AWS を使ったことはないので、AWS の公式の勧めと、一般的な形から整理したものです。会社ごとに違います。

![個人で全部やった作業を、会社での役割で色分けした図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/06_2026-12-22_aws-first-steps-part2_fig-company-roles.png)

使う側で入るなら、自分の番は「渡されたログインに MFA を付けて入る」ところからです。公式の勧めでは、本番と開発はアカウントごと分け、変更はコードに書いて、決まった流れで反映します。

https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/organizing-your-aws-environment.html

https://docs.aws.amazon.com/wellarchitected/latest/framework/ops03.html

## EC2 と AMI を、知っているものに置き換える

EC2 のインスタンスは、AWS のクラウドの中の仮想サーバーです。AMI は Amazon Machine Image の略で、サーバーのひな形の総称です。Amazon Linux の略ではありません（昔は「Amazon Linux AMI」という名前の OS もあり、2023 年末でサポートが終わっています）。

https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/concepts.html

https://aws.amazon.com/amazon-linux-ami/

![略語を 1 文字ずつほどいた図：AWS・MFA・IAM・EC2・AMI・EBS](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/07_2026-12-22_aws-first-steps-part2_fig-abbr.png)

![略語を 1 文字ずつほどいた図：VPS・SSH・OS・CPU・IP](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/08_2026-12-22_aws-first-steps-part2_fig-abbr-server.png)

AMI は型、EC2 は型から作った物です。

![AMI は型、EC2 は型から作った物](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/09_2026-12-22_aws-first-steps-part2_fig-ami-mold.png)

| 知っているもの | AMI にあたる | EC2 にあたる |
|---|---|---|
| たい焼き | 型 | 焼いたもの |
| Docker | イメージ | コンテナ |
| オブジェクト指向 | クラス | インスタンス |
| Hyper-V | テンプレート | 仮想マシン |

- 1 つの AMI から何台でも作れて、サーバーを消しても AMI は残る
- 設定を済ませたインスタンスから、新しい AMI を作れる（クラスとインスタンスの関係とは違う所）
- コンテナは土台の OS を分け合うが、EC2 は 1 台ごとに OS を丸ごと持つ
- Hyper-V そのものの役をしているのは、AWS の Nitro

https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/AMIs.html

https://aws.amazon.com/ec2/nitro/

## お金。本体は「ただの電気代」だった

EC2 の本体は、大きさごとに 1 時間いくらで、計算していてもしていなくても、立っている時間で同じだけかかります。点けっぱなしの電球と同じです。

![EC2 のお金を電球で表した図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/10_2026-12-22_aws-first-steps-part2_fig-cost-bulb.png)

- 停止: 本体の料金は止まり、ディスクの料金は続く。次に動かすと、公開 IP アドレスが変わる
- 終了: 削除のこと。元には戻せない。ルートのディスクも既定で一緒に消える

https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-lifecycle.html

https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/terminating-instances.html

## メーターは 1 つじゃなかった

![AWS の料金を数える 4 つのメーター](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/11_2026-12-22_aws-first-steps-part2_fig-four-meters.png)

数え方は「時間」「置いた量」「流れた量」「回数」の 4 つで見ると整理できます（公式の分類ではなく、覚えやすくするためのまとめ方です）。東京の t3.micro 1 台、ディスク 8 GB で、使い方を変えて計算しました。1 か月 730 時間、1 USD＝150 円と仮定しています。

| 使い方 | 月の額 |
|---|---|
| ふつうに 1 か月 | 約 2,150 円 |
| 外へ 1,000 GB 配った | 約 17,540 円 |
| CPU を使い切った（Unlimited のまま） | 約 12,010 円 |
| 停止して放置 | 約 120 円 |
| 消したつもりで、固定 IP と控えが残った | 約 610 円 |

使った単価は次のとおりです（2026-12-22 時点、東京）。

- 本体 t3.micro: 0.0136 USD／時
- 公開 IPv4: 0.005 USD／時。使っていない Elastic IP も同じ額
- ディスク gp3: 0.096 USD／GB・月
- 控え（スナップショット）: 0.05 USD／GB・月。元のディスクを消しても残る
- 外へ出る通信: 月 100 GB まで無料。超えたら 0.114 USD／GB
- CPU の追加分: T3 の既定は Unlimited。24 時間の平均が基準（t3.micro は 10%）を超えた分が 0.05 USD／vCPU・時。Standard なら、遅くなるだけで追加料金は出ない

https://aws.amazon.com/ec2/pricing/on-demand/

https://aws.amazon.com/vpc/pricing/

https://aws.amazon.com/ebs/pricing/

https://docs.aws.amazon.com/ebs/latest/userguide/ebs-deleting-snapshot.html

https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode-concepts.html

本体は 1 か月の時間で頭打ちになりますが、通信には頭打ちがありません。青天井になるのは、台数や通信の量のように、数が増えるときです。

## おわりに

「高そうで怖い」から、「ただの電気代やん。でも、そんなに簡単じゃないだろう」まで来ました。合っているかどうかは、実際に立てて、請求の画面を見れば分かります。

この回で使ったクレジットは 0 USD、残りは 120.00 USD です（2026-12-22 の 15 時台にコンソールで見た値。推定額の更新は約 24 時間ごと）。予算の通知先メールの確認は、まだ済んでいません。

第3部では、東京に EC2 を 1 台立てて、SSH で入ります。ここに書いた理解のどこが違っていたかを、答え合わせするつもりです。

分からない所から、どう置き換えていったかの経緯は、個人サイトの記事に書きました。

[詳細を読む（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-22_aws-first-steps-part2/#detail)

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
