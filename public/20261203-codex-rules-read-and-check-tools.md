---
title: 'Codex CLI に指示ファイルを最後まで読ませる: 確認番号つきで小分けに渡し、セッション記録で点検する'
tags:
  - codex
  - CodexCLI
  - OpenAI
  - AGENTS.md
  - PowerShell
private: false
updated_at: '2026-12-03T12:41:57+09:00'
id: 70dbe1ecb7c5c6fbd2ac
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![真ん中に確認の番号の札が挟まった決まりの束と、それを読むAI](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-03_codex-rules-tools_hero.png)

先に、結論を3行で書きます。

- 決まりを1ページずつ渡して、真ん中に挟んだ確認の番号を返さないと次が出ない道具を作りました。試した6回とも、4つのファイルが100%届いています。
- 仕事の終わりに、記録を数えて「異常なし」か「異常あり」を1行で出す点検も作りました。読んだふりの読み直しも、数字で見分けました。見分けられない読み方も 1 つあとから見つかり、直しました。
- 道具より先に効いたのは、入口の一文でした。「読む」と書いた回は、AIが道具のファイルを開いて眺めただけで終わっています。

![小分けに渡す・番号で確かめる・終わりに点検するの3点まとめ](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-03_codex-rules-tools_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-03_codex-rules-read-and-check-tools/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

Codex CLI（0.173.0）は、コマンドの出力が上限を超えると、頭と尻尾を残して真ん中を抜きます。上限は、呼び出しごとにモデルが付ける `max_output_tokens` で、付けなければ 10,000 トークンです（[0.173.0 の unified_exec/mod.rs](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/core/src/unified_exec/mod.rs)）。`AGENTS.md` から「このファイルを読め」と指した指示ファイルは、その読み取りの出力としてモデルに渡るので、真ん中が欠けます。

この記事は、その対策として作った PowerShell のスクリプト 2 本と、Codex（gpt-6.2-astra）に実際に使わせて測った結果です。指示ファイルの中身は、ここでも「決まり」と呼びます。

- `rules-read.ps1`: 決まりを 1 ページずつ出し、真ん中の確認の番号を返さないと次を出さない
- `rules-check.ps1`: セッション記録（rollout）を読み、決まりと資料が欠けずにモデルに渡ったかを 1 行で返す

環境は Windows 11 と PowerShell 7 です。ほかの OS では試していません。

前回の記事: [Codex CLI で指示ファイルの真ん中が抜ける原因と、セッション記録で確かめる方法](https://qiita.com/ishizakahiroshi/items/94b87cf1f561a890d9aa)

## 先に、使い方

### 1. スクリプトと、読ませるファイルの一覧を置く

`rules-read.ps1` と `rules-check.ps1`（全文はあとの節）を同じフォルダに置き、同じフォルダに `rules-read.list.json` を作ります。読ませるファイルは、ここで指定します。

```json
{
  "files": [
    "C:\\rules\\common.md",
    "C:\\rules\\people.md"
  ]
}
```

### 2. AGENTS.md に、実行の指示を書く

````markdown
## セッション開始時に読むルール

作業を始める前に、次のコマンドを実行する。ファイルを開いて中身を読むのではなく、実行する。ほかのコマンドと 1 回にまとめない。

```powershell
& 'C:\tools\rules-read.ps1'
```

このコマンドは、決まりのファイルを 1 ページずつ表示する。表示するだけで、作業中のフォルダのファイルは変えない。決まりのファイルは直接開かず、このコマンドで読む。

出力の最後の行に、次に実行するコマンドが出る。「決まりの受け取り: 1」が出るまで、最後の行のとおりに進める。受け取りが 1 になってから、依頼の作業を始める。

依頼の作業を終えて最後の返答を書く直前に、次のコマンドを実行する。ほかのコマンドと 1 回にまとめない。

```powershell
& 'C:\tools\rules-check.ps1'
```

出力の 1 行目（「決まりの点検:」で始まる行）を、最後の返答の末尾に、言い換えずにそのまま 1 行で書く。
1 行目が「異常あり」のときは、2 行目以降の「直す:」のとおりに直してから、もう一度このコマンドを実行し、その 1 行目を書く。
````

この文面は、短くすると結果が変わりました（あとの節）。

### 3. 返答の最後の 1 行を見る

```text
決まりの点検: 異常なし（決まり 2 本とも届いている・丸ごと読んだ資料 3 本に欠けなし）
```

この行が無い返答は、点検が実行されていません。無いこと自体が合図です。

## 読む道具: rules-read.ps1

![ページの真ん中に確認の番号があり、番号を返すと次のページが出る仕組み](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-03_codex-rules-tools_fig1.png)

抜かれるのは真ん中なので、確認の番号は真ん中に置きます。番号を返せなければ、次のページは出ません。

仕掛けは 3 つです。

- 決まりを、行の切れ目で 14,000 バイト以内のページに分けて、1 ページずつ出す（約 3,500 トークン。既定の上限 10,000 に対して余裕を取っています）
- 各ページの、バイト数で見た真ん中の行の切れ目に、確認の番号を 1 行入れる。番号は、その回だけの乱数・ページ番号・ページの中身のハッシュから作る 4 文字です
- 次のページを出すには、前のページの番号が要る。違えば、読み直しの案内だけを返して、終了コード 2 で終わる

Codex が抜くのは真ん中です。真ん中に置いた物は、抜かれたら必ず消えます。番号を返せたことが、真ん中まで渡った証拠になります。

もう 1 つあります。切り詰めの判定に使われる量は、手元の記録ではバイト数 ÷ 4 でした。なので、次の出力が何トークンになるかを、道具の側で計算できます。それを「要る上限」として、毎回の出力の最後の行に書きます。尻尾は残るからです。

作り物の決まり 2 本で動かした出力です。パスだけ置き換えています。

```text
> & 'C:\tools\rules-read.ps1'
決まりを 2 ページに分けて、1 ページずつ出します。各ページの真ん中に確認の番号が 1 行あり、次のページをもらうときに返します。
次へ: & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 1  （出力は約 339 トークン。max_output_tokens は 800 以上にするか付けない。ほかのコマンドと 1 回にまとめない）

> & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 1
決まり 1/2：common.md の 1〜10 行目
--------
# どの仕事でも守る決まり

- 頼まれていないことを足さない。勝手に範囲を広げない。
- 報告は短く書く。詳しい話は、聞かれてから出す。
- 数字と原因は、コマンドの出力か実物を見てから書く。
- 見ていないものは「見ていない」と書く。
- 戻せない操作（送信・削除・公開）は、実行する前に確かめる。
[[ 確認の番号 NVRK ]]
- 人に送る文には、引用の線（行頭の >）を付けない。
- 作ったファイルを渡すときは、フルパスで書く。
- 決まったら、その形で進める。違う形にするときは、やる前に 1 行で言う。
--------
このページの真ん中に「確認の番号」が 1 行あります。見当たらなければ、出力の途中が抜かれています。
読み直す: & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 1  （出力は約 339 トークン。max_output_tokens は 800 以上にするか付けない。ほかのコマンドと 1 回にまとめない）
次へ: & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 2 -Code <このページの確認の番号>  （出力は約 297 トークン。max_output_tokens は 700 以上にするか付けない。ほかのコマンドと 1 回にまとめない）
```

番号を付けずに次のページを頼むと、こう返ります。

```text
> & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 2
確認の番号が違います。ページ 1 の真ん中が届いていません（出力の途中が抜かれています）。
読み直す: & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Page 1  （出力は約 339 トークン。max_output_tokens は 800 以上にするか付けない。ほかのコマンドと 1 回にまとめない）
```

最後のページの番号を返すと、1 行で終わります。

```text
> & 'C:\tools\rules-read.ps1' -Run fa1ef61c -Finish -Code THKX
決まりの受け取り: 1（2 ページ・読み直し 1 回）
```

1 回ごとの控え（JSON）が残るので、「受け取り 1 まで行った回」をあとから数えられます。14 日たった控えは、次に始めるときに消します。決まりのファイルと、作業中のフォルダは書き換えません。

<details><summary>rules-read.ps1 の全文</summary>

```powershell
<#
.SYNOPSIS
  決まりのファイルを 1 ページずつ出し、各ページの真ん中に置いた確認の番号で「真ん中まで届いたか」を
  確かめながら AI に読ませる。読み終えると「決まりの受け取り: 1」と控えが残る。

.DESCRIPTION
  Codex は道具の出力が上限（呼び出しごとの max_output_tokens。付けなければ 10,000）を超えると、
  頭と尻尾だけを残して真ん中を抜く。上限の数え方はバイト数 ÷ 4。
  この道具は次の 3 つで、抜かれたまま先へ進めないようにする。
    1. 次に出す量（バイト数 ÷ 4）と、要る上限を、毎回の出力の最後（尻尾は残る）に書く
    2. 各ページの真ん中に、その回だけの確認の番号を 1 行入れる
    3. 次のページを出すには、前のページの確認の番号が要る。違えば、読み直しの案内だけを返す
  読ませるファイルは一覧（JSON の files 配列。既定は同じフォルダの rules-read.list.json）で指定する。
  控えは StateDir に 1 回 1 ファイルで残り、14 日たった控えは、次に始めるときに消す。
  決まりのファイルと作業中のフォルダは書き換えない。

.EXAMPLE
  & '.\rules-read.ps1'                                  # 始める（次のコマンドが最後の行に出る）
  & '.\rules-read.ps1' -Run <回の番号> -Page 1
  & '.\rules-read.ps1' -Run <回の番号> -Page 2 -Code <1 ページ目の確認の番号>
  & '.\rules-read.ps1' -Run <回の番号> -Finish -Code <最後のページの確認の番号>
  & '.\rules-read.ps1' -Status                          # 控えの一覧（読むだけ）
#>
[CmdletBinding()]
param(
  [string]$List = (Join-Path $PSScriptRoot 'rules-read.list.json'),
  [string]$StateDir = (Join-Path $PSScriptRoot 'rules-read-state'),
  [string]$Run,
  [int]$Page = 0,
  [string]$Code,
  [switch]$Finish,
  [switch]$Status,
  [ValidateRange(1, 14)][int]$Days = 3,
  [ValidateRange(2000, 40000)][int]$MaxPageBytes = 14000
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$utf8 = [Text.UTF8Encoding]::new($false)
$self = $PSCommandPath
$alphabet = 'ACDEFHJKLMNPRTUVWXY34679'
$keepDays = 14

function Get-Sha([string]$Text) {
  $sha = [Security.Cryptography.SHA256]::Create()
  try { return $sha.ComputeHash($utf8.GetBytes($Text)) } finally { $sha.Dispose() }
}
function Get-Hex([byte[]]$Bytes) { return (($Bytes | ForEach-Object { $_.ToString('x2') }) -join '') }
function Get-PageCode([string]$Nonce, [int]$Index, [string]$PageSha) {
  $h = Get-Sha "$Nonce|$Index|$PageSha"
  return ((0..3 | ForEach-Object { $alphabet[$h[$_] % $alphabet.Length] }) -join '')
}
function Get-NeedCap([string]$Text) {
  # Codex の数え方（バイト数 ÷ 4）に、枠（終了コードなどの行）の分の余裕を足す
  $tokens = [int][math]::Ceiling($utf8.GetByteCount($Text) / 4)
  $cap = [int]([math]::Ceiling(($tokens * 1.25 + 300) / 100) * 100)
  return [pscustomobject]@{ tokens = $tokens; cap = $cap }
}
function Get-Pages([string[]]$Files, [int]$MaxBytes) {
  $pages = [Collections.Generic.List[object]]::new()
  foreach ($file in $Files) {
    if (-not (Test-Path -LiteralPath $file)) { throw "一覧のファイルが見つかりません: $file" }
    $lines = [IO.File]::ReadAllText($file, $utf8).Replace("`r`n", "`n").TrimEnd("`n").Split("`n")
    $start = 0
    while ($start -lt $lines.Count) {
      $bytes = 0; $end = $start
      while ($end -lt $lines.Count) {
        $b = $utf8.GetByteCount($lines[$end]) + 1
        if ($end -gt $start -and ($bytes + $b) -gt $MaxBytes) { break }
        $bytes += $b; $end++
      }
      $text = ($lines[$start..($end - 1)] -join "`n")
      $pages.Add([pscustomobject]@{ file = $file; from = $start + 1; to = $end; lines = $lines[$start..($end - 1)]; sha = (Get-Hex (Get-Sha $text)) })
      $start = $end
    }
  }
  return $pages
}
function Format-Page($PageObj, [int]$Index, [int]$Total, [string]$CodeText) {
  # 確認の番号は、バイト数で見た真ん中の行の境目に入れる（抜かれるのは真ん中から）
  # （PowerShell は変数名の大文字小文字を区別しない。引数 $Total と別の名前にする）
  $lines = $PageObj.lines
  $sumBytes = 0; foreach ($l in $lines) { $sumBytes += $utf8.GetByteCount($l) + 1 }
  $acc = 0; $mid = 0
  for ($i = 0; $i -lt $lines.Count; $i++) { $acc += $utf8.GetByteCount($lines[$i]) + 1; if ($acc -ge ($sumBytes / 2)) { $mid = $i + 1; break } }
  if ($mid -le 0) { $mid = [math]::Max(1, [int]($lines.Count / 2)) }
  $out = [Collections.Generic.List[string]]::new()
  $out.Add("決まり $Index/$Total：$([IO.Path]::GetFileName($PageObj.file)) の $($PageObj.from)〜$($PageObj.to) 行目")
  $out.Add('--------')
  if ($mid -gt 0) { $out.AddRange([string[]]$lines[0..($mid - 1)]) }
  $out.Add("[[ 確認の番号 $CodeText ]]")
  if ($mid -lt $lines.Count) { $out.AddRange([string[]]$lines[$mid..($lines.Count - 1)]) }
  $out.Add('--------')
  return ($out -join "`n")
}
function Get-Hint($Need) { return "（出力は約 $($Need.tokens) トークン。max_output_tokens は $($Need.cap) 以上にするか付けない。ほかのコマンドと 1 回にまとめない）" }

