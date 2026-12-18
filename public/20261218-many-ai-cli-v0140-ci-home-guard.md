---
title: 手元では全部通るのに、CIでだけ8件落ちた。ホームの守りがリンク越しに効いていなかった（many-ai-cli v0.14.0）
tags:
  - Rust
  - GitHubActions
  - テスト
  - 個人開発
  - Windows
private: false
updated_at: '2026-12-18T14:47:17+09:00'
id: 5c932a758e714c9746fb
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---
![ヒーロー：手元では通るのに、CI でだけ 8 件落ちた](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-18_many-ai-cli-v0140-ci_hero.png)

先に、結論を3行で書きます。

- many-ai-cli v0.14.0 のリリース直前、手元の Windows では全部通る Rust の試験が、公開リポの CI でだけ 8 件落ちました（Linux 3・macOS 8・Windows 5、重なりを除いて 8）。
- 5 件は、リンクを解いた子のフォルダと、リンクを解いていないホームを文字のまま比べていたせいでした。ホームのパスがリンクを通る環境では「ホームで子を起こさない」守りが効いていなかったので、書かれた形と解いた形の両方と比べるように直しました。
- 残りは試験の作りの誤りが 3 つと、検査の当たりが 1 件。試験が落ちたことが、本物の守りの抜けを見つけるきっかけになりました。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-18_many-ai-cli-v0140-ci_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-18_many-ai-cli-v0140-ci-home-guard/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

12 月 18 日の朝、v0.14.0 のタグを打つ前に、公開リポの main へ最新の中身を入れました。3 日前の候補では、同じ CI が全部通っていました。

結果は赤でした。Rust の試験が、OS ごとにばらばらの数で落ちています。手元の Windows で回すと、全部通ります。

この記事は、その赤を追った半日の話です。直したのは試験の方だけ、では済みませんでした。

## many-ai-cli について

自作で [many-ai-cli](https://github.com/ishizakahiroshi/many-ai-cli) という AI ツール（Web ダッシュボード）を作っています。複数の AI コーディング CLI を並列で走らせ、承認をブラウザ 1 タブに集約。スマホからでも。

- 何ができるかの紹介ページ：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Star をいただけると励みになります）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)

ひとことで言うと、Claude Code や Codex のような AI の CLI を何本も同時に動かしたときの「このコマンドを実行していいか」の承認と進み具合を、ブラウザの 1 画面にまとめて扱う道具です。手元の PC で小さなサーバー（Hub）が動き、画面はブラウザで開きます。

同じ悩みを持っている方は、下記で入ります（npm の場合。winget と Homebrew でも入ります）。

```
pnpm add -g many-ai-cli
many-ai-cli setup
```

入れたら 1 回だけ `many-ai-cli setup` を実行します。起動用のショートカットができます。

起動後の見え方は OS で違います。Windows はデスクトップの「MANY-AI-CLI」で Hub が立ち上がってブラウザが開き、タスクバーに小さい窓が出ます。macOS と Linux は「Many AI Hub Start」と「Many AI Hub Stop」の 2 つのショートカットで動かします。ターミナルからなら、どの OS でも `many-ai-cli serve --open` で起動、`many-ai-cli stop` で停止です。

ブラウザの画面が開いたら、左下の「＋ 新しいセッション」から、使う AI CLI を選んで起動します。

実機で動作を確かめているのは Windows です。Linux と macOS は、README にも書いているとおり、実機での十分な確認はまだできていません。今回の話は、まさにそこを突かれた話でもあります。

この話には前があります。前回は、v0.13.0 のタグの前に回したセキュリティ監査で 9 件を直し、直しを崩す役の AI に 2 か所を崩された話を書きました。

