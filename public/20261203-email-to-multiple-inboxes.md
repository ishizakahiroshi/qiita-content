---
title: Cloudflare Email Routing と Worker で、独自ドメイン宛てのメールを複数の受信箱へ同時に転送する
tags:
  - cloudflare
  - CloudflareWorkers
  - 独自ドメイン
  - メール転送
  - Security
private: false
updated_at: '2026-12-04T10:48:19+09:00'
id: ad6fa21a6f8c4c208820
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![1通のメールが複数の受信箱へ分かれていく表紙](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-03_email-fanout_hero.png)

先に、結論を3行で書きます。

- Cloudflare Email Routing の catch-all を Worker に向け、`message.forward()` を受信箱の数だけ呼ぶと、1通のメールを複数の受信箱へ同時に渡せます。
- 通常の転送ルールは、1つの宛先につき届け先が1つだけです。複数に渡すには Worker が要ります。
- 全部の転送に失敗したときは `setReject()` ではなく例外を投げます。`setReject()` は恒久エラーで返るので、送り主が再送してくれません。

![確認コードが届く3つの道](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-03_email-fanout_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-03_email-to-multiple-inboxes/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

銀行やサービスの確認コードが1つの受信箱にしか届かないと、その受信箱に入れなくなった日に手続きが止まります。登録するのは自分のドメインの住所にして、届いたメールを会社の違う複数の受信箱へ渡すようにしました。

考えた経緯は前の記事に書いています。[Googleは使い続けたい。でも、生活の単一障害点にはしたくない](https://ishizakahiroshi.com/articles/2026/2026-11-30_google-single-point-of-failure/)

## 全体の流れ

```text
送り主 → 自分のドメイン（Cloudflare Email Routing）
           └ catch-all → Worker
                           ├ forward → 受信箱A
                           └ forward → 受信箱B（別の会社）
```

ファイルは2つです。

```text
mail-fanout/
├─ wrangler.toml
└─ src/
   └─ index.js
```

## Worker のコード

```js:src/index.js
export default {
  async email(message, env) {
    const inboxes = (env.INBOXES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const results = await Promise.allSettled(inboxes.map((to) => message.forward(to)));
    const failed = results.filter((r) => r.status === 'rejected').length;

    // 宛先と本文はログに残さない
    if (failed > 0) console.error(`forward failed: ${failed}/${results.length}`);

    // 1か所でも届いていれば受け取り完了。全滅なら例外にして、送り主に再送してもらう
    if (failed === results.length) throw new Error('all forwards failed');
  },
};
```

```toml:wrangler.toml
name = "mail-fanout"
main = "src/index.js"
compatibility_date = "2026-12-03"
workers_dev = false
```

自分の環境で動かしているものは、これに宛先ごとの振り分けを足した形です。上のコードはその部分を外したもので、「全部へ渡す」「片方が失敗しても、もう片方には届く」「全滅なら例外」「設定が空なら例外」の4つを手元のテストで確かめました。この短い版そのものは、Cloudflare に置いていません。

## 設定の手順

1. Cloudflare の管理画面で、ドメインの Email Routing を有効にします。必要な MX と TXT は Cloudflare が足します。
2. 受信箱のアドレスを Destination addresses に登録し、届いた確認メールのリンクを押します。確認が済んでいないアドレスには転送できません。
3. Worker を置いて、届け先を秘密の設定に入れます。コードやリポジトリに受信箱のアドレスを書かないためです。

```bash
npx wrangler deploy
npx wrangler secret put INBOXES
# 入力を求められたら、受信箱のアドレスを「,」で区切って入れる
```

4. Email Routing の Routing Rules で Catch-all を有効にし、Action を「Send to a Worker」にして、置いた Worker を選びます。
5. 受信箱とは別のアドレスから送って、全部の受信箱に届くかを見ます。

受信箱Aから送って試すと、送信済みのメールとまとめられて、Aの受信トレイに出ない場合があります。試すときは、別のアドレスから送るほうが確実です。

公式の説明: [転送ルールと catch-all](https://developers.cloudflare.com/email-service/configuration/email-routing-addresses/) ／ [届け先の登録](https://developers.cloudflare.com/email-service/configuration/destination-addresses/)

## 全滅のときに setReject を使わない

最初は、全部の転送に失敗したら `message.setReject()` で送り主に返していました。「黙って消えるよりいい」と思ったからです。

この記事を書くときに公式の説明を読み直したら、`setReject()` は恒久的な 5xx エラーでした。一時的な失敗なら例外をそのまま外へ出す。すると送り主には一時エラーの 4xx が返り、再送してもらえます。[Email Workers の API](https://developers.cloudflare.com/email-routing/email-workers/runtime-api/)

受信箱が両方とも一時的に受け付けないだけなら、欲しいのは再送のほうです。それで上のコードは例外にしました。

1か所でも届いていれば例外にしません。例外にすると再送されて、届いているほうの受信箱に同じメールが2通入りかねないからです。

## 始める前に知っておくこと

| 気になること | どうなるか |
| --- | --- |
| 同じドメインで別のメールサービスも使う | 併用できない。ほかの MX があると有効にできない |
| サブドメインで catch-all | 使えない。catch-all は元のドメインだけ |
| 1通の大きさ | 25 MiB まで |
| このドメインからの送信 | この構成は受け取り専用 |
| 過去のメール | Cloudflare には残らない。残るのは渡した先の受信箱 |

出典: [ドメインの設定](https://developers.cloudflare.com/email-service/configuration/domains/) ／ [サブドメイン](https://developers.cloudflare.com/email-service/configuration/subdomains/) ／ [上限](https://developers.cloudflare.com/email-routing/limits/)

## Cloudflare を通らない道も残す

全部が Cloudflare を通ると、今度はそこが弱点になります。連絡先を2つ登録できるサービスでは、2つ目にふだんのメールアドレスを直接入れました。電話番号も登録して、SMS でも受け取れるようにしています。

![どれかが止まったときに残る道](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-03_email-fanout_fig-remaining.png)

Cloudflare を使えなくなったときは、2つ目のメールか SMS でサービスに入り、登録メールを替えます。

管理画面の入口も2つにしました。ふだんのアカウントに入れなくなると届け先も替えられないので、別のメールアドレスで入れる管理者を1人足しています。

## 登録メールを替えて分かったこと

受信の仕組みができても、登録を受け付けるかは相手しだいです。実際に当たったものを並べます。

- 登録できるドメインが決まっていて、独自ドメインを断られたアプリがあった
- 2つ目の連絡先に、携帯会社のメールしか受け付けない欄があった
- 一度消したメールは二度と登録できない銀行があった。古いメールは、新しいほうで受け取れてから消す
- 確認コード用メールの「再設定」を申し込んだら、手続きのキーが郵送だった
- 登録メールがそのままログインIDになる銀行があった。サービスごとの住所を決まった形で付けるなら、その形は公開しない

金融の口座は、この日に4つ替えました。証券会社では、変更の途中で届く認証キーを両方の受信箱へ渡し、手続きを最後まで終えています。

片方の受信箱に本当に入れない状態での練習と、メールそのものの控えは、まだこれからです。

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