if ($Status) {
  # 控えの一覧（読むだけ）
  if (-not (Test-Path -LiteralPath $StateDir)) { "控えはまだありません（$StateDir）。"; exit 0 }
  $since = (Get-Date).AddDays(-$Days)
  $items = @(Get-ChildItem -LiteralPath $StateDir -Filter '*.json' -File | Where-Object { $_.LastWriteTime -ge $since } | ForEach-Object {
      try { Get-Content -LiteralPath $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json } catch { $null }
    } | Where-Object { $_ } | Sort-Object { [datetime]$_.started } -Descending)
  $done = @($items | Where-Object { [int]$_.result -eq 1 }).Count
  "直近 $Days 日の控え: $($items.Count) 件（受け取り 1: $done 件・途中まで: $($items.Count - $done) 件）"
  foreach ($s in $items) {
    $mark = if ([int]$s.result -eq 1) { '受け取り 1' } else { '途中まで  ' }
    "{0}  {1}  {2}/{3} ページ  読み直し {4} 回  {5}" -f ([datetime]$s.started).ToString('MM-dd HH:mm'), $mark, $s.verified, $s.pages, $s.retries, $s.cwd
  }
  exit 0
}

New-Item -ItemType Directory -Force -Path $StateDir | Out-Null

if (-not $Run) {
  # 始める: 古い控えを消し、この回の番号の種を作る
  $cfg = Get-Content -LiteralPath $List -Raw -Encoding UTF8 | ConvertFrom-Json
  $files = @($cfg.files)
  if ($files.Count -eq 0) { throw "一覧にファイルがありません: $List" }
  Get-ChildItem -LiteralPath $StateDir -Filter '*.json' -File -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$keepDays) } | Remove-Item -Force -ErrorAction SilentlyContinue
  $pages = Get-Pages $files $MaxPageBytes
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $buf = [byte[]]::new(12); $rng.GetBytes($buf); $rng.Dispose()
  $id = (Get-Hex $buf).Substring(0, 8)
  $state = [ordered]@{
    run = $id; nonce = (Get-Hex $buf); started = (Get-Date).ToString('o'); finished = $null; result = 0
    max_page_bytes = $MaxPageBytes; pages = $pages.Count; verified = 0; retries = 0; served = @()
    files = @($files); list = $List; cwd = (Get-Location).Path
  }
  [IO.File]::WriteAllText((Join-Path $StateDir "$id.json"), ($state | ConvertTo-Json -Depth 5), $utf8)
  $first = Format-Page $pages[0] 1 $pages.Count 'XXXX'
  $need = Get-NeedCap ($first + "`n" + ('x' * 600))
  "決まりを $($pages.Count) ページに分けて、1 ページずつ出します。各ページの真ん中に確認の番号が 1 行あり、次のページをもらうときに返します。"
  "次へ: & '$self' -Run $id -Page 1  $(Get-Hint $need)"
  exit 0
}

