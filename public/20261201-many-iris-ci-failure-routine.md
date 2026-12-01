---
title: GitHub Actions が落ちたら、その回を AI に任せる。自作の作業看板 Many Iris の更新で入れた3つのこと
tags:
  - AIエージェント
  - GitHubActions
  - CloudflareWorkers
  - 個人開発
  - ManyIris
private: false
updated_at: '2026-12-01T09:51:25+09:00'
id: 8d5ff96b4b9a3d811aed
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![GitHub Actions が落ちたら、その回を AI に任せる。作業看板 Many Iris の更新](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-01_many-iris-ci-failure-routine_hero.png)

先に、結論を3行で書きます。

- 自作の作業看板 Many Iris に、GitHub Actions の実行が落ちたら、その回を AI に任せる「自動テストが落ちたら任せる」を入れました。
- 同じ更新で、曜日と時刻で仕事を積む「繰り返す」と、自分の返事を待っている仕事を一番上に集める「あなたの番」も入りました。
- 失敗を知らせてくる側には実行の番号とページしか渡させず、AI への依頼の文は、自分が予約したときの題名だけから作ります。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-01_many-iris-ci-failure-routine_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-01_many-iris-ci-failure-routine/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

11月30日の夜から、日付が変わった12月1日にかけて、自作の作業看板 Many Iris に機能を 3 つ入れて、本番に出しました。Many Iris には版の番号を付けていないので、「v いくつが出ました」とは言えません。今回の更新、と呼びます。

きっかけは 11 月 21 日です。AI と一緒に開発する道具の Orca（https://orca.dev/docs/bots）と T3 Code（https://github.com/pingdotgg/t3code）を見比べて、Many Iris に足すものを選びました。欲しくなったのは機能の名前ではなく、流れのほうでした。予定や出来事で仕事が始まって、人の返事が要るところだけ人に返ってくる。その流れに要る 3 つを残して、今回それが全部入りました。

## Many Iris は、自分の仕事と AI の仕事を 1 枚に並べる看板です

