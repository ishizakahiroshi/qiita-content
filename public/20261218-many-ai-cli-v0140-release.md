---
title: >-
  many-ai-cli v0.14.0：自分で足した AI CLI に契約とモデルを渡す、Tailscale 経由の token
  なしサインイン、OpenCode 2 対応
tags:
  - 個人開発
  - AIエージェント
  - opencode
  - Antigravity
  - tailscale
private: false
updated_at: '2026-12-18T15:10:40+09:00'
id: d42057bc846242ca7b65
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---
![ヒーロー：自分で足したAI CLIも、別の端末からも、同じ1画面で many-ai-cli v0.14.0](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-18_many-ai-cli-v0140_hero.png)

先に、結論を3行で書きます。

- many-ai-cli v0.14.0 を出しました。自分で足した AI CLI に契約（サブスクリプション）を複数持たせられ、選んだモデルと考える量がそのまま渡るようになりました。
- Linux の Hub なら、Tailscale の網の中にある自分の別の端末から、住所を開くだけで入れます。OpenCode 2 にも対応しました。
- Antigravity の agy のように、規約の読み方が分かれる AI は、人がダッシュボードから動かすときだけ起動し、AI どうしの自動の経路には出ないようにしました。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-18_many-ai-cli-v0140_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-18_many-ai-cli-v0140/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

前回の v0.13.0 から 11 日。CHANGELOG の数で言うと、足したものが 9、変えたものが 5、直したものが 17、安全まわりが 29 です。今回は安全まわりがいちばん多い版になりました。

数で見ると守りの版ですが、使う側から見える変化は「同梱の 7 本以外の AI と、手元の PC 以外の画面」の 2 つに寄っています。その 4 つを中心に書きます。

## many-ai-cli について

自作で [many-ai-cli](https://github.com/ishizakahiroshi/many-ai-cli) という AI ツール（Web ダッシュボード）を作っています。複数の AI コーディング CLI を並列で走らせ、承認をブラウザ 1 タブに集約。スマホからでも。

- 何ができるかの紹介ページ：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Star をいただけると励みになります）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)

初めての方向けに、ひとことで。Claude Code や Codex のような AI の CLI を何本も同時に動かすと、それぞれのターミナルで「このコマンドを実行していいか」の承認待ちが起きます。その承認と進み具合を、ブラウザの 1 画面にまとめて扱う道具です。手元の PC で小さなサーバー（Hub）が動き、画面はブラウザで開きます。

同じ悩みを持っている方は、下記で入ります（npm の場合。winget・Homebrew・deb・rpm の入れ方は最後の章に書きました）。

```
pnpm add -g many-ai-cli
many-ai-cli setup
```

入れたら 1 回だけ `many-ai-cli setup` を実行します。起動用のショートカットができます。

起動後の見え方は OS で違います。Windows はデスクトップの「MANY-AI-CLI」で Hub が立ち上がってブラウザが開き、タスクバーに小さい窓が出ます。macOS と Linux は「Many AI Hub Start」と「Many AI Hub Stop」の 2 つのショートカットで動かします。ターミナルからなら、どの OS でも `many-ai-cli serve --open` で起動、`many-ai-cli stop` で停止です。

ブラウザの画面が開いたら、左下の「＋ 新しいセッション」から、使う AI CLI を選んで起動します。

実機で動作を確かめているのは Windows です。Linux と macOS は、README にも書いているとおり、実機での十分な確認はまだできていません。

この話には前があります。前回の v0.13.0 は、タグの前に回したアプリ全体のセキュリティ監査で 9 件を直した版で、直したあとに崩す役の AI に 2 か所を崩された話を書きました。