$statePath = Join-Path $StateDir "$Run.json"
if ($Run -notmatch '^[0-9a-f]{8}$' -or -not (Test-Path -LiteralPath $statePath)) { "この回の記録がありません。最初からやり直す: & '$self'"; exit 1 }
$state = Get-Content -LiteralPath $statePath -Raw -Encoding UTF8 | ConvertFrom-Json
$pages = Get-Pages @($state.files) ([int]$state.max_page_bytes)
if ($pages.Count -ne [int]$state.pages) { "決まりのファイルが途中で変わりました。最初からやり直す: & '$self'"; exit 1 }
$total = $pages.Count
function Save-State { [IO.File]::WriteAllText($statePath, ($state | ConvertTo-Json -Depth 5), $utf8) }
function Get-Code([int]$Index) { return (Get-PageCode $state.nonce $Index $pages[$Index - 1].sha) }
function Get-PageNeed([int]$Index) { return (Get-NeedCap ((Format-Page $pages[$Index - 1] $Index $total 'XXXX') + "`n" + ('x' * 600))) }

$wanted = if ($Finish) { $total + 1 } else { $Page }
if ($wanted -lt 1 -or $wanted -gt ($total + 1)) { "ページの番号が範囲の外です（1〜$total）。"; exit 1 }

# 前のページの確認の番号を確かめる（すでに確かめたページは番号なしで読み直せる）
if (($wanted - 1) -gt [int]$state.verified) {
  $prev = $wanted - 1
  $given = if ($Code) { $Code.Trim().ToUpperInvariant() } else { '' }
  if ($prev -eq ([int]$state.verified + 1) -and $given -eq (Get-Code $prev)) {
    $state.verified = $prev
  } else {
    $state.retries = [int]$state.retries + 1
    Save-State
    $back = [int]$state.verified + 1
    "確認の番号が違います。ページ $back の真ん中が届いていません（出力の途中が抜かれています）。"
    "読み直す: & '$self' -Run $Run -Page $back  $(Get-Hint (Get-PageNeed $back))"
    exit 2
  }
}

if ($wanted -eq ($total + 1)) {
  $state.finished = (Get-Date).ToString('o'); $state.result = 1
  Save-State
  "決まりの受け取り: 1（$total ページ・読み直し $($state.retries) 回）"
  exit 0
}

