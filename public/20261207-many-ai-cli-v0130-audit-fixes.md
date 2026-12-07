---
title: 公開前のセキュリティ監査で9件直したら、反証役のAIに2か所崩された（many-ai-cli v0.13.0）
tags:
  - 個人開発
  - AIエージェント
  - Security
  - Git
  - ClaudeCode
private: false
updated_at: '2026-12-07T18:38:00+09:00'
id: c1b5691dac989657f2b4
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---
![ヒーロー：直したはずの穴を、反証役の AI がもう一度開けにくる many-ai-cli v0.13.0](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-07_many-ai-cli-v0130_hero.png)

先に、結論を3行で書きます。

- many-ai-cli v0.13.0 を出しました。新しい機能はほとんど無く、タグの前に回したアプリ全体のセキュリティ監査で確定した 9 件を直した版です。9 件とも v0.12.1 にもあったので、使っている方は上げてください。
- 直したあと、別の AI に「直しを崩す役」をやらせたら、2 か所が崩れました。空白を詰めてから判定する直しは bash と語の切れ目がずれ、Windows の Git は pathspec の `\` を `/` として読んでいました。
- ツールが裏で打つ Git は、足りない中身の取得・通信・submodule の設定まで動かします。止める環境変数を足したら、自分の試験も一緒に止まりました。

![インフォグラフィック：監査で 9 件 → 直す → 崩す役が 2 か所崩す → 直し直して v0.13.0](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-07_many-ai-cli-v0130_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-07_many-ai-cli-v0130-audit-fixes/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

12 月 7 日の朝 7 時の時点で、v0.13.0 のタグを打つ準備はできていました。CHANGELOG も確定して、検査も全部通っていた。

それでも打つ前に、アプリ全体のセキュリティ監査を 1 回回しました。前回、11 月 12 日の監査では確定が 31 件。今回は 9 件です。減ったのはうれしいのですが、中身を読むと、前回塞いだつもりの穴のすぐ横に開いている穴が 2 つありました。

この記事は、その 9 件を直した日の話です。直したあとに、直しを崩しにくる役の AI を置いたら、本当に崩された。そこがいちばん勉強になりました。

## many-ai-cli について

自作で [many-ai-cli](https://github.com/ishizakahiroshi/many-ai-cli) という AI ツール（Web ダッシュボード）を作っています。複数の AI コーディング CLI を並列で走らせ、承認をブラウザ 1 タブに集約。スマホからでも。

- 何ができるかの紹介ページ：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Star をいただけると励みになります）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)

初めての方向けに、ひとことで。Claude Code や Codex のような AI の CLI を何本も同時に動かすと、それぞれのターミナルで「このコマンドを実行していいか」の承認待ちが起きます。その承認と進み具合を、ブラウザの 1 画面にまとめて扱う道具です。手元の PC で小さなサーバー（Hub）が動き、画面はブラウザで開きます。

同じ悩みを持っている方は、下記で入ります（npm の場合。winget・Homebrew・deb・rpm の入れ方は後ろの章に書きました）。

```
pnpm add -g many-ai-cli
many-ai-cli setup
```

入れたら 1 回だけ `many-ai-cli setup` を実行します。起動用のショートカットができます。

起動後の見え方は OS で違います。Windows はデスクトップの「MANY-AI-CLI」で Hub が立ち上がってブラウザが開き、タスクバーに小さい窓が出ます。macOS と Linux は「Many AI Hub Start」と「Many AI Hub Stop」の 2 つのショートカットで動かします。ターミナルからなら、どの OS でも `many-ai-cli serve --open` で起動、`many-ai-cli stop` で停止です。

ブラウザの画面が開いたら、左下の「＋ 新しいセッション」から、使う AI CLI を選んで起動します。

実機で動作を確かめているのは Windows です。Linux と macOS は、README にも書いているとおり、実機での十分な確認はまだできていません。

この話には前があります。前回は、席にいる間だけ承認を自動で通す「全部承認」を足した v0.12.1 と、Linux と macOS のビルドで止まって出なかった v0.12.0 のことを書きました。

- 前回の記事：[席にいる間は、承認を全部まかせる。many-ai-cli v0.12.1 と、また出なかった v0.12.0](https://qiita.com/ishizakahiroshi/items/9b00ed843f39670d57dc)

## 探す役と、確かめる役を分けた

監査は Claude Code に任せました。使ったのは、自分で公開している監査用のプロンプト集の、アプリ向けの 1 本です。

- [ishizakahiroshi/ai-audit-prompts（GitHub）](https://github.com/ishizakahiroshi/ai-audit-prompts)

要は、役を分けることです。

- 探す役：Hub の認証の境目、ファイルと Git と起動、承認と指揮役の 3 つの領域は、互いの結果を見せない 2 本で探す。1 本は前回の指摘の確かめ直しから、もう 1 本は過去の報告を読まずに入口から
- 確かめる役：探す役の結論も重大度の見込みも渡さず、場所と仮説だけを渡して、別の文脈で読み直させる
- 崩す役：直したあとに、直しを回り込めないか探させる

探す役が出した候補は 25 件。確かめる役を通って、確定 9・判断待ち 9・却下 7 になりました。

意外だったのは、互いの結果を見せていない 2 本の探索が、同じ穴に 2 本とも気づいたのは 14 件のうち 3 件だけだったことです。思ったより重ならない。

## 9 件は、どれも v0.12.1 にもあった

監査役が付けた重大度では、いちばん上の段が 6 件ありました。ただ、どれも起きる条件が付いています。悪意のある人が用意したリポジトリを Hub で開いたとき。Windows でターミナルのアプリに PowerShell 5.1 を設定しているとき。同じ PC を、別の OS の利用者と使っているとき。そういう条件です。

9 件とも、v0.13.0 で入った後退ではなく、配っている v0.12.1 から同じ形で残っていたものでした。使っている方は上げてください。

使う側から見て変わるのは、このあたりです。

| どこが | v0.12.1 まで | v0.13.0 から |
|---|---|---|
| Hub が自分で打つ Git（変更の数・Git タブ・ターンの記録） | 足りない中身を取りに行くことがあった。submodule の中でも Git を起動していた | 取りに行かず、通信を始めず、submodule の中を見ない |
| 「ターミナルで開く」 | フォルダを引数で渡していた | フォルダを作業ディレクトリにして起動する |
| ダッシュボードのつなぎ直し | ポートの相手を確かめずに token を送っていた | 相手が同じ Hub の秘密を持っているかを確かめてから送る |
| launcher の「開く」 | リモートの Hub の token を一覧に持っていた | 押したときに、一度きりの起動の番号をもらう |
| 承認の危険度の判定 | 空白を整えた文で判定していた | 書かれたままの文で判定する。半角スペースと改行以外の空白があれば必ず聞く |
| 外部への通知（ntfy・webhook） | 伏せる秘密の形が少なかった | token の頭の形、JWT、`--password 値` のような組まで伏せる |
| チャットの表示 | 閉じない印が大量に並ぶ本文で固まることがあった | 長さの 2 乗で遅くならない |

このうち、直したあとで崩されたのが「承認の危険度の判定」と、Windows の「ターンの記録」の 2 つです。

## 直したら、崩す役に 2 か所開け直された

9 件の直しは、直す役の AI を 4 本に分けて、写しのフォルダで並べて進めました。どれも、直す前に落ちる試験を先に足して、直しを外すと落ち、戻すと通ることを確かめています。

そのあとで、崩す役を 1 本置きました。直した差分を渡して、回り込める道を探させる役です。

![挿絵：直したばかりの壁の継ぎ目を、もう 1 体のロボットが工具で探っている](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-07_many-ai-cli-v0130_illustration-refuter.png)

試験が全部通ったあとの話です。2 か所、崩れました。

### 空白を詰めたら、bash と語の切れ目がずれた

1 つ目は承認の判定です。

many-ai-cli は、AI が実行したいコマンドの危険度を判定し、その判定や利用者が決めた規則をもとに、承認を自動で通すことがあります。監査で見つかったのは、判定する側が `U+00A0`（改行しない空白）のような文字を半角スペースに直してから判定していたことでした。shell に渡るのは、元の文字のままです。判定する側と shell が、別の文を見ていた。

最初の直しは「空白の並びを 1 つに詰めてから判定する」でした。崩す役は、これを `\` で逃がした空白で崩しました。

```bash
$ printf '[%s]\n' x\  -y
[x ]
[-y]
$ printf '[%s]\n' x\ -y
[x -y]
```

上が書かれたまま、下が空白を 1 つに詰めたあとです。`\` は直後の空白 1 つだけを語の一部にします。空白が 2 つあれば、2 つ目は区切りとして残る。詰めると区切りが消えて、2 語が 1 語になります（崩す役が持ってきたのは、2 語目が `-*` の形でした）。

![図：書かれたままの文と、空白を詰めた文で、bash の語の切れ目が変わる](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-07_many-ai-cli-v0130_fig1.png)

詰めた文を見て「1 語だから大丈夫」と判定しても、bash は 2 語として動かします。判定しやすく整えたつもりが、判定する対象を本物からずらしていました。

直し直しは、整えるのをやめることでした。危険度の判定も規則の照合も、shell が受け取るのと同じ、書かれたままの文で行う。半角スペースと改行以外の空白（タブ、改行しない空白、復帰など）が 1 つでも入っていたら、低い危険度にも、規則による自動の承認にも当てず、必ず人に聞く。あわせて、`/dev/tcp` や `/dev/udp` に触れるコマンドも必ず聞くようにしました。

### Windows の Git は、pathspec の `\` を `/` と読む

2 つ目は、Windows でだけ崩れました。

Hub は、AI の 1 往復ごとに作業フォルダの記録（ターンの記録）を取ります。そのとき submodule は `git add` の対象から外します。外し方は `:(exclude,literal)<パス>` という pathspec でした。

崩す役は、名前に `\` を含む gitlink（submodule の入り口）を作りました。普通は作れませんが、そのリポジトリの設定で `core.protectNTFS` を切ると作れます。そして Git for Windows は、pathspec の `\` をパスの区切りの `/` として読みます。`a\b` という名前の gitlink を外すつもりの `:(exclude,literal)a\b` は、`a/b` を外そうとして、本物の `a\b` には当たりません。

![図：a\b を外すつもりの指定が、Windows では a/b を探して外れない。直し直しは、外す前に Git に選ばれるかを聞く](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-07_many-ai-cli-v0130_fig2.png)

直し直しでは、外す前に「その除外が、本当にその gitlink を選ぶか」を Git に聞くようにしました。

```bash
git ls-files -s -z -- ':(literal)a\b'
```

返ってきたものに、その名前の gitlink（モード `160000`）が含まれていれば、除外は効く。無ければ、ターンの記録そのものを止めます。綴りの読み方をこちらで推測せず、Git に確かめさせる形です。

## ツールが裏で打つ Git は、思ったより色々やる

崩されなかった直しにも、学びがありました。

Hub は、変更の数や Git タブの表示のために、人の操作なしに `git status` や `git diff` を打ちます。前回の監査で、Git の設定に書かれた hook や filter のコマンドが勝手に動かないようにしてありました。今回見つかったのは、その横の道です。

- 設定が partial clone を名乗っていると、Git は `status` や `diff` の途中で、足りない中身を自分で取りに行く。そのとき、設定が名指す通信用のコマンドを起動する
- `status` と `diff` 系は、submodule の中に変更があるかを見るために、submodule の中で Git を起動する。その Git は、submodule 自身の設定を読む

直しは、Hub が自分で打つ Git にだけ、呼び出す側が変えられない環境変数を付けることでした。

```rust
/// Git 2.45 and later: a missing object is an error, not a fetch.
pub const NO_LAZY_FETCH: &str = "GIT_NO_LAZY_FETCH";
/// Empty: no transport is allowed, over any `protocol.*` setting.
pub const ALLOW_PROTOCOL: &str = "GIT_ALLOW_PROTOCOL";

