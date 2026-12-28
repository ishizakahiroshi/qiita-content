---
title: 一覧を開いていないのに毎分7回。Cloudflare Durable ObjectsのSQLiteで読み過ぎを調べる方法
tags:
  - CloudflareWorkers
  - DurableObjects
  - SQLite
  - Python
  - 個人開発
private: false
updated_at: '2026-12-28T14:23:23+09:00'
id: 4a473870bf197dc82b22
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

先に、結論を3行で書きます。

- 仕事の一覧を閉じていても、7案件分の照会が毎分走っていました。
- 自動受信は残し、一覧は開いたときに取りに行くようにしました。
- 手元で同じ7案件をもう一度読むと、変更がない場合は合計3,668行から28行に減りました。

![一覧の表示と自動受信を分け、変更のない再取得を軽くする](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-28_idle-polling_infographic.png)

・[ショート動画（YouTube）](https://youtu.be/HY5q699tXVA)

## 0件の一覧を出すのに何行読むか

個人開発のアプリで、依頼を1件読み出そうとしたら HTTP 500 が返ってきました。ログに残っていたのは、SQLiteの読み取りが1日分の上限に達したというエラーです。

怪しかったのは、ほとんど開いていない仕事の一覧です。まず、仕事が1件もないプロジェクトの検索を試しました。結果が0件のときに何を読んでいるかが、これだとよく分かります。

次のコードを `check.py` に保存し、`python check.py` で実行できます。Pythonの標準ライブラリだけで動きます。データはメモリ上に作ります。

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE task(project TEXT, title TEXT)")
db.execute("CREATE INDEX by_project ON task(project)")
db.executemany(
    "INSERT INTO task VALUES (?, ?)",
    [(f"p{i % 10}", f"task {i}") for i in range(400)],
)

sql = "SELECT title FROM task WHERE "
for project in ("missing", "p3"):
    for where, args in [
        ("? = '' OR project = ?", (project, project)),
        ("project = ?", (project,)),
    ]:
        plan = db.execute("EXPLAIN QUERY PLAN " + sql + where, args)
        rows = db.execute(sql + where, args).fetchall()
        print(project, len(rows), plan.fetchone()[3])
```

手元の SQLite 3.50.4 での実行結果です。

```text
missing 0 SCAN task
missing 0 SEARCH task USING INDEX by_project (project=?)
p3 40 SCAN task
p3 40 SEARCH task USING INDEX by_project (project=?)
```

上の2行は、どちらも該当する仕事が0件です。ところが、空文字なら全件を返す条件を `OR` で足すと、索引があっても `SCAN task` になりました。案件を指定するSQLを分けた方は、索引で該当箇所を探す `SEARCH` です。

この例では、案件を指定したときだけ `WHERE project = ?` を付けます。全件を見てよいかの確認は別に必要です。指定が抜けたときに、うっかり全件を返したくはありません。

## Durable Objectsで実際の行数を取る

実行計画はデータやSQLiteのバージョンでも変わります。そこで、本来知りたかった行数は [CloudflareのSQLiteストレージAPI](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) の `rowsRead` で確かめました。

先ほどと同じ表がある場合、Durable Object のメソッド内で、引数の `project` を使ってこう書けます。

```ts
const cursor = this.ctx.storage.sql.exec(
  "SELECT title FROM task WHERE project = ?",
  project,
)
const tasks = cursor.toArray()
console.log({ returned: tasks.length, rowsRead: cursor.rowsRead })
```

`toArray()` で結果を取り出した後に数えます。既存の処理でカーソルを順に読んでいるなら、読み終えたところで記録できます。計測用に同じSQLをもう一度実行すると、その分も読んでしまいます。

一覧の表示に複数のSQLが要るなら、1回の表示に使った分を足します。次に、一覧を閉じたまま、取得処理が何回呼ばれるかを数えます。

## 毎分7回は、一日に直すと10,080回

自分のアプリには、入口に件数を表示するため、60秒ごとに7案件を1件ずつ照会する処理がありました。アプリの画面を出しておけば、一覧を閉じていても動きます。

![毎分7回の照会が24時間続き、1回500行読むと仮定した場合の試算](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-28_idle-polling_fig1.png)

1回500行と仮定すると、1日で5,040,000行です。[Durable ObjectsのSQLiteの無料枠](https://developers.cloudflare.com/durable-objects/platform/pricing/)は1日500万行です。実際の通信ごとの内訳は取れていないので、この定期取得だけで上限に達したかは分かりません。

## 同じ一覧を2回開く

サーバー側では、案件を指定するSQLを分けました。閲覧できる範囲とデータの変更を確認し、前の結果を使えるときは一覧を作り直さないようにしました。

ここからは実際のアプリを手元で動かした結果です。仕事400件と履歴2,800件を用意し、7案件を同じ順に2巡しました。

![手元の7案件の比較。旧版の2巡目は3,668行、新版は初回1,154行、2巡目28行、再起動後1,155行](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-28_idle-polling_fig2.png)

変更がない2巡目は3,668行から28行に減りました。1件編集したら1,155行です。更新した仕事がちゃんと見えるかも一緒に確かめました。

PC側では、件数の表示を外しました。一覧は開いたときに取得します。仕事が届いたことは引き続き自動で受け取れます。

最後に、一覧を一度も開かずにテストの時計を24時間進めました。ここで定期取得が0回。続けて一覧を開くと、7案件分の取得処理が1回起動しました。

この最後のテストだけなら、SQLを1行も追わずに、閉じている一覧が毎分動くことに気付けます。

## あわせて読みたい

- [ポーリングを残したまま秒速化。Cloudflare Workers + Durable Objects に、認証を壊さず WebSocket 通知を足した話](https://qiita.com/ishizakahiroshi/items/3c43f4319cbfd1fe2e0f)（仕事が届いたことに早く気付くために通知を足したときの記録です）

内部の仕組みや、ここに至るまでの経緯は、個人サイトの記事に書きました。

[詳細を読む（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-28_cloudflare-sqlite-idle-polling/#detail)

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