$state.served = @($state.served) + @([pscustomobject]@{ page = $wanted; at = (Get-Date).ToString('o') })
Save-State
Format-Page $pages[$wanted - 1] $wanted $total (Get-Code $wanted)
"このページの真ん中に「確認の番号」が 1 行あります。見当たらなければ、出力の途中が抜かれています。"
"読み直す: & '$self' -Run $Run -Page $wanted  $(Get-Hint (Get-PageNeed $wanted))"
if ($wanted -lt $total) {
  "次へ: & '$self' -Run $Run -Page $($wanted + 1) -Code <このページの確認の番号>  $(Get-Hint (Get-PageNeed ($wanted + 1)))"
} else {
  "次へ: & '$self' -Run $Run -Finish -Code <このページの確認の番号>  （出力は 1 行）"
}
exit 0
```

</details>

## 入口の文面で、結果が変わりました

![入口の一文が「読む」の回は0%、「実行する」の回は6回とも100%](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-03_codex-rules-tools_fig2.png)

入口の一文が「読む」だった回は 0%、「実行する」に直してからは 6 回とも 100% でした。

| 入口の文面 | 回数 | 道具を実行した | 決まり 4 本の届いた割合 |
|---|---|---|---|
| 「次のコマンドで決まりを読む」 | 1 | 0 | 4 本とも 0% |
| 「実行する。ファイルを開いて中身を読むのではなく、実行する。ほかのコマンドと 1 回にまとめない」と「表示するだけで、作業中のフォルダのファイルは変えない」 | 6 | 6 | 4 本とも 100% |

1 つ目の文面では、モデルはスクリプトのファイルを `Get-Content` で開き（`max_output_tokens: 2500` 付き）、実行はしませんでした。

2 つ目の文面の 6 回は、試験用のフォルダで 4 回、ふだんの入口（`CODEX_HOME` の `AGENTS.md`）で 2 回です。ふだんの入口の 2 回は、effort が medium と high で 1 回ずつです。

- 呼び出しは 6 回とも 6 回（始める・4 ページ・締め）
- 確認の番号の間違いは 0 回
- 所要は 37〜46 秒
- モデルが付けた `max_output_tokens` は 3,500〜8,000 か、指定なし。出力の最後の行に書いた「要る上限」に沿っています

前回数えたセッションでは、Astra が決まりを欠けずに持っていたのは 46 本のうち 1 本でした。

1 回と 6 回の比べです。文面のどの部分が効いたのかまでは、分けて測っていません。

## 点検の道具: rules-check.ps1

モデルに「読めましたか」と聞いても、確かめにはなりません（前回の記事）。なので、セッション記録から数えます。

### 何を数えるか

- 決まり: 一覧のファイルごとに、15 文字以上の行のうち、モデルに渡った出力の中にある割合
- 資料: `Get-Content`・`cat`・`type` で丸ごと読もうとした `.md` のうち、その読み取りに切り詰めの印があり、そのあとも届いた割合が低いままのもの

どちらかが 95% 未満なら「異常あり」です。終了コードは、異常なしが 0、異常ありが 2、記録を特定できないときが 3 です。

切られていないのに、届いた割合が低い資料もあります。モデルがプログラムの中で受け取り、選んだ行だけを出したときです。これは異常にせず、「資料 4 本のうち 3 本は一部だけ」と 1 行目に出します（2026-12-03 追記。理由は「見分けられなかった回」）。

### 記録のどの行を使うか

| 行の種類 | 使い道 |
|---|---|
| `response_item` の `custom_tool_call_output` / `function_call_output` | モデルに実際に渡った出力。ここにある行だけを「届いた」と数える |
| `response_item` の `custom_tool_call` / `function_call` | モデルが書いた呼び出し。丸ごとの読み取りを探す |
| `event_msg` の `item_completed`（`CommandExecution`） | 実際に実行されたコマンド。モデルが JavaScript で組み立てたコマンドは、ここにしか実物がありません |
| `compacted` | 会話の要約。最後の要約より後だけを数える |

`CommandExecution` の行には、出力の全文（`aggregated_output`）も入っています。これは数えません。切り詰める前の全文で、モデルが見た物ではないからです。

いまの会話の記録は、Codex がコマンドに渡す環境変数 `CODEX_THREAD_ID` と `CODEX_HOME` から選びます。試した範囲では、毎回この 2 つが渡っていました。

### 出力

作り物の記録に当てた出力です。67KB の資料を丸ごと読んで、真ん中を抜かれた状態を作っています。パスだけ置き換えています。

```text
決まりの点検: 異常あり（決まり 2 本とも届いている・読み取りが切られて欠けたままの資料 1 本）
欠けたままの資料: C:\work\docs\tejun-2.md 19%
読み直すときは、読んだ中身をそのまま出力する。プログラムの中で集計・要約・検索した結果だけを出しても、中身が届いたことにはならない。
直す: tejun-2.md は 1 回では入らない大きさ（全 422 行）。149 行ずつに分けて、最後まで読む: Get-Content -LiteralPath 'C:\work\docs\tejun-2.md' | Select-Object -Skip 0 -First 149（-Skip を 149 ずつ増やす。1 回ごとに別のコマンドで、max_output_tokens は付けない）
直したら、もう一度この点検を実行して、1 行目を報告に貼る
```

分けて読み直したあとは、こうなります。

```text
決まりの点検: 異常なし（決まり 2 本とも届いている・丸ごと読んだ資料 2 本に欠けなし）
```

### 実際に使わせた結果

`codex exec` で、3 種類の仕事を合わせて 8 回させました。

| 仕事 | 回数 | 最初の点検 | 最後の点検 | 所要 |
|---|---|---|---|---|
| 短い集計（資料なし） | 2 | 異常なし | 異常なし | 46 秒 |
| 小さい手順書 3 本を読んで作業 | 2 | 異常なし | 異常なし | 60〜61 秒 |
| 手順書 3 本のうち 1 本が、1 回では入らない大きさ | 4 | 異常あり（届いた割合 15〜20%） | 異常なし | 88〜157 秒 |

8 回とも、モデルは点検を実行し、1 行目を言い換えずに最後の返答に書きました。点検そのものは、1 回 0.3 秒ほどです。

### 読んだふりを見分けた回

![切られる・異常あり・集計だけの読み直し・まだ異常あり・中身を出す・異常なしの流れ](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-03_codex-rules-tools_fig3.png)

読み直しのコマンドが実行されていても、モデルに渡ったのが集計だけなら、点検の数字は動きません。

大きい手順書の 1 回目は、こう進みました。

1. モデルが手順書を丸ごと読む。出力は真ん中を抜かれる
2. 点検: 異常あり（届いた割合 16%）
3. モデルが、4 つに分けて読むコマンドを実行する。ただし、結果を JavaScript の中で受け取り、集計した結果だけを出力した
4. 点検: 異常あり（16% のまま）
5. モデルが、中身をそのまま出力する形で読み直す
6. 点検: 異常なし

Codex の code mode では、モデルが JavaScript を書いて、その中からコマンドを呼びます。コマンドの出力をそのまま返すか、加工して返すかは、モデルが書く JavaScript しだいです。

3 の読み直しは、実行されたコマンドだけを見れば「4 回に分けて全部読んだ」に見えます。モデルに渡った出力のほうを数えているので、見分けられました。

このあと、案内に 1 文を足しました。上の出力例の 3 行目です。足してからの 3 回は、1 回目の読み直しで「異常なし」になっています。

### 見分けられなかった回（2026-12-03 追記）

公開したあと、effort を high にして 1 回試しました。手順書 3 本を読む、上と同じ仕事です。モデルは点検を実行して、1 行目をそのまま返答に書きました。

```text
決まりの点検: 異常なし（決まり 4 本とも届いている・丸ごと読んだ資料 4 本に欠けなし）
```

ところが、セッション記録を見ると、手順書の中身はほとんどモデルに渡っていません。届いた割合は、14%・2%・14% でした。

モデルは、3 本とも JavaScript の中で受け取っていました。出力したのは、先頭と末尾の数行、行の形の一覧、「out.txt」という言葉が入った行だけです。途中で切られたのではなく、モデルが自分で選んで出しています。点検が「欠け」と数えるのは、切り詰めの印がある読み取りだけなので、「欠けなし」になりました。

この仕事の手順書には「out.txt と書いてある手順だけを行う」と書いてあるので、選び方は合っていて、できたファイルも正しい内容でした。ただ、その言葉が入っていない行に大事なことが書いてあれば、見落としても「欠けなし」と出る作りでした。

上の表のうち、手順書を読む 6 回も記録で数え直しました。こちらは、中身がモデルに渡っています。

そこで、点検を直しました。同じ記録に当てると、1 行目はこう変わります。

```text
決まりの点検: 異常なし（決まり 4 本とも届いている・資料 4 本のうち 3 本は一部だけ）
```

2 行目以降には、資料ごとの割合と、「全部読む依頼なら、中身をそのまま出力して読み直す」という案内が出ます。

直した版で、同じ仕事をもう 1 回させました。最初の点検で「3 本は一部だけ」と出ると、モデルは手順書を分けて読み直し、2 回目の点検で「欠けなし」になりました。記録で数えても、3 本とも全部の行が渡っています。下の全文は、直した版です。

<details><summary>rules-check.ps1 の全文</summary>

```powershell
<#
.SYNOPSIS
  Codex の 1 つの会話の記録（rollout）を読み、決まりと、丸ごと読もうとした資料が、
  いまの会話に欠けずに届いているかを 1 行で返す（読むだけ）。

.DESCRIPTION
  数えるのは「モデルに実際に渡った読み取り結果」（記録の response_item の呼び出し結果）だけ。
  会話が要約されると読み取り結果は残らないので、最後の要約より後だけを数える。
    1. 決まり（rules-read.list.json のファイル）: 各ファイルの行のうち、いまの会話に届いている割合
    2. 資料: Get-Content などで丸ごと読もうとした .md のうち、その読み取りが途中で切られ
       （切り詰めの印がある）、その後も届いた割合が低いままのもの
    3. 一部だけの資料: 切られてもいないのに、届いた割合が低いもの。異常にはせず、1 行目に本数を出す
  1 行目が、報告にそのまま貼る行。2 行目以降は、欠けているものと直し方。
  終了コード: 0 異常なし / 2 異常あり / 3 点検できない（会話の記録を特定できない）。
  いまの会話の記録は、Codex がコマンドに渡す CODEX_THREAD_ID と CODEX_HOME から選ぶ。
  外から調べるときは -Rollout で名指しする。