const FORCED_ENVIRONMENT: [(&str, &str); 2] = [(NO_LAZY_FETCH, "1"), (ALLOW_PROTOCOL, "")];
```

`GIT_NO_LAZY_FETCH` が効くのは Git 2.45 からです。それより古い Git はこれを無視して取りに行こうとするので、`GIT_ALLOW_PROTOCOL` を空にして、どの通信も始まらないようにしました。環境変数なので、Git がさらに起動する Git にも引き継がれます。submodule の方は `--ignore-submodules=dirty` を付けて、中で Git が起動しないようにしています。チェックアウトしているコミット自体が変わった submodule は、今までどおり数えます。

ここで、自分の試験が落ちました。

試験の準備で、合成の上流リポジトリへ `push` や `clone` をしている箇所が、Hub の無人の Git と同じ入口を通っていた。`GIT_ALLOW_PROTOCOL` を空にすると、手元のパスへの `file` の通信も止まります。止めたかったのは、知らない人が設定に書いた通信だけです。なのに、自分の試験の通信も同じ扉を通っていました。試験の準備は「人が自分で打つ Git」の側へ移しています。

## 送る前に、相手が本物の Hub かを聞く

もう 1 つ、使う側に見える変化です。

ダッシュボードのタブは、Hub が再起動するとつなぎ直します。そのとき、ポートで待っている相手が本当に Hub かを確かめずに、管理用の token を送っていました。Hub が止まっている隙に、同じ PC の別の利用者のプログラムがそのポートで待っていたら、token はそちらへ行きます。

v0.13.0 からは、token・PIN・チケットを送る前と、WebSocket を開く前に、相手に「同じ Hub の秘密を持っている証し」を求めます（`GET /api/hub-proof`）。合わなければ何も送らず、画面にそう出します。

そのかわり、v0.13.0 で開いたタブは、古い版の Hub にはつなぎ直せません。上げたら、many-ai-cli からダッシュボードを開き直してください。

## 手元で、2 回首をひねったこと

### 直しを外して戻したら、外したまま試験が走った

「直す前に落ちる」を確かめるために、直しを外して試験を回し、控えから PowerShell の `Copy-Item` で戻しました。ところが、戻したあとの試験が、外した形で落ちる。一見、直しが効いていないように見えました。

原因は更新時刻でした。`Copy-Item` で戻すと、ファイルの更新時刻も控えを取った時点のままです。cargo は更新時刻で変更を見るので「変わっていない」と判断し、外した版のコンパイル結果のまま clippy と全部の試験を回していました。戻したファイルの更新時刻を今にして、回し直しています。次からは `git stash` か逆向きのパッチで外します。

### 手元の方が、CI より混んでいた

この PC で `cargo test` を素で回すと、並列の数は CPU の数の 18 です。CI は 8。Git を実際に動かす試験が、手元の負荷で時間切れになって揺れました。直しで後退したのか、ただの揺れなのか。CI と同じ `--test-threads=8` にして、直す前の版とも比べてから判断しました。

## 出した日のこと

直しを入れたコミットに 12 時 36 分にタグを打ち、13 時 26 分に GitHub Release に 15 個のファイルが並びました。npm の 5 つのパッケージは、npmjs.com の画面で自分が 2 段階認証つきで承認して 0.13.0 に。Homebrew も更新され、winget は 16 時 32 分に Microsoft の取り込みが終わりました。CI の Windows の試験は、2441 件が通っています。

![図：12 月 7 日の流れ。7 時に準備完了、午前に監査、昼前に直しと崩し、12:36 にタグ、16:32 に winget まで](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/06_2026-12-07_many-ai-cli-v0130_fig3.png)

並べてみると、朝から昼までが監査と直し、昼から夕方までが配布でした。npm の承認だけは、自分の手で押しています。

前回と前々回は、タグを打った版が Linux と macOS のビルドで止まり、版を 1 つ上げて出し直していました。今回は止まらずに、タグの版がそのまま出ています。

ただ、前回の記事の最後に書いた「次のリリースの前に Linux の clippy を 1 回。」は、今回のリリースの記録には残っていません。通ったのは、Windows でしか通らない書き方を今回たまたましなかったからだと思っています。

## まだ残っているもの

- 判断待ちの 9 件のうち 6 件は、実際の AI CLI と Hub を動かして確かめる必要があり、まだです。2 件は GitHub の設定を読んで、前提が成り立たないと分かったので見送りました。残る 1 件は、依存している Bun の版を上げるかどうかで、まだ決めていません
- 崩す役が「まだ回り込めそうな所」として挙げたものが 2 つあります。どちらも、今回の版で前より広く塞いだ所の続きです。次の版で扱うかを決めているところです
- 手元では、Git を動かす試験が 1 つ、並列で回すとときどき落ちます。CI と単独では通ります
- 直しが普段の使い方でどう見えるかは、自分の Hub を v0.13.0 に替えて、これから見ます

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

Linux は、[GitHub のリリースページ](https://github.com/ishizakahiroshi/many-ai-cli/releases) から deb か rpm を落として入れます。

```
sudo dpkg -i many-ai-cli-<版>-linux-x64.deb && many-ai-cli setup
sudo rpm -i many-ai-cli-<版>-1.x86_64.rpm && many-ai-cli setup
```

v0.12.1 から上げる人は、新しい版を入れたあと `many-ai-cli setup` をもう一度実行してショートカットを作り直してください。入れただけでは、動いている Hub は古い版のままです。進めている AI の作業の区切りで Hub を止めて起動し直し、ダッシュボードも many-ai-cli から開き直します。

## many-ai-cli はこんなときに刺さります

- Claude Code・Codex・Copilot・Cursor・Grok を同時に走らせて、状態を 1 画面で見たい人
- 各 CLI の承認待ちを、ターミナルを行き来せずにまとめて捌きたい人
- 席を外しているあいだも、スマホから承認したい人
- 承認の自動化を使いつつ、変な空白や通信を含むコマンドだけは必ず自分で見たい人

いずれかに心当たりがあれば、`pnpm add -g many-ai-cli` と `many-ai-cli setup` の 2 つで試せます。設定ファイルを書く必要はありません。

- 紹介ページ（スクショと機能一覧）：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Issue / PR 歓迎）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)
- npm：[many-ai-cli（npm）](https://www.npmjs.com/package/many-ai-cli)

Star をいただけると開発の励みになります。使ってみて「ここが不便」があれば、Issue でも X の DM でも大歓迎です。

## 学んだこと

- 判定のために文を整えると、判定する物が本物からずれる。shell が受け取るのと同じ文のまま判定する
- パスの綴りの読み方は推測しない。「この指定は本当にこれを選ぶか」を、使う道具に聞いてから使う
- 裏で動く道具を止めるスイッチは、自分の試験も止める。落ちた試験を見ると、どこが同じ扉を通っていたかが分かる
- 直す役と崩す役は分ける。直した本人には、自分の直しの回り込みが見えにくい

## おわりに

直した日の夕方に、直しを崩された話を書いています。公開してから知らない誰かに崩されるより、出す前に身内の役に崩される方が、ずっといい。

次の版でも、タグの前に崩す役を 1 本置きます。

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
