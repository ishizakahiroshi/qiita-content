---
title: Codex CLI で指示ファイルの真ん中が抜ける原因と、セッション記録で確かめる方法
tags:
  - codex
  - CodexCLI
  - OpenAI
  - AGENTS.md
  - AIエージェント
private: false
updated_at: '2026-12-03T09:06:56+09:00'
id: 94b87cf1f561a890d9aa
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![真ん中のページが抜けた決まりの束と、それを読むAI](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-03_codex-rules-cut_hero.png)

先に、結論を3行で書きます。

- AIに渡した決まりが、真ん中だけ抜かれた状態で届いていました。ある回では、読ませた量の79%が抜けていました。
- AIは「読み込めていました」と答えます。聞いても分からないので、残っている記録で確かめるしかありません。
- 切る仕組みはこちらでは直せません。同じ報告は3月から出ていて、まだ解決していません。

![抜かれる・気づけない・直せないの3点まとめ](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-03_codex-rules-cut_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-03_codex-rules-cut-in-the-middle/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

Codex CLI（0.173.0）で、`AGENTS.md` から「このファイルを読め」と指した指示ファイルが、真ん中を抜かれた状態でモデルに渡っていました。モデルは gpt-6.2-astra です。

手元に残っていたセッション記録 118 本を数えて分かったことと、確かめ方をまとめます。ここでは指示ファイルの中身を「決まり」と呼びます。

この話には前があります。Devin CLI には常に読ませる決まりに上限があり、超えた分は黙って捨てられます。それに合わせて決まりを削り始めた、途中経過の記録でした。

前回の記事: [Devinを個人開発に使おうとしたら、AIの決まりを全部見直すことになった。まだ途中です](https://qiita.com/ishizakahiroshi/items/cee2a8ea2be18f2ccee3)

## 先に、確かめ方を 3 つ

### 1. 最初の入力に何が入っているかを見る

```bash
codex debug prompt-input > prompt-input.json
```

モデルに渡る最初の入力が、JSON で出ます。モデルは呼ばれません。手元では、認証の無い空の `CODEX_HOME` でも 0.2 秒で返りました。

`AGENTS.md` の中身はここに入ります。`AGENTS.md` から「読め」と指しただけのファイルは入りません。手元では、指した 3 つのファイルの行は 0% でした。

### 2. 記録に切り詰めの印があるかを見る

セッション記録は `~/.codex/sessions/<年>/<月>/<日>/rollout-*.jsonl` にあります。Codex アプリの記録は、圧縮された `.jsonl.zst` のこともあります。

```powershell
Get-ChildItem "$HOME\.codex\sessions" -Recurse -Filter 'rollout-*.jsonl' |
  Where-Object { Select-String -LiteralPath $_.FullName -Pattern 'Warning: truncated output \(original token count' -Quiet }
```

印はこの形で残ります。

```text
Warning: truncated output (original token count: 11875)
…9375 tokens truncated…
```

これで分かるのは「どこかで切られた」ことまでです。決まりが欠けたかどうかは、次で見ます。

### 3. 決まりの行が、モデルに渡った文にあるかを数える

```python
# rules_reach.py
import json, sys

def lines_of(path):
    with open(path, encoding="utf-8") as f:
        return [s.strip() for s in f if len(s.strip()) >= 15]

def clean(s):
    return s.replace("\\", "").replace('"', "")

rollout, *rule_files = sys.argv[1:]
seen, cuts = [], 0
with open(rollout, encoding="utf-8") as f:
    for raw in f:
        row = json.loads(raw)
        if row.get("type") != "response_item":
            continue
        p = row.get("payload", {})
        kind = p.get("type", "")
        if kind.endswith("call_output") or (kind == "message" and p.get("role") != "assistant"):
            text = json.dumps(p, ensure_ascii=False)
            cuts += text.count("tokens truncated")
            seen.append(text)

blob = clean("\n".join(seen))
print(f"truncation markers: {cuts}")
for path in rule_files:
    lines = lines_of(path)
    hit = sum(1 for s in lines if clean(s) in blob)
    print(f"{path}: {hit}/{len(lines)} lines ({100 * hit // len(lines)}%)")
```

```bash
python rules_reach.py <rollout の jsonl> <決まりのファイル> [<決まりのファイル> ...]
```

12月2日の夜のセッションに当てた結果です。ファイル名だけ、置き換えています。

```text
truncation markers: 3
rules-common.md: 22/58 lines (37%)
rules-personal.md: 0/31 lines (0%)
rules-people.md: 0/31 lines (0%)
```

決まりのファイルの 15 文字以上の行が、道具の出力と、Codex 本体が入れた文の中にあるかを数えています。モデル自身の発言は数えません。

注意が 1 つあります。記録に全文が残っていても、モデルが見ていない場合があります（あとの節）。なので、ここで出る数字は「多くてもここまで」の値です。

## 何が起きていたか

![読ませた11,875のうち渡ったのは頭と尻尾の2,500だけ](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-03_codex-rules-cut_fig1.png)

読ませた 11,875 トークンのうち、モデルに渡ったのは頭と尻尾の 2,500 だけでした。真ん中の 9,375（79%）は抜かれています。

このセッションで、モデルは決まりに関係する 5 つのファイルを、1 回の呼び出しでつなげて読んでいました。しかも、その呼び出しにモデル自身が `max_output_tokens: 2500` を付けていました。既定の 10,000 のままでも、1,875 は切れていた計算です。

同じ夜の別のセッションでは、モデルは 6,400 を指定していました。決まりの 3 つは合わせて 6,625 なので、ほぼ全部を頼んだことになります。ところが、同じ呼び出しでほかのファイルも読んでいて、合計は 14,155。外側の既定の 10,000 が真ん中の 4,155 を抜き、そこがちょうど決まりの 3 つでした。

まとめて読む理由は、記録に残っている Codex 本体の指示にありました。

```text
Batch independent searches and reads in one functions.exec … Avoid unnecessary output.
```

読み取りは 1 回にまとめる。不要な出力は避ける。決まりのファイルは別扱い、という例外は見つかりませんでした。

23 分後、このモデルは「読み込めていました。私が完了報告に反映し忘れました。」と答えています。その前に確かめ直した形跡は、抜けた 5 つのファイルについてはありませんでした。

## なぜ欠けるのか

![決まりがAIに渡るまでの流れと、欠ける3つの場所](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-03_codex-rules-cut_fig2.png)

決まりは最初から渡っておらず、モデルが自分で読みに行きます。そこで量の上限を超えると真ん中が抜かれ、Astra は読み直さずに進みます。

原因は 3 つの重なりです。

- 決まりを最初から渡していない（こちらの形）
- 上限を超えた出力は、真ん中が抜かれる（Codex 本体の作り）
- 抜かれても、読み直さない（モデルの振る舞い）

## 上限は 3 か所にあります

| どこで切るか | 既定 | 定義 | 変え方 |
|---|---|---|---|
| `exec_command` の `max_output_tokens` | 10,000 | `DEFAULT_MAX_OUTPUT_TOKENS` | 呼び出しごとにモデルが指定 |
| code mode のセルの出力 | 10,000 | `DEFAULT_MAX_OUTPUT_TOKENS_PER_EXEC_CALL` | セルの先頭の指定 |
| 履歴に入れるときの切り詰め | モデルごとの値 | `history.rs` | `tool_output_token_limit` |

上の 2 つの既定値は、0.173.0 のソースで確かめました。

- [codex-rs/core/src/unified_exec/mod.rs](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/unified_exec/mod.rs)
- [codex-rs/code-mode-protocol/src/runtime.rs](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/code-mode-protocol/src/runtime.rs)

3 つ目の値と、3 つの関係は [openai/codex の Issue #64408](https://github.com/openai/codex/issues/64408) の報告によります。自分では再現していません。この報告の測定では、設定で変えられる `tool_output_token_limit` だけを 100,000 に上げても、モデルに渡る量は変わっていません。3 つとも上げたときだけ、全文が届いています。

同じ Issue の [11月30日のコメント](https://github.com/openai/codex/issues/64408#issuecomment-7295286065)には、21 日間の 863 セッションのうち 670（77%）に切り詰めの印があった、とあります。切られた結果の 22% では、モデルはそのあと同じファイルに一度も触れていません（コマンドの文面から分けた、おおよその値だそうです）。

## 記録に残った物と、モデルが見た物は、同じとは限りません

0.173.0 の [history.rs](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/context_manager/history.rs) に、こう書いてあります。

```rust
/// Tool output truncation applies only to live history, preserving full rollout payloads.
```

履歴に入れるときの切り詰めは、動いている履歴にだけ掛かります。記録（rollout）には全文が残ります。

つまり、記録に決まりの全文があっても、モデルが全文を見たとは言えません。Issue #64408 は、次の呼び出しで `input_tokens` が何トークン増えたかを記録から読んで、実際に渡った量を測っています。

記録に切り詰めの印が「ある」なら、欠けたことは確かです。「無い」ことは、届いた証明になりません。

## AGENTS.md に直接書けば、届きます

`codex debug prompt-input` で、置き方を変えて測りました。数字は、決まりの 3 つのファイルの行が最初の入力に入った割合です。

| 置き方 | `project_doc_max_bytes` | 届いた割合 |
|---|---|---|
| `AGENTS.md` から「読め」と指す（今の形） | 既定 | 0% / 0% / 0% |
| プロジェクトの `AGENTS.md` に本文を置く（26,498 バイト） | 8,000 | 60% / 0% / 0% |
| 同じ | 既定（32,768） | 100% / 100% / 100% |
| 同じ | 65,536 | 100% / 100% / 100% |
| ホームの `AGENTS.md` に本文を足す（計 38,983 バイト） | 既定 | 100% / 100% / 100% |
| 同じ | 8,000 | 100% / 100% / 100% |

```bash
codex debug prompt-input -c project_doc_max_bytes=65536 > prompt-input.json
```

読み取れることは 3 つです。

- `AGENTS.md` の中に本文があれば、Codex 本体が最初から全部渡します。モデルに読ませないので、上の 3 つの上限は関係なくなります
- `project_doc_max_bytes` の既定は 32,768 バイトで、プロジェクト側の `AGENTS.md` の連なり全体で分け合う予算です（[設定の見本](https://learn.chatgpt.com/docs/config-file/config-sample.md)、[agents_md.rs](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/agents_md.rs)）
- ホーム（`CODEX_HOME`）側の `AGENTS.md` は、測った範囲ではこの予算の外でした

予算を超えたときに警告を出す変更は、[PR #59445](https://github.com/openai/codex/pull/59445) で 2026年11月4日に取り込まれています。

`AGENTS.md` に本文を置ける人は、置くのがいちばん確実です。

自分は、この形を採りませんでした。同じ決まりを複数の AI CLI で使っていて、常に読ませる量の上限が小さい道具に合わせて「入口は小さく、本文は読みに行かせる」形にしているからです（前回の記事）。一緒に調べていた Claude Code が「本文を最初から渡せば 100% です」と持ってきたとき、「これじゃダメなのよ」と返しました。数字は正しい。ただ、その形は前回やめた形でした。

## 切られたあとが、モデルで違いました

![同じように抜かれたあとの、SolとAstraの違い](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-03_codex-rules-cut_fig3.png)

同じ日に、Sol は 5,823 トークン抜かれたあと欠けたファイルを読み直して 3 つとも 100% にしました。Astra は 3,025 トークン抜かれたまま進み、3 つのうち 2 つは 57% と 19% しか届いていません。

118 本のうち、自分で始めて、呼び出しが 10 回以上あった 58 本の平均です。A・B・C は決まりの 3 つのファイルです。

| モデル / effort | 本数 | 3 つとも届いた | A | B | C |
|---|---|---|---|---|---|
| Astra / medium | 28 | 0 | 35% | 18% | 27% |
| Astra / high | 9 | 0 | 71% | 45% | 60% |
| Astra / xhigh | 7 | 1 | 90% | 79% | 57% |
| Astra / ultra | 2 | 0 | 64% | 76% | 90% |
| Sol | 10 | 4 | 99% | 90% | 58% |

残りの 2 本は Terra で、3 つとも 0% でした。

Astra は 46 本のうち、3 つとも届いたのが 1 本です。記録のある 11月25日からずっとこうでした。12月2日に壊れたわけではありません。

数え方です。行の 95% 以上が渡っていれば「届いた」。セッションの最後までに 1 度でも渡れば数えます。決まりは、そのセッションの日の版で照らしました。前の節のとおり記録からの数字なので、実際はこれより少ない可能性があります。Codex が自分で立てた子のセッションは、別に数えています。

Sol も毎回読み直すとは限りません。読み直しを追って確かめたのは、1 本だけです。

## いま取れる手

- `AGENTS.md` に本文を置く。測った範囲では、これが確実です
- 置けないなら、細かく読ませる。Issue #64408 の測定では、250 行ずつ読む形なら既定のままで届いています。そのかわり、1 セッションのトークンは約 9 万から約 40 万に増えています
- 3 つの上限を全部上げる。うち 2 つは呼び出しのたびの指定が要るので、常用は難しいと見ています
- あとから記録で確かめる

自分は、形を変えず、4 つ目から始めることにしました。届くようにする手は、まだ決めていません。

## まだ分かっていないこと

- Issue #64408 の測定を、自分では再現していません
- 数えたのは「届いたか」だけです。届いた決まりを守ったかは、数えていません
- 長いセッションで要約が入ったあと、決まりが残るかは見ていません
- 79% が抜けたセッションでは、指摘への返事 4 回の推論トークンが、記録上どれも 0 でした。考える量と出来の関係は、比べていません

## あわせて読みたい

- [Windows の Codex アプリで RdClientAutoTrace が数十GB溜まる原因と止め方](https://qiita.com/ishizakahiroshi/items/a599ce04b5483940100a)（同じ Codex が手元に残すログを追って、原因を見つけた回です）

## おわりに

「読んだ？」と聞いて「読みました」と返ってきても、確かめにはなりませんでした。モデルは、読んだつもりで答えます。

AI を責める前に、渡した物を数える。小さく、そこから始めます。

---

※ ヘッダー画像とインフォグラフィックの絵は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