自作で [many-iris](https://github.com/ishizakahiroshi/many-iris) という進捗管理の看板を作っています。合言葉は「自分の開発とAIの作業を一つの看板で」です。

- 何ができるかの紹介ページ: https://ishizakahiroshi.com/work.html?id=many-iris
- リポジトリ（Star をいただけると励みになります）: https://github.com/ishizakahiroshi/many-iris

パッケージとしては配っていないので、自分の Cloudflare に置いて使います。Cloudflare のアカウントと、Cloudflare で管理しているドメインが要ります。README の「自分の Cloudflare に置く」の手順を縮めると、こうなります。

```sh
cd board-worker
pnpm install
# wrangler.toml の routes・BOARD_PUBLIC_ORIGIN・KV の id を自分の環境に書き換え、
# Cloudflare Zero Trust で Access のアプリを 2 つ作る
node scripts/new-key.mjs --list <keys.json> --actor <書く人の名前> --key-out <鍵のファイル>
wrangler secret put BOARD_WRITERS   # ほかに ACCESS_TEAM_DOMAIN・ACCESS_AUD・BOARD_OWNERS
wrangler deploy --message "Initial deployment (<GitコミットSHA>)"
```

置いたあとは、ブラウザで自分のドメインの `/board`（例: `https://board.example.com/board`）を開きます。入口は Cloudflare Access で、許可したメールアドレスの人だけが入れます。

OS ごとの違いは、README には書かれていません。看板は Cloudflare の上で動くので、置く作業は wrangler が動けば同じはずです。今回の更新は Windows から配備しました。macOS と Linux からの配備は、手元では試していません。

今回の「自動テストが落ちたら任せる」を使うには、もう 1 つ、GitHub を見に行く見回り（リポジトリの `picker/nightly`）が要ります。Python 3・flock・cron で動くもので、自分は VPS の Linux で、専用のアカウントの crontab から毎分動かしています。

README にあるとおり、作者が自分で使う範囲で作っているものです。設定なしで誰でも使えるサービスではありません。

この話には前があります。前回は、本番の Many Iris で外の AI（dots）に足し算を頼み、答えを同じカードで受け取るところまで確かめました。

前回の記事: [AIの返事は、どこで待つ？ dotsに足し算を頼んで分かった、Many Irisの現在地](https://ishizakahiroshi.com/articles/2026/2026-11-25_iris-roundtrips/)

## 仕事を始めるのが、いつも自分だった

今回の 3 つは、こうです。

- **自動テストが落ちたら任せる**: 案件と同じ名前の公開リポジトリで GitHub Actions の実行が落ちたら、看板がその回を作って AI に任せます
- **繰り返す**: 曜日と時刻を選んで仕事を積むと、その時刻ごとに回ができて AI に渡ります
- **あなたの番**: 自分の返事を待っている仕事が、案件をまたいで看板の一番上に、古い順で並びます

これまでの Many Iris は、仕事を始めるのがいつも自分でした。看板を開いて、仕事を積んで、「任せる」を押す。押さなければ何も始まりません。

戻ってくるほうも同じです。AI が途中で自分の返事を待っていても、通知が来る種類を除けば、その案件の会話かカードを開くまで気づきにくい。待ちの印が、会話を開いたときだけ見える所、カードの小さな行、カードの印と、ばらばらの場所に出ていたからです。

![これまでと今回の更新で、仕事の始まり方と戻り方がどう変わったかを並べた図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-01_many-iris-ci-failure-routine_fig1.png)

並べてみると、変わったのは「始まり方」と「戻り方」です。これまでは、始まるのも戻るのも自分が看板を開いたときだけでした。今回から、時刻とテストの失敗でも仕事が始まり、自分の番は一番上に集まります。

## GitHub Actions が落ちたら、看板が回を作って AI に任せる

今回の本題です。使い方は、ふだんの「仕事を積む」とほとんど同じです。

1. 案件の「仕事を積む」で、題名（例: 「落ちた自動テストの原因を調べて直す」）・入れる先・行き先を書きます
2. その中の「自動テストが落ちたら任せる」を開き、「落ちたら任せるで積む」を押します
3. カードが予約になり、「落ちたら任せる」の印が付きます。あとは待つだけです

見張るのは、案件と同じ名前の GitHub の公開リポジトリです。持ち主は Worker の設定 `BOARD_CI_OWNER` で決めます。案件が `many-iris` なら、`<BOARD_CI_OWNER>/many-iris` を見ます。

![GitHub Actions の失敗から、VPS の見回りと看板を通って担当の AI に渡るまでの流れの図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-01_many-iris-ci-failure-routine_fig2.png)

図にすると、登場するのは GitHub・VPS の見回り・看板・担当の AI の 4 つです。見回りが 15 分ごとに看板へ「見張るリポジトリ」を聞き（最大 20）、GitHub から既定のブランチの最新の実行を読みます。ワークフローごとに一番新しい実行が失敗で終わっていたら、その実行の番号とページだけを看板へ知らせます。看板は予約の題名から「〈題名〉（自動テスト 〈番号〉 の失敗）」という回をカードの下に作り、落ちた実行のページを付けて、自分（持ち主）の依頼として選んだ行き先へ任せます。

見回りの側で数える実行の絞り込みは、これだけです。

```python:picker/nightly/review.py
CI_FAILED = ("failure", "timed_out")
CI_EVENTS = ("push", "schedule", "workflow_dispatch")

for run in runs:
    own = str((run.get("head_repository") or {}).get("full_name","")).lower()==repo.lower()
    if run.get("head_branch")==branch and own and run.get("event") in CI_EVENTS:
        newest.setdefault(run.get("workflow_id"),run)
```

まだ動いている実行は、終わるのを待ちます。同じ実行の同じ試行は、1 回だけ知らせます。

## 知らせてくる側に、言葉を足させない

受け口は 2 つ考えられました。GitHub の webhook を新しく受けるか、VPS で既に回っている見回りに足すか。見回りに足しました。

webhook にすると、リポジトリごとの設定と、Worker の新しい秘密が要ります。見回りはもともと 15 分ごとに Many Iris 自身の公開 Issue と PR を読んでいて、看板に話しかける鍵も持っています。足したのは、コードと、Worker の設定 1 つ（`BOARD_CI_OWNER`）だけです。そのかわり、落ちてから回ができるまで、最大で 15 分ほど待ちます。急ぐ仕事ではないので、待つ側に倒しました。

もう 1 つ決めたのが、知らせてくる側が渡せるものを絞ることです。看板が受け取るのは、リポジトリ・実行の番号・試行・ページ・終わった時刻の 5 つだけ。ページは、番号から組み立てた URL と一字一句同じときだけ受けます。

```ts:board-worker/src/store.ts
onlyKeys(obj, ["op", "repo", "run_id", "attempt", "url", "at"]);
// ...
if (url !== `https://github.com/${repo}/actions/runs/${runId}`) throw invalid("url must be the run's page on GitHub");
```

依頼の題名も、知らせからは作りません。予約したときに控えた題名に、番号を足すだけです。

```ts:board-worker/src/store.ts
// The owner's reservation, never the card's current words (see ROUTINE_SCHEMA).
const r = this.sql.exec("SELECT project,title,target,last_run,active_since FROM routines WHERE item_id=?", itemId).one() as Row;
// ...
const suffix = `（自動テスト ${failure.runId} の失敗）`;
```

ここまで固くするのは、AI が依頼の文を読んで動くからです。知らせる側が文を足せたら、自分の名前で、自分が書いていない依頼が AI に渡ってしまう。

実はこれ、ひとつ前に入れた「繰り返す」で一度踏んでいます。最初の版は、各回をカードの今の題名から作っていました。ところが書き手の鍵はどのカードの題名も書き換えられるので、題名を変えるだけで「持ち主の依頼」にすり替えられる。commit のあとの自動のセキュリティ確認がそれを指摘して、試験で再現してから、予約したときの題名と案件を控える形に直しました。今回の「落ちたら任せる」は、最初から同じ守りで作っています。

数える実行を push・定時・手動起動に絞ったのも、同じ理由です。Issue やコメント、PR から動いた実行のログには、他人の書いた文が混ざりえます。担当の AI は、そのログを読みに行きます。

ほかに、回を作らないときも決めてあります。

- 前の回の依頼がまだ開いている間は作らない（カードに 1 回だけ書き残す）
- 予約より前と、止めていた間に落ちた分は作らない
- 看板の「全部止める」の間は何も記録しない。再開したあと、見回りが知らせ直す
- 30 日より前に終わった実行は受けない

## 出す前に、AI が自分で 2 か所直していた

今回の 3 つは、手元の AI に作らせています。作り終えたあと、AI が自分で読み返して 2 か所直しました。

1 つ目は、前の回が開いている間の書き残しを「1 回だけ」にする判定です。最初は記録の時刻で比べていて、同じミリ秒に 2 件入ると揺れる書き方でした。記録した順番（SQLite の rowid）で比べる形に変えています。

```ts:board-worker/src/store.ts
// Rows are compared in the order they were written (rowid), not by
// time, so two answers in the same millisecond still count in order.
const made = this.sql.exec("SELECT MAX(rowid) AS n FROM routine_events WHERE item_id=? AND outcome='made'", itemId).one() as Row;
```

2 つ目は、上に書いた実行の絞り込みです。最初の版は、どの出来事から動いた実行かを見ていませんでした。既定のブランチでも、Issue やコメントから動く実行はありえます。

それから、作っている間に、別の AI のセッションが許可画面の直しを先に main へ入れました。こちらはその上へ積み直しています。ぶつかったのは `package.json` の試験の並びの 1 行だけで、両方の試験を残しました。

main へ入れる前には、AI が「何を入れて、何を確かめて、何をまだ確かめていないか」を記録に書いてから、自分に「1」で承認を求める、という順番にしています。今回もその順でした。

ただ、AI が作業の開始を記録する道具を叩いたのは、実装を始めてからでした。記録の上の開始時刻が、実際より遅くなっています。ひとつ前の「繰り返す」でも同じ漏れをしていて、これで 2 回目です。

## 「繰り返す」は、曜日と時刻で回を作る

「仕事を積む」の中で、曜日（複数可）と時刻（日本時間）を選んで「繰り返しで積む」を押すと、そのカードが予約になります。10 分ごとの cron が、時刻を過ぎた回を「〈題名〉（12/7(月) 9:00 の回）」としてカードの下に作り、選んだ行き先へ任せます。

- 作るのは、時刻を過ぎた最新の回だけです。止まっていた間の回を、まとめて取り戻したりはしません
- 前の回が終わっていない日と、「全部止める」の間は作らず、理由をカードに残します
- カードの「止める」「再開する」で一時停止できます。やめるときはカードを畳みます。開き直しても再開しません

![繰り返すの予約で、回が作られる日と作られない日を並べた図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-01_many-iris-ci-failure-routine_fig3.png)

月・水・金の 9:00 で予約した例で並べると、こうなります。前の回が終わっていない水曜と、止めている間の月曜は作らず、再開したあとも、止めていた間の回をさかのぼって作ることはしません。

最初に積もうと思っているのは、「毎週月曜、Orca と T3 Code の更新を調べ、前回から増えた機能を報告する」です。今回の更新のきっかけになった見比べを、毎週 AI にやってもらう形です。

## 「あなたの番」は、返事待ちを一番上に集める

看板のいちばん上の欄が「あなたの番」になりました。自分の返事が要る仕事が、案件の選択に関係なく、待ち始めの古い順に並びます。

数えるのは 7 種類です。会話の返信待ち、判断待ち、本人確認待ち、担当が報告した回答待ち、状態不明、保留、受付条件による見送り。各行から会話かカードへ移れて、返事をして待ちが解けると、次の読み直しで行が消えます。既読の印は持たず、行は毎回記録から作ります。

その下に、前からある確認待ち（はい／いいえで許可するもの）が続きます。

## 同じ夜に入ったもの

別の AI のセッションの作業で、同じ夜に 2 つ入っています。

- 行き先に「Claude Duet」を選べるようになりました。Duet が MCP で看板を見に来て、任せた仕事を受け取る形です
- 許可画面が、役を 1 つ選んでから「許可する」「許可しない」のどちらかを押す形になりました。前はボタンが 4 つ並んでいて、分かりにくかったためです

## まだ確かめていないこと

本番で実際にテストが落ちて、回ができて、AI が受けるまでの一周は、まだ見ていません。予約をまだ 1 つも積んでいないからです。

確かめたのは、ここまでです。

- 看板側の試験（結合試験 683 件など）と、見回り側の Python の試験 11 件が通った
- 本番へ配備した直後の約 4 分間、看板への呼び出しはすべて正常に終わり、例外は 0 件だった
- VPS の見回りを新しい版に差し替えたあと、最初の見回りが誤りなしで終わった（予約が無いので、知らせた失敗は 0 件）
- 看板への送信を止めた状態で、本物の GitHub の応答を読ませた。many-iris と many-ai-cli の main の実行が絞り込みを通り、どれも成功だったので、知らせる失敗は 0 件だった

画面の見た目も、まだです。看板は Cloudflare Access の内側にあって、作業した AI からは開けません。次にふだん看板を開いたときに見ます。

それと、見えている穴が 1 つあります。見るのは既定のブランチだけです。many-ai-cli のように、ふだんの開発を develop で進めるリポジトリでは、develop で落ちても拾いません。main で落ちたときだけです。

## あわせて読みたい

- [ポーリングを残したまま秒速化。Cloudflare Workers + Durable Objects に、認証を壊さず WebSocket 通知を足した話](https://qiita.com/ishizakahiroshi/items/3c43f4319cbfd1fe2e0f)（落ちたテストから作った回も、この通知で拾う側をすぐ起こします）
- [AIは借りる。自分の道具は、肩肘張らずに作る](https://qiita.com/ishizakahiroshi/items/4df3cfda137e3a15b213)（Many Iris を自分で作って、自分で持っている理由を書きました）

## many-iris はこんなときに刺さります

- 案件、計画、Issue、PR を 1 枚に並べて、開始や完了、メモを各項目に書き足していきたい人
- 記録のある日を選んだり、実績ガントで作業が動いていた期間を見渡したりして、振り返りたい人
- 自分はブラウザで看板を見て、AI には MCP から同じ作業の状態を確かめさせたい人
- GitHub Actions が落ちたときの調べものを、決めた AI へ自動で回したい人

いずれかに心当たりがあれば、README の「自分の Cloudflare に置く」の手順で試せます。Cloudflare のアカウントとドメイン、Access のアプリ 2 つ、`wrangler.toml` の書き換え、秘密 4 つの登録が要ります。「落ちたら任せる」を使うなら、cron で動く見回りも置きます。

- 紹介ページ（スクショと機能一覧）: https://ishizakahiroshi.com/work.html?id=many-iris
- リポジトリ（Issue / PR 歓迎）: https://github.com/ishizakahiroshi/many-iris

Star をいただけると開発の励みになります。使ってみて「ここが不便」があれば、Issue でも X の DM でも大歓迎です。

## おわりに

これで Many Iris は、自分が看板を開かなくても仕事が始まる形になりました。…と書いたものの、予約はまだ 0 件です。

まずは月曜の見比べを 1 つ積んで、テストが落ちる日を待ちます。落ちてほしいわけではないので、気長に。

---

※ ヘッダー画像とインフォグラフィックの絵は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