- 前回の記事：[公開前のセキュリティ監査で9件直したら、反証役のAIに2か所崩された（many-ai-cli v0.13.0）](https://qiita.com/ishizakahiroshi/items/c1b5691dac989657f2b4)

## 前の版から、どこが変わったのか

先に、v0.13.0 と並べておきます。

![図：v0.13.0 と v0.14.0 の比べ（足した AI CLI・別の端末・OpenCode 2・人が動かす AI）](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-18_many-ai-cli-v0140_fig1.png)

左が v0.13.0、右が v0.14.0 です。どれも「できなかった」か「できても危うかった」ところを、同梱の AI と同じ扱いにそろえた形です。

## 自分で足した AI CLI も、契約を分けて使える

many-ai-cli には、同梱の 7 本のほかに、自分で AI CLI を足す仕組みがあります。ただ、これまでの「1 つの CLI に契約を複数付けて、セッションごとに使い分ける」機能は、同梱の Claude Code・Codex・Grok・opencode の 4 本だけのものでした。

v0.14.0 では、自分で足した CLI にも付けられます。

設定 → AI CLI 連携で、その CLI の設定フォルダを切り替える環境変数を「設定フォルダの環境変数」に入れます。すると、設定 → サブスクリプションにその CLI が並びます。

仕組みは同梱の CLI と同じで、セッションごとに設定フォルダを切り替えるだけです。ログインの情報は読みませんし、写しもしません。違いは 3 つあります。

- 新しい契約には、自分の設定を写さない
- 「ログイン」は CLI をそのまま起動するので、その中で自分でログインする
- ログインできたかを調べる「確認」は無い（その CLI の調べ方を many-ai-cli が知らないため）

ひとつ注意があります。アカウントが分かれるのは、ログインをそのフォルダに保存する CLI だけです。ログインを OS の資格情報の置き場に持つ CLI は、どの変数を入れても 1 つのアカウントのままです。それと、複数のアカウントを使ってよいかは会社や契約ごとに違うので、画面にも「自分の責任で」と出るようにしました。

もう 1 つ、地味に効く直しがあります。足した CLI の新しいセッションで、選んだモデルと考える量がちゃんと渡るようになりました。前は、考える量の欄は出ているのに、モデルの欄は隠れていて、どちらも送っていませんでした。

## 別の端末から、住所を開くだけで入れる（Linux の Hub）

many-ai-cli の画面を開くには、Hub が起動のたびに作る鍵（token）を住所に付けて開くのが基本です。別の端末から開くときも同じで、その鍵の付いた住所を運ぶ必要がありました。

v0.14.0 では、Linux の Hub を Tailscale の `tailscale serve` で、自分の網の中だけの HTTPS に出しているときに限って、鍵なしで入れます。設定に自分の Tailscale のログイン名を書いておくと、そのアカウントの端末のブラウザは、住所を開くだけでサインインできます。

```
hub:
  tailscale_logins: ["you@example.com"]
```

鍵を住所に付けないので、ブラウザの履歴にも残りません。

![挿絵：夜のソファでタブレットを開くと、離れた机の PC と同じ画面が映っている](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-18_many-ai-cli-v0140_illustration-remote.png)

机を離れても、同じダッシュボードの続きをそのまま開けます。

ただ、鍵を省くということは、それだけ「本当に自分の端末か」を厳しく見る必要があります。通すのは、決まった条件が全部そろったときだけにしました。

![図：鍵なしで入れるときと、鍵を求めたままのとき](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-18_many-ai-cli-v0140_fig2.png)

左の条件が 1 つでも欠けると、今までどおり鍵を求めます。同じ PC の別の OS ユーザー、タグの付いた端末、Funnel で外に出したもの、一覧に無いログインは、鍵が要ります。使えるのは、Linux で `tailscaled` を root で動かしているときだけです。

あわせて、別の端末から開いた画面では、Hub の机の上でしかできない操作（フォルダを開く、ターミナルを開く など）を隠すようにしました。押しても手元では何も起きないボタンが並んでいたのを、片付けた形です。

## OpenCode 2 で、選んだモデルのまま始まる

opencode は 2 で、モデルの渡し方も、会話の置き場所も変わりました。v0.14.0 は、入っている OpenCode の版を読んで、2 なら 2 のやり方で動かします。

- 選んだモデルと考える量で起動する（サインインは `opencode auth login`、モデルの一覧は全部のプロバイダーの分）
- セッションの会話の画面に、OpenCode の会話が出る（前は空のままでした）
- OpenCode 2 の契約ごとに、設定と状態のフォルダと、裏で動くサーバーのポートを分ける

3 つ目は、前はどの契約も自分の全体の設定と、ほかの OpenCode と同じポートを使っていて、別のフォルダで起動した OpenCode が「Starting background server...」で止まることがありました。

もう 1 つ、OpenCode の契約ごとに「自分のスキルとグローバルの指示を渡さない」スイッチを足しました。新しく作る契約では最初からオンです。作業フォルダの `AGENTS.md` と `CLAUDE.md` は、今までどおり読みます。

OpenCode 1 や、版を読めない OpenCode は、今までどおりに起動します。

## 人が動かす決まりの AI は、人が動かすときだけ

Antigravity の公式の CLI `agy` を、Claude Code や Codex と同じ端末のセッションでも使えるようにしました。同梱の 7 本には入れず、定義のサンプルを置いてあるので、使う人が自分で足す形です。

```
many-ai-cli provider add --definition docs/samples/antigravity-terminal-sample.json
```

ここで一番気を使ったのは、規約です。Antigravity の規約は、手を加えていない本体を、対応した形で動かすことを認めています。ただ、端末で包む形がどこまで認められるかは、読み方が分かれるところがあります。だから、人が自分で動かすときに絞りました。

![図：人が動かす決まりの AI（human_only）が受けるものと断るもの](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/06_2026-12-18_many-ai-cli-v0140_fig3.png)

定義に `"human_only": true` と書いた AI は、図の右側を全部断ります。起動できるのは、ログインしたダッシュボードからだけです。Hub の鍵だけを持つ要求や、端末から直接の起動は断ります。指揮役の AI の子・リレー・定期実行・看板・引き継ぎの相手にもならず、Hub が自分で書く入力も受けません。

Hub は `agy` を自分では動かしません。版の確認では「未確認」と出し、CLI の更新でも対象から外し、`many-ai-cli doctor` も PATH にあるかを見るだけにしています。

正直に書くと、本物の `agy` でのセッションは、まだ確かめていません。README にも「未検証」と書いてあります。規約も、使う前に自分で最新のものを確かめてください。many-ai-cli が「これなら大丈夫」と保証するものではありません。

## 守りも、だいぶ増えました

安全まわりの 29 個は、全部は並べません。大きいものだけ書くと、いちばん危ない操作（全部を許す設定での起動、AI CLI の入れ替え、全部承認、危ない承認への返事）は、Hub の鍵を持っているだけでは通らず、ダッシュボードそのものからの操作でないと通らなくなりました。指揮役の AI が自分の外のフォルダで子を起こすときは確認が出て、`.ssh` のような資格情報のフォルダやホームのフォルダそのものは、確認しても断ります。Hub が外へ送るもの（看板の更新や通知）からは、秘密に見える値を隠す範囲を広げました。残りは [CHANGELOG（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli/blob/v0.14.0/CHANGELOG.md) にあります。

## ほかに直したもの

- Claude Code の契約を足したあと、返事が英語に戻ってしまうのを直した（いつもの設定の返事の言語を、契約にも持っていく）
- Linux の Hub で、行ごとに描く画面が真っ白になることがあったのを直した
- Antigravity の ACP のセッションで、AI の返事が画面に出なかったのを直した
- 画面を切り替えたとき、承認のポップアップが古い確認の間をちらつくのを直した

## リリースの日のこと

今日のリリースは、タグを打つ前で一度止まりました。手元の PC では通っていた試験が、GitHub の自動の検査で、Windows・macOS・Linux を合わせて 8 件落ちたからです。その中に、本当の守りの抜けが 1 つ混ざっていました。その話は長くなるので、別の記事「[手元では全部通るのに、CIでだけ8件落ちた。ホームの守りがリンク越しに効いていなかった](https://qiita.com/ishizakahiroshi/items/5c932a758e714c9746fb)」（Qiita）に書きました。

npm への公開は、npmjs.com の画面で自分が承認しないと出ない作りにしています。今回は承認をコマンドでやろうとして、認証アプリのコードを 3 回渡して 3 回断られ、結局いつもどおり画面でパスキーで押しました。

## まだ確かめていないこと

- 本物の `agy` での端末のセッション（README にも未検証と書いています）
- `agy` を端末で使う形、承認のポップアップの直し、アプリの終わり方まわりは、自分のふだん使いでの確認をリリースのあとに回しています
- Linux と macOS は、実機での十分な確認がまだです

## 入れ方と、上げ方

どれで入れても、入れたあとに `many-ai-cli setup` を 1 回実行するところは同じです。

npm（Node.js 22 以降が必要です。pnpm の代わりに npm や bun でも入ります）：

```
pnpm add -g many-ai-cli
many-ai-cli setup
```

Windows の winget（1 行で貼り付けます。入れた直後のウィンドウではまだ PATH が通っていないので、setup はフルパスで呼びます）：

```
winget install ishizakahiroshi.many-ai-cli; & "$env:LOCALAPPDATA\Microsoft\WinGet\Links\many-ai-cli.exe" setup
```

macOS の Homebrew：

```
brew install --cask ishizakahiroshi/tap/many-ai-cli && many-ai-cli setup
```

Linux は、[GitHub のリリースページ](https://github.com/ishizakahiroshi/many-ai-cli/releases) から deb か rpm を落として入れます。パッケージは root で入るので、README の手順で署名とチェックサムを先に確かめてから入れてください。

```
sudo dpkg -i many-ai-cli-<版>-linux-x64.deb && many-ai-cli setup
sudo rpm -i many-ai-cli-<版>-1.x86_64.rpm && many-ai-cli setup
```

前の版から上げる人は、新しい版を入れたあと、`many-ai-cli setup` をもう一度実行してショートカットを作り直し、動いたままの Hub を一度止めてから起動し直してください。動いたままの Hub は、入れ替えても古い版のまま動き続けます。

ソースから作る人へ。v0.14.0 から、Rust は 1.100.1 が要ります（前は 1.90.0）。画面の部分を作る Bun も 1.4.5 にそろえました。配られたパッケージを使うだけなら、どちらも要りません。

## many-ai-cli はこんなときに刺さります

- Claude Code・Codex・Copilot・Cursor・Grok を同時に走らせて、状態を 1 画面で見たい人
- 各 CLI の承認待ちを、ターミナルを行き来せずにまとめて捌きたい人
- 同梱されていない AI CLI も、契約を分けて同じ画面で使いたい人
- 席を外しているあいだも、別の端末から承認したい人

いずれかに心当たりがあれば、`pnpm add -g many-ai-cli` と `many-ai-cli setup` の 2 つで試せます。設定ファイルを書く必要はありません。

- 紹介ページ（スクショと機能一覧）：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Issue / PR 歓迎）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)
- npm：[many-ai-cli（npm）](https://www.npmjs.com/package/many-ai-cli)

Star をいただけると開発の励みになります。使ってみて「ここが不便」があれば、Issue でも X の DM でも大歓迎です。

## あわせて読みたい

- [席にいる間は、承認を全部まかせる。many-ai-cli v0.12.1 と、また出なかった v0.12.0](https://qiita.com/ishizakahiroshi/items/9b00ed843f39670d57dc)（今回、ダッシュボードそのものからの操作が必要になった「全部承認」を入れたときの記事です）
- [Google AI Ultraを月額1万4,500円で契約した。まずは1か月、使い倒してみる](https://ishizakahiroshi.com/articles/2026/2026-12-10_google-ai-ultra-first-month/)（今回の agy を使う契約を決めたときの記事です）
- [積み上がった開発計画をAIにまとめて任せて寝てみた。4つの実行セッションと1つの指揮者](https://ishizakahiroshi.com/articles/2026/2026-12-09_ai-conductor-overnight/)（今回の版で確認が増えた、指揮役の AI に子を任せる使い方を書いた記事です）

## おわりに

自分で足した AI も、机を離れた端末も、同梱の AI と手元の PC と同じ扱いにする。今回の版は、だいたいその一言に収まります。

次は、本物の `agy` で端末のセッションを 1 回通すところからです。

---

※ ヘッダー画像とインフォグラフィックの絵は AI（画像生成）で作成しています。

※ 本文の挿絵も AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。