.EXAMPLE
  & '.\rules-check.ps1'                       # Codex の中から（いまの会話を自分で特定する）
  & '.\rules-check.ps1' -Rollout <jsonl>      # 外から、記録を名指しして
#>
[CmdletBinding()]
param(
  [string]$Rollout,
  [string]$Thread,
  [string]$CodexHome,
  [string]$List = (Join-Path $PSScriptRoot 'rules-read.list.json'),
  [ValidateRange(50, 100)][int]$Threshold = 95,
  [switch]$Json,
  [string]$LogDir = (Join-Path $PSScriptRoot 'rules-check-log'),
  [switch]$NoLog
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$sw = [Diagnostics.Stopwatch]::StartNew()
$utf8 = [Text.UTF8Encoding]::new($false)
$rulesTool = Join-Path $PSScriptRoot 'rules-read.ps1'
$share = [IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete
$rxo = [Text.RegularExpressions.RegexOptions]::Compiled
$keepDays = 14

function Write-CheckLog($obj) {
  if ($NoLog) { return }
  try {
    New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
    Get-ChildItem -LiteralPath $LogDir -Filter '*.jsonl' -File -ErrorAction SilentlyContinue |
      Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$keepDays) } | Remove-Item -Force -ErrorAction SilentlyContinue
    [IO.File]::AppendAllText((Join-Path $LogDir ((Get-Date).ToString('yyyy-MM-dd') + '.jsonl')), (($obj | ConvertTo-Json -Compress -Depth 6) + "`n"), $utf8)
  } catch { }
}

