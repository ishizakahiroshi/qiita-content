---
title: 「ブラウザのデバッグを開始しました」の帯が、ショートカットを直しても戻ってくる原因と対策【Windows・Chrome】
tags:
  - ClaudeCode
  - Chrome
  - Windows
  - PowerShell
  - トラブルシューティング
private: false
updated_at: '2026-12-01T16:52:20+09:00'
id: 7bc14f727e097c5bfe86
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

![ヒーロー](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/01_2026-12-01_chrome-debugger-banner-recurrence_hero.png)

先に、結論を3行で書きます。

- Chrome の起動オプション `--silent-debugger-extension-api` は、最初に立ち上がった Chrome にしか効きません。あとからオプション付きで起動しても、先に動いている Chrome に窓を頼むだけで、オプションは捨てられます。
- 帯が戻ってきた原因は、Chrome 自身がログイン時の自動起動を、オプションなしで何度も登録し直していたことでした。登録を消しても、設定を切っても、また作られました。
- 入口を 1 つずつ直すのをやめて、ログオン時にオプション付きの Chrome を、画面なしで先に起動するタスクを入れました。あとから来る起動は、全部その Chrome に渡ります。

![インフォグラフィック](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-01_chrome-debugger-banner-recurrence_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-01_chrome-debugger-banner-recurrence/)
- もっと深掘りしたい人は、このまま本文へどうぞ。

12 月 1 日の昼、Claude に Chrome を操作してもらおうとしたら、また帯が出ました。

![実際に出た帯の画面](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-01_chrome-debugger-banner-recurrence_source.png)

正直、またか、でした。この帯を消す方法は、ちょうど 1 か月前に記事にしています。そのあと 11 月だけで 4 回、直したはずの帯が戻ってきて、今回で 5 回目です。

この話には前があります。前回は、Chrome のショートカットの末尾に `--silent-debugger-extension-api` を足して、帯を消す方法を書きました。