- 前回の記事：[公開前のセキュリティ監査で9件直したら、反証役のAIに2か所崩された（many-ai-cli v0.13.0）](https://qiita.com/ishizakahiroshi/items/c1b5691dac989657f2b4)

## OS ごとに、落ちた数が違う

落ちたのはこうです。

| OS | 落ちた試験 |
|---|---|
| Linux | 3 件 |
| macOS | 8 件 |
| Windows | 5 件 |

重なりを除くと 8 件。どれも 12 月 12 日か 16 日に足した試験でした。

![説明図：OS ごとに落ちた試験の内訳。ホームの 5 件は Windows と macOS、残り 3 件は Linux と macOS](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-18_many-ai-cli-v0140-ci_fig1.png)

並べると、落ち方が 2 つの塊に分かれます。ホームのフォルダを扱う 5 件は Windows と macOS で落ちて Linux では通り、残りの 3 件は Linux と macOS で落ちて Windows では通る。手元の Windows で通るのに CI の Windows で落ちる 5 件が、いちばん気持ち悪い。

言い訳をすると、普段の開発の流れでは Rust の試験を手元の Windows でしか回していませんでした。12 日と 16 日に足した試験が Linux と macOS の機械で回ったのは、これが初めてです。

## 原因を言い切る前に、手元で同じ値を出したかった

調べるのは Claude Code に任せました。最初に返ってきたのは、原因の候補ではなく「どう観察するか」の 4 つの手順でした。落ちた試験を手元で回して落ちた行を取る。Windows で落ちる 5 件は、一時フォルダの置き場を変えて回す。前の候補の版と比べる。結果を書いてから直し方を出す。

これでいい、と答えました。不具合は、見た結果が出るまで原因を言い切らない。自分で決めている決まりです。

効いたのは 2 つ目でした。環境変数の `TMP` と `TEMP` を、ジャンクション（Windows のフォルダのリンク）を通る場所に向けて回す。すると手元でも 5 件とも落ちました。しかも CI と同じ値で。400 と 408、1 と 2 のように、CI のログに出ていたのとそっくり同じ食い違いが、手元の画面に並びました。

再現できた瞬間に、だいたい分かりました。リンクです。

## 解いたパスと、解いていないパスを比べていた

many-ai-cli には、AI が子の AI を起こすときに「ホームのフォルダそのもの（とその親）では起こさない」という守りがあります。ホーム全体を作業場所にされると、触ってほしくないものまで AI の手の届く範囲に入るからです。

判定する関数はこうなっていました（直す前）。

```rust
if let Some(home) = home {
    let home = clean_path(home);
    if same_folder(&cwd, &home)
        || home
            .parent()
            .is_some_and(|parent| same_folder(&cwd, parent))
    {
        return true;
    }
}
```

呼ぶ側は、子のフォルダをリンクまで解いた形で渡してきます。一方のホームは、環境変数 `HOME`・`USERPROFILE` に書かれた形のまま。片方だけ解いて、文字のまま比べていました。

![説明図：書かれたホームと、リンクを解いたホームと、子のフォルダの比べ。解いた子のフォルダは、書かれたホームと文字が合わない](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-18_many-ai-cli-v0140-ci_fig2.png)

図のとおり、ホームのパスがどこかでリンクを通っていると、同じフォルダなのに文字が合いません。合わないので「ホームではない」と判定され、守りがかからない。

CI の機械では、これが普通に起きます。macOS の一時フォルダは `/var` から `/private/var` へのリンクを通りますし、GitHub の Windows の機械は短い別名（8.3 形式の名前）を通ります。試験は一時フォルダをホームに見立てていたので、そこでずれました。

これは試験の環境だけの話ではありません。利用者のホームがリンクを通る環境なら、本番でも同じことが起きます。ホームのフォルダを別のドライブへリンクで移している環境が、これに当たります。

## 書かれた形と解いた形の、両方と比べる

直しは、ホームを 2 つの形で持って、どちらかに当たれば「ホーム」とみなすことにしました。

```rust
if let Some(home) = home {
    let written = clean_path(home);
    let resolved = fs::canonicalize(home).ok().map(plain_disk_path);
    for home in std::iter::once(written).chain(resolved) {
        if same_folder(&cwd, &home)
            || home
                .parent()
                .is_some_and(|parent| same_folder(&cwd, parent))
        {
            return true;
        }
    }
}
```

比べる相手が増えるだけなので、守りが広がる向きにしか変わりません。リンクを解けなかったとき（`canonicalize` が失敗したとき）は、これまでどおり書かれた形とだけ比べます。

## ついでに見つかった、試験の誤り 3 つと検査の当たり 1 件

残りの 3 件は、守りの抜けではなく試験の作りの誤りでした。もう 1 件、別の検査にも当たっていました。

| 落ちた所 | 落ちた理由 | 直し |
|---|---|---|
| モデルの一覧の試験（Linux・macOS） | Unix の PATH の探し方は実行の権限が付いたファイルしか見ないのに、見本のファイルに権限を付けていなかった | Unix では見本に `0o755` を付ける |
| relay の計画のパスの試験（Linux・macOS） | `.gitignore` に末尾のスラッシュ付き（`notes/private/`）で書くと、Git はシンボリックリンクを無視と見ない | スラッシュなし（`notes/private`）にする |
| 権限を絞った Claude の設定を古い見本と比べる試験（Linux・macOS） | 12 月 16 日に `git commit` の許可を `-m`・`-am` の形に意図して絞ったのに、見本は前の形のまま | 見本の `git commit *` を 2 つの形に読み替えてから比べる |
| 個人のパスらしき文字列を止める検査 | 試験の入力に、ホームを指す例のパスを書いていた | ホームではない例のパスに替える |

2 つ目は知りませんでした。手元で本物のシンボリックリンクを作って `git check-ignore` に聞くと、スラッシュ付きでは無視されず、`git status` に未追跡として出てきます。Windows のジャンクションは Git がフォルダとして扱うので、手元では気づけない。

3 つ目は、自分で意図して変えたことを、自分の試験が覚えていなかったという話です。

## 差だけを見て、もう一度 CI へ

手元では、ふつうの形で全部の試験を回して失敗 0。ジャンクション経由の形でも全部回しました。

ただ、ジャンクション経由で全部回すと、一時フォルダの置き場を確かめる別の試験が 180 件以上落ちます。この形は CI の機械より厳しいので、件数そのものは当てになりません。見たのは差です。直す前が 188 件、直した後が 184 件。消えたのはホームの 5 件で、増えた 1 件は単独で 3 回回して 3 回とも通る、直した所を呼んでいない試験でした。

直した版をもう一度公開リポの main へ入れると、CI は 5 つとも緑。そこでタグを打って、v0.14.0 を出しました。

## 学んだこと

- 手元の OS で全部通っても、ほかの OS の試験は一度も回っていないことがある。足した試験は、早めにほかの OS の機械でも回す
- パスを比べるときは、両方を同じ形にそろえてから比べる。片方だけリンクを解くと、守りが黙って外れる
- CI でだけ落ちる試験は、手元の条件を CI に寄せて同じ値を出してから原因を決める。今回は一時フォルダをリンク越しにするだけで再現した
- 落ちた試験は、試験の誤りとは限らない。今回は 8 件のうち 5 件が、本物の守りの抜けを指していた

## あわせて読みたい

- [GitHub Actionsの検査を見直す前に、CI/CDの流れを整理した](https://qiita.com/ishizakahiroshi/items/430691b1ce54f0f5389a)（今回は「どの検査がどの機械で回っているか」を把握していなかったのが根っこなので、その整理の話）

## many-ai-cli はこんなときに刺さります

- Claude Code・Codex・Copilot・Cursor・Grok を同時に走らせて、状態を 1 画面で見たい人
- 各 CLI の承認待ちを、ターミナルを行き来せずにまとめて捌きたい人
- 席を外しているあいだも、スマホから承認したい人
- AI に子の AI を任せつつ、ホームのフォルダのような広すぎる場所では動かしてほしくない人

いずれかに心当たりがあれば、`pnpm add -g many-ai-cli` と `many-ai-cli setup` の 2 つで試せます。設定ファイルを書く必要はありません。

- 紹介ページ（スクショと機能一覧）：[many-ai-cli の紹介（個人サイト）](https://ishizakahiroshi.com/work.html?id=many-ai-cli)
- リポジトリ（Issue / PR 歓迎）：[ishizakahiroshi/many-ai-cli（GitHub）](https://github.com/ishizakahiroshi/many-ai-cli)
- npm：[many-ai-cli（npm）](https://www.npmjs.com/package/many-ai-cli)

Star をいただけると開発の励みになります。使ってみて「ここが不便」があれば、Issue でも X の DM でも大歓迎です。

## おわりに

8 件のうち 3 件は試験の書き方の誤りでしたが、残りの 5 件は本体の守りの抜けでした。

足した試験は、手元の OS だけでなく、ほかの OS でも回して確かめる。

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