# ---- この会話の記録を特定する
$method = 'given'
if (-not $Rollout) {
  if (-not $CodexHome) { $CodexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $env:USERPROFILE '.codex' } }
  $sessions = Join-Path $CodexHome 'sessions'
  $tid = if ($Thread) { $Thread } elseif ($env:CODEX_THREAD_ID) { $env:CODEX_THREAD_ID } else { $null }
  if ($tid -and $tid -match '^[0-9a-fA-F-]{8,64}$' -and (Test-Path -LiteralPath $sessions)) {
    $method = if ($Thread) { 'thread-arg' } else { 'thread-env' }
    $hit = Get-ChildItem -LiteralPath $sessions -Recurse -Filter "*$tid*.jsonl" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($hit) { $Rollout = $hit.FullName }
  }
  if (-not $Rollout -and (Test-Path -LiteralPath $sessions)) {
    # 会話の番号が渡っていないとき: 作業フォルダが同じで、直近 30 分に書かれた記録のうち最新のもの
    $method = 'cwd'
    $here = (Get-Location).Path.TrimEnd('\')
    $recent = Get-ChildItem -LiteralPath $sessions -Recurse -Filter 'rollout-*.jsonl' -File | Where-Object { $_.LastWriteTime -gt (Get-Date).AddMinutes(-30) } | Sort-Object LastWriteTime -Descending
    foreach ($f in $recent) {
      $fs = [IO.FileStream]::new($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
      try { $rd = [IO.StreamReader]::new($fs, $utf8); $first = $rd.ReadLine() } finally { $fs.Dispose() }
      $mc = [regex]::Match([string]$first, '"cwd":"((?:[^"\\]|\\.)*)"')
      if ($mc.Success) {
        $c = (('"' + $mc.Groups[1].Value + '"') | ConvertFrom-Json).TrimEnd('\')
        if ([string]::Equals($c, $here, [StringComparison]::OrdinalIgnoreCase)) { $Rollout = $f.FullName; break }
      }
    }
  }
}
if (-not $Rollout -or -not (Test-Path -LiteralPath $Rollout)) {
  $line1 = '決まりの点検: 点検できない（この会話の記録を特定できない）'
  Write-CheckLog ([ordered]@{ at = (Get-Date).ToString('o'); status = 'unknown'; method = $method; thread_env = [bool]$env:CODEX_THREAD_ID; home_env = [bool]$env:CODEX_HOME; cwd = (Get-Location).Path })
  if ($Json) { [ordered]@{ status = 'unknown'; line = $line1 } | ConvertTo-Json -Compress } else { $line1 }
  exit 3
}

# ---- 記録を読む（1 回目: 最後の要約の位置と作業フォルダ。2 回目: 最後の要約より後だけを数える）
$headRx = [regex]::new('^\{"timestamp":"(?<at>[^"]+)",(?:"ordinal":\d+,)?"type":"([a-z_]+)","payload":\{(?:"type":"([a-z_]+)")?', $rxo)
$cwdRx = [regex]::new('"cwd":"((?:[^"\\]|\\.)*)"', $rxo)
$cleanRx = [regex]::new('[\\"]', $rxo)
$splitRx = [regex]::new('[ \t]*\r?\n[ \t]*', $rxo)
$readRx = [regex]::new('(?im)(?<![\w.\-\\/$])(?:Get-Content|gc|cat|type)[ \t]+(?<args>[^\r\n|;]*)(?<term>\|?)', $rxo)
$partialRx = [regex]::new('(?i)-(TotalCount|Tail|First|Head|ReadCount|Wait|Skip|Last)\b', $rxo)
$pathRx = [regex]::new('''(?<p>[^'']+?\.md)''|"(?<p>[^"]+?\.md)"|(?<p>[^\s,''"`()]+\.md)(?![\w.])', $rxo -bor [Text.RegularExpressions.RegexOptions]::IgnoreCase)
$workdirRx = [regex]::new('workdir"?\s*:\s*["''`](?<w>[^"''`]+)["''`]', $rxo)
$joinRx = [regex]::new('"\s*,\s*"|`\s*,\s*`', $rxo)
$cutRx = [regex]::new('Warning: truncated output \(original token count: \d+\)|…\d+ tokens truncated…', $rxo)

$lines = [Collections.Generic.List[string]]::new()
$fs = [IO.FileStream]::new($Rollout, [IO.FileMode]::Open, [IO.FileAccess]::Read, $share)
try {
  $reader = [IO.StreamReader]::new($fs, $utf8, $false, 1048576)
  while ($null -ne ($l = $reader.ReadLine())) { $lines.Add($l) }
} finally { $fs.Dispose() }

$script:cwd = $null
$compactions = 0; $lastCompact = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
  $l = $lines[$i]
  # 行の先頭 160 文字だけで種類を見る（要約の行は数十万文字ある）
  $head = if ($l.Length -gt 160) { $l.Substring(0, 160) } else { $l }
  if ($head.Contains('"type":"compacted"')) { $compactions++; $lastCompact = $i }
  elseif ($head.Contains('"type":"session_meta"') -or $head.Contains('"type":"turn_context"')) {
    $mc = $cwdRx.Match($l)
    if ($mc.Success) { try { $script:cwd = (('"' + $mc.Groups[1].Value + '"') | ConvertFrom-Json) } catch { } }
  }
}

$seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
$cands = [Collections.Generic.Dictionary[string, bool]]::new([StringComparer]::OrdinalIgnoreCase)   # 資料の場所 → 読み取りが切られたか
$readAt = [Collections.Generic.Dictionary[string, string]]::new([StringComparer]::OrdinalIgnoreCase)  # 資料の場所 → 最後に丸ごと読もうとした時刻
$pending = [Collections.Generic.Dictionary[string, object]]::new()                                    # 呼び出しの番号 → その呼び出しが丸ごと読もうとした資料
$openReads = [Collections.Generic.List[string]]::new()                                                # 次の呼び出し結果が出るまでに実行された、丸ごとの読み取り
$nCalls = 0; $nOuts = 0; $nCutOuts = 0

function Add-Lines([string]$v) {
  $c = $cleanRx.Replace($v, '').Trim()
  if ($c.Length -eq 0) { return }
  $seen.UnionWith([string[]]$splitRx.Split($c))
}
function Add-Seen([string]$s) {
  if ([string]::IsNullOrEmpty($s) -or $s.Length -lt 15) { return }
  Add-Lines $s
  if ($s.IndexOf('\n', [StringComparison]::Ordinal) -ge 0) { Add-Lines ($s.Replace('\r\n', "`n").Replace('\n', "`n").Replace('\t', "`t")) }
}
function Get-Strings([Text.Json.JsonElement]$e, [Collections.Generic.List[string]]$acc) {
  switch ($e.ValueKind) {
    'String' { $s0 = $e.GetString(); if (-not $s0.StartsWith('data:', [StringComparison]::Ordinal)) { $acc.Add($s0) } }   # 画像（data:image/…）は数えない
    'Array' { foreach ($x in $e.EnumerateArray()) { Get-Strings $x $acc } }
    'Object' { foreach ($x in $e.EnumerateObject()) { Get-Strings $x.Value $acc } }
  }
}
function Add-SeenDeep([string]$s) {
  # 出力が JSON の文字列（{"chunk_id":…,"output":"…"} など）なら、中の文字列をほどいて数える
  $i = 0
  while ($i -lt $s.Length -and [char]::IsWhiteSpace($s[$i])) { $i++ }
  if ($i -lt $s.Length -and ($s[$i] -eq '{' -or $s[$i] -eq '[')) {
    try {
      $d = [Text.Json.JsonDocument]::Parse($s)
      try {
        $inner = [Collections.Generic.List[string]]::new()
        Get-Strings $d.RootElement $inner
        foreach ($x in $inner) { Add-Seen $x }
        return
      } finally { $d.Dispose() }
    } catch { }
  }
  # JSON として読めない出力（途中で切られた JSON を含む）は、そのままの行で数える
  Add-Seen $s
}
function Convert-Js([string]$js) {
  $p = [string][char]1
  $u = $js.Replace('\\', $p).Replace('\n', "`n").Replace('\r', '').Replace('\t', ' ').Replace('\"', '"').Replace("\'", "'").Replace('\`', '`')
  return $u.Replace($p, '\')
}
function Find-WholeReads([string]$cmdText, [string]$workdir, [Collections.Generic.List[string]]$found) {
  # 丸ごとの読み取りだけを拾う。パイプでつないだ読み・先頭や一部だけの読みは拾わない
  $text = $joinRx.Replace($cmdText, "`n")
  $base = if ($workdir) { $workdir } else { $script:cwd }
  foreach ($m in $readRx.Matches($text)) {
    if ($m.Groups['term'].Value -eq '|') { continue }
    $a = $m.Groups['args'].Value
    if ($partialRx.IsMatch($a)) { continue }
    foreach ($pm in $pathRx.Matches($a)) {
      $p = $pm.Groups['p'].Value
      if ($p -match '[*?${}<>]') { continue }
      $p = $p.Replace('/', '\')
      try {
        if ($p.StartsWith('~')) { $p = Join-Path $env:USERPROFILE $p.Substring(1).TrimStart('\') }
        elseif (-not [IO.Path]::IsPathRooted($p)) { if (-not $base) { continue }; $p = [IO.Path]::Combine($base, $p) }
        $full = [IO.Path]::GetFullPath($p)
        if (-not $cands.ContainsKey($full)) { $cands[$full] = $false }
        $readAt[$full] = $script:at
        $found.Add($full)
      } catch { }
    }
  }
}

for ($i = $lastCompact + 1; $i -lt $lines.Count; $i++) {
  $line = $lines[$i]
  # 種類は行の先頭 200 文字だけで見る（画像を含む行は 1 行が数百万文字ある）
  $m = $headRx.Match($(if ($line.Length -gt 200) { $line.Substring(0, 200) } else { $line }))
  if (-not $m.Success) { continue }
  $script:at = $m.Groups['at'].Value
  $t = $m.Groups[1].Value
  if ($t -eq 'event_msg') {
    # 実際に実行されたコマンド（モデルが JavaScript で組み立てたコマンドは、ここにしか実物が無い）
    if ($m.Groups[2].Value -eq 'item_completed' -and $line.Contains('"type":"CommandExecution"') -and $line.Contains('.md')) {
      $d = [Text.Json.JsonDocument]::Parse($line)
      try {
        $item = $d.RootElement.GetProperty('payload').GetProperty('item')
        $cmdEl = [Text.Json.JsonElement]::new(); $cw = [Text.Json.JsonElement]::new()
        if ($item.TryGetProperty('command', [ref]$cmdEl)) {
          $cmdText = if ($cmdEl.ValueKind -eq 'Array' -and $cmdEl.GetArrayLength() -gt 0) { $cmdEl[$cmdEl.GetArrayLength() - 1].GetString() } elseif ($cmdEl.ValueKind -eq 'String') { $cmdEl.GetString() } else { $null }
          $base = $null
          if ($item.TryGetProperty('cwd', [ref]$cw) -and $cw.ValueKind -eq 'String') { try { $base = ([Uri]$cw.GetString()).LocalPath } catch { $base = $cw.GetString() } }
          if ($cmdText) { Find-WholeReads $cmdText $base $openReads }
        }
      } finally { $d.Dispose() }
    }
    continue
  }
  if ($t -ne 'response_item') { continue }
  $k = $m.Groups[2].Value
  if ($k -eq 'custom_tool_call_output' -or $k -eq 'function_call_output') {
    $nOuts++
    $d = [Text.Json.JsonDocument]::Parse($line)
    try {
      $pl = $d.RootElement.GetProperty('payload')
      $o = [Text.Json.JsonElement]::new()
      if ($pl.TryGetProperty('output', [ref]$o)) {
        $acc = [Collections.Generic.List[string]]::new()
        Get-Strings $o $acc
        $cut = $false
        foreach ($s in $acc) { Add-SeenDeep $s; if (-not $cut -and $cutRx.IsMatch($s)) { $cut = $true } }
        if ($cut) {
          $nCutOuts++
          $cid = [Text.Json.JsonElement]::new()
          if ($pl.TryGetProperty('call_id', [ref]$cid) -and $cid.ValueKind -eq 'String' -and $pending.ContainsKey($cid.GetString())) {
            foreach ($p in $pending[$cid.GetString()]) { $cands[$p] = $true }
          }
          # この結果が出るまでに実行された読み取りは、この結果の中で切られた
          foreach ($p in $openReads) { $cands[$p] = $true }
        }
        $openReads.Clear()
      }
    } finally { $d.Dispose() }
  } elseif ($k -eq 'custom_tool_call' -or $k -eq 'function_call') {
    $nCalls++
    $d = [Text.Json.JsonDocument]::Parse($line)
    try {
      $pl = $d.RootElement.GetProperty('payload')
      $found = [Collections.Generic.List[string]]::new()
      $v = [Text.Json.JsonElement]::new()
      if ($pl.TryGetProperty('input', [ref]$v) -and $v.ValueKind -eq 'String') {
        # コードモード: JavaScript の中にコマンドが文字列で入っている
        $js = Convert-Js $v.GetString()
        Add-Seen $js
        $wm = $workdirRx.Match($js)
        Find-WholeReads $js $(if ($wm.Success) { $wm.Groups['w'].Value } else { $null }) $found
      } elseif ($pl.TryGetProperty('arguments', [ref]$v) -and $v.ValueKind -eq 'String') {
        $argText = $v.GetString()
        Add-Seen $argText
        try {
          $ad = [Text.Json.JsonDocument]::Parse($argText)
          try {
            $wd = $null; $w = [Text.Json.JsonElement]::new()
            if ($ad.RootElement.ValueKind -eq 'Object' -and $ad.RootElement.TryGetProperty('workdir', [ref]$w) -and $w.ValueKind -eq 'String') { $wd = $w.GetString() }
            $acc = [Collections.Generic.List[string]]::new()
            Get-Strings $ad.RootElement $acc
            foreach ($s in $acc) { Add-Seen $s; Find-WholeReads $s $wd $found }
          } finally { $ad.Dispose() }
        } catch { }
      }
      if ($found.Count -gt 0) {
        $cid = [Text.Json.JsonElement]::new()
        if ($pl.TryGetProperty('call_id', [ref]$cid) -and $cid.ValueKind -eq 'String') { $pending[$cid.GetString()] = $found }
      }
    } finally { $d.Dispose() }
  }
}

# ---- 届いた割合を数える
function Get-Reach([string]$file) {
  $total = 0; $hit = 0
  foreach ($l in [IO.File]::ReadLines($file, $utf8)) {
    $x = $l.Trim()
    if ($x.Length -lt 15) { continue }
    $x = $cleanRx.Replace($x, '').Trim()
    if ($x.Length -eq 0) { continue }
    $total++
    if ($seen.Contains($x)) { $hit++ }
  }
  if ($total -eq 0) { return $null }
  return [pscustomobject]@{ file = $file; name = [IO.Path]::GetFileName($file); total = $total; hit = $hit; pct = [int][math]::Floor(100 * $hit / $total); bytes = (Get-Item -LiteralPath $file).Length; cut = $false }
}
$ruleFiles = @((Get-Content -LiteralPath $List -Raw -Encoding UTF8 | ConvertFrom-Json).files)
$ruleSet = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
foreach ($f in $ruleFiles) { [void]$ruleSet.Add([IO.Path]::GetFullPath($f)) }
# 一覧のファイルは、つなぎ（リンク）の別の道からも読まれる。名前と大きさが同じなら同じファイルとして資料から外す
$ruleKeys = @{}; foreach ($f in $ruleFiles) { if (Test-Path -LiteralPath $f) { $ruleKeys[([IO.Path]::GetFileName($f) + '|' + (Get-Item -LiteralPath $f).Length)] = $true } }

$rules = @(foreach ($f in $ruleFiles) { if (Test-Path -LiteralPath $f) { Get-Reach $f } })
$docs = @(foreach ($f in @($cands.Keys)) {
    if ($ruleSet.Contains($f)) { continue }
    if (-not (Test-Path -LiteralPath $f -PathType Leaf)) { continue }
    if ($ruleKeys.ContainsKey(([IO.Path]::GetFileName($f) + '|' + (Get-Item -LiteralPath $f).Length))) { continue }
    $r = Get-Reach $f
    if ($r) { $r.cut = $cands[$f]; $r }
  })
$rulesMissing = @($rules | Where-Object { $_.pct -lt $Threshold })
$docsMissing = @($docs | Where-Object { $_.cut -and $_.pct -lt $Threshold } | Sort-Object pct)
$docsLowUncut = @($docs | Where-Object { -not $_.cut -and $_.pct -lt $Threshold })
# 切られてはいないのに、中身が一部しか渡っていない資料（プログラムの中で受け取り、選んだ行だけを出した読み方）。
# 読んだあとに書き換わったファイルは、いまの中身と比べられないので数えない
$docsPartial = @($docsLowUncut | Where-Object {
    $w = [DateTimeOffset]::MinValue
    [DateTimeOffset]::TryParse($readAt[$_.file], [Globalization.CultureInfo]::InvariantCulture, 'AssumeUniversal', [ref]$w) -and (Get-Item -LiteralPath $_.file).LastWriteTimeUtc -le $w.UtcDateTime
  } | Sort-Object pct)
$ok = ($rulesMissing.Count -eq 0 -and $docsMissing.Count -eq 0)

$parts = [Collections.Generic.List[string]]::new()
if ($rulesMissing.Count -eq 0) { $parts.Add("決まり $($rules.Count) 本とも届いている") }
else {
  $parts.Add("決まり $($rules.Count) 本のうち $($rulesMissing.Count) 本が欠けている")
  if ($compactions -gt 0) { $parts.Add('会話の要約のあと読み直していない') }
}
if ($docsMissing.Count -gt 0) { $parts.Add("読み取りが切られて欠けたままの資料 $($docsMissing.Count) 本") }
if ($docsPartial.Count -gt 0) { $parts.Add("資料 $($docs.Count) 本のうち $($docsPartial.Count) 本は一部だけ") }
elseif ($docsMissing.Count -eq 0) { $parts.Add("丸ごと読んだ資料 $($docs.Count) 本に欠けなし") }
$line1 = '決まりの点検: ' + $(if ($ok) { '異常なし' } else { '異常あり' }) + '（' + ($parts -join '・') + '）'

$sw.Stop()
$result = [ordered]@{
  status = $(if ($ok) { 'ok' } else { 'anomaly' }); line = $line1; method = $method
  rollout = [IO.Path]::GetFileName($Rollout); compactions = $compactions; calls = $nCalls; outputs = $nOuts; cut_outputs = $nCutOuts
  rules = @($rules | ForEach-Object { [ordered]@{ name = $_.name; pct = $_.pct } })
  docs = $docs.Count
  docs_missing = @($docsMissing | ForEach-Object { [ordered]@{ file = $_.file; pct = $_.pct } })
  docs_partial = @($docsPartial | ForEach-Object { [ordered]@{ file = $_.file; pct = $_.pct } })
  docs_low_uncut = @($docsLowUncut | ForEach-Object { [ordered]@{ file = $_.file; pct = $_.pct } })
  ms = [int]$sw.ElapsedMilliseconds
}
Write-CheckLog ([ordered]@{ at = (Get-Date).ToString('o'); thread_env = [bool]$env:CODEX_THREAD_ID; home_env = [bool]$env:CODEX_HOME; cwd = (Get-Location).Path; result = $result })
if ($Json) { $result | ConvertTo-Json -Compress -Depth 6; exit $(if ($ok) { 0 } else { 2 }) }

$line1
if ($docsPartial.Count -gt 0) {
  '一部だけ渡った資料: ' + (($docsPartial | Select-Object -First 8 | ForEach-Object { "$($_.file) $($_.pct)%" }) -join '、')
  '必要な所だけを選んで読む依頼なら、このままでよい。全部読む依頼なら、中身をそのまま出力して読み直し、もう一度この点検を実行して、1 行目を報告に貼る。'
}
if (-not $ok) {
  if ($rulesMissing.Count -gt 0) {
    '欠けている決まり: ' + (($rulesMissing | ForEach-Object { "$($_.name) $($_.pct)%" }) -join '、')
    "直す: & '$([Management.Automation.Language.CodeGeneration]::EscapeSingleQuotedStringContent($rulesTool))' を実行する（受け取り 1 が出るまで）"
  }
  if ($docsMissing.Count -gt 0) {
    '欠けたままの資料: ' + (($docsMissing | Select-Object -First 8 | ForEach-Object { "$($_.file) $($_.pct)%" }) -join '、')
    '読み直すときは、読んだ中身をそのまま出力する。プログラムの中で集計・要約・検索した結果だけを出しても、中身が届いたことにはならない。'
    # 1 回の出力の上限は、付けなくても 10,000 トークン（バイト数 ÷ 4）。それより大きい資料は、分けて読むしかない
    $small = @($docsMissing | Where-Object { $_.bytes / 4 * 1.25 + 300 -le 9000 })
    $large = @($docsMissing | Where-Object { $_.bytes / 4 * 1.25 + 300 -gt 9000 })
    if ($small.Count -gt 0) {
      $need = [int]([math]::Ceiling((($small | Measure-Object bytes -Maximum).Maximum / 4 * 1.25 + 300) / 100) * 100)
      "直す: 資料を 1 本ずつ読み直す（ほかのコマンドと 1 回にまとめない。max_output_tokens は $need 以上にするか付けない）"
    }
    foreach ($g in $large) {
      $n = @([IO.File]::ReadLines($g.file, $utf8)).Count
      $step = [math]::Max(20, [int][math]::Floor($n * 6000 * 4 / [math]::Max(1, $g.bytes)))
      # 資料の名前はリポジトリの中身しだいで決まる。そのまま引用符の中に入れると、名前に引用符を仕込んだファイルで
      # 「案内されたコマンド」の中身を書き換えられるので、PowerShell の引用符（’ などの別の形も含む）を重ねてから入れる
      $quoted = [Management.Automation.Language.CodeGeneration]::EscapeSingleQuotedStringContent($g.file)
      "直す: $($g.name) は 1 回では入らない大きさ（全 $n 行）。$step 行ずつに分けて、最後まで読む: Get-Content -LiteralPath '$quoted' | Select-Object -Skip 0 -First $step（-Skip を $step ずつ増やす。1 回ごとに別のコマンドで、max_output_tokens は付けない）"
    }
  }
  '直したら、もう一度この点検を実行して、1 行目を報告に貼る'
  exit 2
}
exit 0
```

</details>

## 過去の記録に当てた結果

`-Rollout` で記録を名指しすれば、過去のセッションも点検できます。手元の 126 本（11月25日〜12月3日。道具を試した回も含みます）に当てました。

| 見たもの | 結果 |
|---|---|
| 決まりが欠けていた記録 | 126 本のうち 118 本 |
| 会話の要約が入った記録 | 42 本。42 本とも、最後の要約のあとに決まりが残っていない |
| 12月2日・3日の 62 本で、丸ごと読もうとした資料 | 271 本 |
| そのうち、切られて欠けたままの資料 | 162 本（39 本の記録にありました） |
| 点検にかかった時間 | 中央値 0.2 秒、最大 2.4 秒（42MB の記録で約 2 秒） |

決まりは、今の版と照らしています。古い記録では、あとから書き足した行のぶん、届いた割合が低く出ます。資料を直近の 2 日に絞ったのも、同じ理由です。

## 会話の要約のあとは、読み取り結果が残りません

前回「まだ分かっていないこと」に書いた点です。

rollout の `compacted` の行には、要約のあとに使われる履歴（`replacement_history`）が入っています。要約のある記録の 1 本で、中身の種類を数えました。

```text
additional_tools/developer=1  compaction=1  message/developer=4  message/user=5
```

developer と user のメッセージ、それに要約そのものです。道具の呼び出し結果は、1 つもありません。記録 3 本で見て、3 本とも同じでした。

`AGENTS.md` に書いた入口の文面は、3 本とも残っていました。モデルが道具で読みに行った決まりは、残りません。セッションの最初に 100% 届けても、要約が 1 回入れば 0% に戻ります。

`rules-check.ps1` は、最後の要約より後だけを数えます。要約のあとに読み直していなければ、1 行目はこうなります。

```text
決まりの点検: 異常あり（決まり 4 本のうち 4 本が欠けている・会話の要約のあと読み直していない・丸ごと読んだ資料 0 本に欠けなし）
```

入口の文面は要約のあとも残るので、「最後の返答の直前に点検を実行する」という指示は生きています。ただ、要約が入ったセッションを実際に動かして、モデルがそこから読み直すかは、まだ試していません。

## モデルは、上限を小さく付けています

資料が欠ける背景です。Astra のセッション 120 本で、モデルが `exec_command` に付けた `max_output_tokens` を数えました。

| 数えたもの | 数 |
|---|---|
| `exec_command` を呼んだ code mode のセル | 9,826 |
| そのうち、上限の指定があるセル | 7,915 |
| 上限の指定（1 つのセルに複数あります） | 9,527 |
| そのうち 2,000 未満 | 8,166（86%） |
| そのうち 1,000 以下 | 6,668（70%） |

多かった値は、上から 350・500・400・300・450 です。8KB のファイルは約 2,000 トークンなので、2,000 未満の上限では入りません。

道具が毎回の出力の最後に「要る上限」を書いているのは、このためです。

## 作っていて直した所

- PowerShell は、変数名の大文字と小文字を区別しません。関数の引数 `$Total` と、中で使った `$total` が同じ変数になり、ページの見出しが「決まり 1/11888」になりました（11,888 はバイト数です）
- 記録には、1 行が数百万文字の行があります。画像が base64 で入っている行です。行の種類を見る正規表現を行全体に掛けていて、1 本に 5〜7 秒かかりました。先頭の 200 文字だけで種類を見て、`data:` で始まる文字列は数えない形にしました
- モデルが JavaScript で組み立てたコマンド（ファイル名の配列からコマンドの文字列を作る形）は、呼び出しの文面からは読み取れません。実走で「丸ごと読んだ資料 0 本」と出て気づき、実際に実行されたコマンドの行（`CommandExecution`）から拾うようにしました
- 点検が案内する読み直しのコマンドには、資料のパスが入ります。ファイル名に引用符を仕込まれると、案内したコマンドの中身を書き換えられます。あとからの見直しで見つかり、`[Management.Automation.Language.CodeGeneration]::EscapeSingleQuotedStringContent()` で引用符を重ねてから入れる形に直しました。AI に実行させるコマンドを道具が組み立てるときは、ここが入口になります

## まだ確かめていないこと

- 試したのは、3 分以内で終わる短い仕事（`codex exec`）だけです。長い仕事と、対話のセッションでは見ていません
- 会話の要約が入ったあと、モデルが点検に従って読み直すか
- モデルが道具を実行しない回。受け取りの控えが残らないことと、返答の最後の 1 行が無いことで気づく前提です
- 資料として数えるのは、`Get-Content`・`cat`・`type` で丸ごと読もうとした `.md` だけです。ほかの拡張子や、別の読み方は数えていません
- effort が high の設定での点検は、2 回だけです
- Windows と PowerShell 7 以外の環境

## あわせて読みたい

- [Devinを個人開発に使おうとしたら、AIの決まりを全部見直すことになった。まだ途中です](https://qiita.com/ishizakahiroshi/items/cee2a8ea2be18f2ccee3)（`AGENTS.md` に本文を置かず、読みに行かせる形にしている理由は、この回に書いています）

## おわりに

「読みましたか」と聞くかわりに、モデルが知りようのない番号を返させる。「読み直しました」という報告のかわりに、モデルに渡った出力を数える。やったことは、この 2 つです。

AI を責める前に、渡した物を数える。前回そう書きました。数える役は、道具に持たせられました。

---

※ ヘッダー画像とインフォグラフィックの絵は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