前回の記事: [ChatGPT・Claude の「ブラウザのデバッグを開始しました」の帯を消す方法【Windows・Chrome】](https://note.com/ishizakahiroshi/n/n722d87ec2415)

その記事の最後に、こう書いていました。「ショートカット以外からの起動には、この設定が引き継がれない場合があります」。1 か月かけて分かったのは、この注意書きの 1 行のほうが本題だった、ということです。

## まず、いま動いている Chrome にオプションが効いているかを見る

Chrome のアドレス欄に `chrome://version` と入れて、「コマンドライン」の行に `--silent-debugger-extension-api` があるかを見ます。無ければ、どのショートカットに足していても、いまの Chrome には効いていません。

PowerShell なら、動いている Chrome の本体の起動オプションを一覧できます。

```powershell
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
  Where-Object { $_.CommandLine -notmatch '--type=' } |
  Select-Object ProcessId, CreationDate, CommandLine
```

`--type=` が付いているのは、タブや拡張機能を受け持つ子のプロセスなので外します。残った行が Chrome の本体です。

今回ここに出たのは、オプションが何も付いていない `chrome.exe` でした。起動したのは前の日の朝、サインイン時に起動するほかのアプリと同じころです。ショートカットはちゃんと直してあったのに。

## Chrome は、最初に立ち上がった 1 つしか使わない

ここが一番大事な仕組みで、知らないままハマっていました。

Chrome は、同じユーザーデータ（プロファイルの置き場）に対して、本体を 1 つしか動かしません。2 回目に `chrome.exe` を起動しても新しい Chrome は立ち上がらず、すでに動いている本体に「窓を 1 つ開いて」と頼んで終わります。このとき、2 回目に付けた起動オプションは使われません。

プロファイルも同じです。仕事用・AI 用・管理用とプロファイルを分けていても、全部が 1 つの本体の中の窓です。オプションが効くかどうかは、その日最初に本体を起こしたのが誰か、だけで決まります。

![入口はいくつあっても、最初の 1 つの本体に集まる図](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-01_chrome-debugger-banner-recurrence_fig1.png)

上の図のとおり、入口が 5 つあっても、使われる本体は最初に起動した 1 つだけです。オプションが付いていない入口が 1 つでも先に走れば、その日は帯が出ます。

たとえるなら、朝いちばんに店の鍵を開けた人が、その日の店の決まりを決めるようなものです。あとから来た人がどんな札を持ってきても、店はもう開いています。

## 最初に起こしていたのは、Chrome 自身だった

では、毎朝いちばんに本体を起こしていたのは誰か。調べたら、Chrome 自身でした。

Windows のサインイン時に起動するアプリの登録（レジストリの `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`）に、Chrome が `GoogleChromeAutoLaunch_xxxxxxxx` という名前の値を置いていました。中身は `chrome.exe --no-startup-window` など。画面を出さずに裏で起動しておくためのもので、帯を消すオプションは付いていません。

ここからが長かった。やったことを並べると、こうなります。

![1 か月で 5 回、直しては戻った流れ](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-01_chrome-debugger-banner-recurrence_fig2.png)

並べてみると、直す場所を変えては戻される、の繰り返しでした。文字にすると次のとおりです。

- 11 月 18 日: 自動起動の値の末尾にオプションを足した。Chrome を全部終了して起動し直したら、帯は消えた
- 11 月 19 日: また出た。動いている Chrome にオプションが無い。自動起動の値に、もう一度足した
- 11 月 21 日: また出た。足したオプションが消えていた。Chrome が値を書き直していた。そこで、Chrome の設定ファイル（`Local State`）の中にある、設定画面には出てこない「ログイン時に起動する」設定（`launch_on_login`）を切り、自動起動の値も消した。ついでに、リンクを踏んで Chrome が起動するときの関連付けにも、オプションを足した
- 11 月 22 日: また出た。消したはずの自動起動の値が、作り直されていた。`launch_on_login` は切ったままなのに
- 12 月 1 日: また出た（今回）

アプリが自分で書き戻す値は、こちらが書き換えても次の日には戻っている。5 回やって、やっと腹に落ちました。

もう 1 つ、分からないことが残っています。11 月 21 日・22 日と今回に動いていた Chrome は、自動起動の値のオプションではなく、オプションが何も無い `chrome.exe` として起動していました。何がそれを起こしたのかは、親のプロセスがもう終わっていて追えませんでした。Windows の「再起動できるアプリを保存して、サインイン時に再起動する」設定も、有効にはなっていませんでした。

起動元は 1 つではない。しかも、全部は分からない。

## 入口を直すのをやめて、最初の 1 つを先に取る

ここで方針を変えました。入口（ショートカット・自動起動・リンク）を 1 つずつ直しても、知らない入口が 1 つ残っていれば負けます。

それなら、サインインした直後に、オプション付きの Chrome をこちらが先に起動してしまえばいい。Chrome は最初の 1 つしか使わないので、あとから来る起動は、自動起動でも、オプションなしの `chrome.exe` でも、全部その Chrome に渡されます。困らされていた仕組みを、そのまま使う形です。

やることは 3 つにしました。

1. 既定のユーザーデータの Chrome が動いていなければ、`--silent-debugger-extension-api --no-startup-window` で起動する。画面は出さない。Chrome 自身の自動起動と同じ動きで、オプションが付くところだけ違う
2. 先を越されて、オプションなしの自動起動（画面なし）が動いていたら、それを終了して起動し直す
3. 画面のある Chrome には触らない。起動時刻と親プロセスをログに残して終わる

3 つ目は、作業中の窓を勝手に閉じないための線引きです。親プロセスを残すのは、追えなかった起動元を、次こそ捕まえるためです。

中心の部分だけ抜き出すと、こうなります。ログの書き出しは省いています。

```powershell:chrome-flag-guard.ps1（抜粋）
$Flag = '--silent-debugger-extension-api'
$ChromeExe = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe').'(default)'

function Get-ChromeMain {
    # 既定のユーザーデータで動く本体だけ。子プロセスと、別の置き場やヘッドレスで動く Chrome は除く
    @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object {
        $_.CommandLine -and
        $_.CommandLine -notmatch '\s--type=' -and
        $_.CommandLine -notmatch '--user-data-dir=' -and
        $_.CommandLine -notmatch '--headless'
    })
}

if ((Get-ChromeMain).Count -eq 0) {
    Start-Process $ChromeExe -ArgumentList $Flag, '--no-startup-window'
}

$deadline = (Get-Date).AddMinutes(3)
while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    $main = Get-ChromeMain | Select-Object -First 1
    if (-not $main) { continue }
    if ($main.CommandLine -match [regex]::Escape($Flag)) { exit 0 }   # 先に取れた

    $hasWindow = (Get-Process -Id $main.ProcessId).MainWindowHandle -ne [IntPtr]::Zero
    if ($main.CommandLine -match '--no-startup-window' -and -not $hasWindow) {
        # 先を越された、画面なしの自動起動だけを起動し直す
        # （実物は終了を待ってから起動し、起動し直しは 2 回までにしている）
        taskkill /PID $main.ProcessId /T /F | Out-Null
        Start-Sleep -Seconds 2
        Start-Process $ChromeExe -ArgumentList $Flag, '--no-startup-window'
        continue
    }
    exit 2   # 画面のある Chrome には触らない
}
```

`--user-data-dir=` と `--headless` を外しているのは、画像を作るスクリプトや自動テストが動かす Chrome を、いつもの Chrome と取り違えないためです。あれは別の置き場で動く、別の Chrome です。

これを、サインイン時に動くタスクとして登録します。管理者権限は要りませんでした。

```powershell
$user = "$env:USERDOMAIN\$env:USERNAME"
$action = New-ScheduledTaskAction -Execute 'pwsh.exe' `
  -Argument '-NoProfile -WindowStyle Hidden -File "C:\tools\chrome-flag-guard.ps1"'
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'chrome-flag-guard' -Action $action -Trigger $trigger -Principal $principal
```

やめたくなったら `Unregister-ScheduledTask -TaskName 'chrome-flag-guard'` で外せます。このタスクは Chrome の設定を何も変えないので、外せば元どおりです。

## 入口も、数えられる分は数えた

先に取る形にしても、日中に Chrome を全部終了したあとは、また「誰が最初か」の勝負に戻ります。なので、Chrome を起こしうる入口も数えておきました。

- タスクバーとスタートメニューのショートカット: オプションあり（前回の記事で足した分）。ただ、古い「クイック起動」のフォルダに、オプションの無いショートカットが 1 つ残っていたので足した
- リンクを踏んで開く、既定のブラウザの経路: オプションあり（11 月 21 日に足した関連付け）
- プロファイル別のショートカット、Chrome アプリのショートカット: 0 件
- 画像を作るスクリプトのヘッドレスの Chrome: 別の置き場で動く別の Chrome なので、いつもの Chrome には関係しない
- 手元の AI ツール: 実行ファイルの中に、既定のブラウザを通さず `chrome.exe` を直接起動する処理の文字列があった。Chrome が止まっているときにこれが走ると、オプションなしの本体になる（どの場面で使われるかまでは追えていない）

最後の 1 つは塞ぎきれていません。Chrome が日中ずっと裏に残っていれば、どの起動もあとから来る側になるので問題ないはずです。ただ、全部の窓を閉じたあとも画面なしの Chrome が残り続けるかは、まだ試していません。

## 学んだこと

- 起動オプションは、その日最初の 1 回にしか効かない。ショートカットに足したオプションは、その 1 回をショートカットが取れた日だけ効く
- アプリが自分で書き戻す値は、書き換えても恒久策にならない。同じことを 3 回やってから気づいた
- 起動元を全部は突き止められないなら、起動元に頼らない形で塞ぐ。今回は「先に取る」
- 前の記事の最後に書いた注意書きは、次に自分がハマる場所の予告だった

## いま、どこまで確かめたか

- 画面のある Chrome に対して動かすと、終了させずにログだけ残して止まる: 確かめた
- サインイン時に、ほかの起動より先に Chrome を起こせるか: 次のサインインで確かめる
- 先を越されたときの起動し直し: Chrome を閉じたときに確かめる
- 全部の窓を閉じたあとも、画面なしの Chrome が残り続けるか: まだ確かめていない

## おわりに

次にサインインしたら、`chrome://version` のコマンドラインの行を見ます。

帯が出なければ、この話はここで終わりです。出たら、今度はログに親プロセスが残っているはずなので、それを持ってまた書きます。

---

※ ヘッダー画像とインフォグラフィックの絵は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
