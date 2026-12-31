---
title: 【2026年12月末時点】Google Cloud常時無料枠＋未課金Gemini APIで公開Web資料を0円並列取得・構造化抽出する設計と課金ガード
tags:
  - GoogleCloud
  - CloudRun
  - Gemini
  - Python
  - 個人開発
private: false
updated_at: '2026-12-31T16:02:14+09:00'
id: 8e2753e60cde4e0b086c
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

先に、結論を3行で書きます。

- Google Cloudの常時無料枠は米国リージョン（us-west1など）限定で、Geminiの0円利用はVertex AIではなく請求先未紐付けプロジェクトのGemini Developer APIと2プロジェクト分離するのが安全です。
- 無料枠のデータはモデル改善やレビューに使われうるため公開情報と合成データだけに絞り、無料キーは1本だけ、出典URLの機械照合と未確認理由タグ（JST日時分付き）で誤案内を防ぎます。
- 2026年12月末時点の実測では、大学公式サイト45校・638ページ（約157.1MB）を5並列取得・4RPM抽出して取得成功率93.3%（42/45校）、抽出エラー0件、出典捏造0件、GCS消費約198MB（5GB枠の約4%）、課金0円で完走できました。

![記事の要約](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-31_gcp-free-tier-gemini-batch_infographic.png)

> **時点注記（2026年12月31日）**：Google Cloud の無料枠対象リージョンや上限、Gemini API の利用規約と提供モデルは随時変更されます。実際に今回の検証中でも旧モデル（`gemini-2.5-flash`）が新規終了していて 404 を踏みました。実装・再実行の前に、記事末尾の公式リンクで最新条件を確認してください。

## 1. 最初に確認する4つの規約・安全ライン

無料枠を安全に運用するため、着手前に次の 4 点を固定します。

1. **流すのは公開情報と合成テストデータのみ**：[Gemini API 追加利用規約](https://ai.google.dev/gemini-api/terms) の無料枠（Unpaid Services）はモデル改善や人手レビューの対象になり得ます。個人情報、非公開の業務データ、認証情報は絶対に流さず、必要時は有料枠（Paid Tier / Vertex AI）を使います。
2. **無料キーは 1 本だけ（複製ローテーション禁止）**：複数アカウントや複数プロジェクトで無料枠を合算・迂回する構成は取りません。インフラ用 1 プロジェクト＋未課金 Gemini 用 1 プロジェクトの最小構成にし、15 秒間隔（4 RPM）で順次実行します。
3. **取得先サイトのマナーをコードで強制**：リダイレクト先を含めた `robots.txt` 確認、同一ホスト 10 秒以上の待機、並列シャードでの同一ベースドメイン集約、`HTTP 429` の `Retry-After` 尊重、`HTTP 403` の安全保留、連絡先付き `User-Agent` を実装します。
4. **本番へ直結しない**：クラウド出力は必ず未公開候補（`published = false`）に留め、出典 URL 機械照合と人の検収を通してから反映します。

![無料枠を安全に運用するための4つの規約・設計境界線](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-31_gcp-free-tier-gemini-batch_fig-boundaries.png)

上の図のとおり、公開情報への限定、無料キー 1 本運用、取得先サイトのマナー強制、本番非直結の 4 点をコードと手順に固定します。

## 2. 無料枠で課金されないための2プロジェクト構成とCLI設定

東京リージョン（`asia-northeast1`）は [Google Cloud 常時無料枠](https://cloud.google.com/free/docs/free-cloud-features) の対象外、また Vertex AI には Gemini の常時無料枠がありません。そこでインフラを米国 `us-west1` に寄せ、Gemini API キーだけを **請求先未紐付け（`billingEnabled = False`）の別プロジェクト** で発行して Secret Manager へ格納します。

![Google Cloud無料枠と未課金Gemini APIの2プロジェクト構成と4重課金ガード](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-31_gcp-free-tier-gemini-batch_fig-architecture.png)

上の図のとおり、インフラ用プロジェクトと未課金 Gemini 専用プロジェクトを分離し、4 つの課金ガードを先に仕込みます。未課金側の API キーは上限到達時も課金されず `HTTP 429` で停止します。

### 手順①：未課金プロジェクトの請求先が外れていることを確認

```bash
gcloud billing projects describe <my-gemini-free-project> --format="value(billingEnabled)"
# 出力が False であることを確認してから API キーを発行する
```

### 手順②：Artifact Registry を最新1世代だけ残す（0.5GB無料枠の超過防止）

`cleanup-policy.json` を作成して適用します。

```json
[
  { "name": "keep-latest-1", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 1 } },
  { "name": "delete-old", "action": { "type": "Delete" }, "condition": { "tagState": "ANY" } }
]
```

```bash
gcloud artifacts repositories set-cleanup-policies <repo-name> \
  --project="<my-infra-project>" \
  --location="us-west1" \
  --policy="cleanup-policy.json"
```

### 手順③：Cloud Storage に30日自動削除ルールを付ける（5GB無料枠の超過防止）

PDF の Base64 添付を含む中間 JSONL やビルド用アーカイブだけ 30 日で自動削除し、軽量な結果 JSON のみ残します。

```json
{
  "rule": [
    {
      "action": { "type": "Delete" },
      "condition": { "age": 30, "matchesSuffix": ["batch-requests.jsonl", ".tgz"] }
    }
  ]
}
```

```bash
gcloud storage buckets update "gs://<my-us-west1-bucket>" --lifecycle-file="lifecycle.json"
```

### 手順④：Cloud Build の一時バケット統一と月100円の予算アラート

```bash
# マルチリージョンの別バケットが勝手に増えるのを防ぐ
gcloud builds submit \
  --project="<my-infra-project>" \
  --gcs-source-staging-dir="gs://<my-us-west1-bucket>/cloudbuild-source" \
  --config="cloudbuild.yaml" .
```

インフラ用プロジェクトには Billing Budget で月 100 円（50% / 90% / 100% 通知）のアラートを先に作成しておきます。

## 3. 手元で試せる最小ガードコード（URL正規化＋出典照合＋未確認タグ）

実運用で踏んだ「日本語 URL での `urllib` クラッシュ」「未取得 URL の捏造」「根拠なし推測」をまとめて防ぐ最小コードです。標準ライブラリだけでそのまま動きます。

```python
from datetime import datetime, timedelta, timezone
from urllib.parse import quote, urlsplit, urlunsplit

JST = timezone(timedelta(hours=9))

UNRESOLVED_REASON_TAGS = {
    "NO_GRADE_SPECIFIED": "公式資料に学年別の通学先の明記なし",
    "ROBOTS_DISALLOWED": "robots.txt により自動取得を控えた",
    "FETCH_SSL_ERROR": "SSL 証明書検証エラーのため取得保留",
    "FETCH_TIMEOUT": "接続タイムアウトのため取得保留",
    "FETCH_DNS_ERROR": "名前解決不可（旧ドメイン等）",
    "FETCH_HTTP_403": "アクセス制限（403）のため取得保留",
    "UNVERIFIED_SOURCE_URL": "出典 URL を検証できず安全のため除外",
}


def normalize_url(raw_url: str) -> str:
    """日本語パス・クエリや非ASCIIホストを安全にエンコードする"""
    parts = urlsplit(raw_url.strip())
    host = (parts.hostname or "").encode("idna").decode("ascii")
    netloc = f"{host}:{parts.port}" if parts.port else host
    path = quote(parts.path or "/", safe="/:@!$&'()*+,;=-._~%")
    query = quote(parts.query, safe="=&/:@!$'()*+,;?-._~%")
    return urlunsplit((parts.scheme.lower(), netloc, path, query, ""))


def make_unresolved_record(reason_tag: str, detail: str, checked_urls: list[str]) -> dict:
    """分からなかった項目に構造化理由タグとJST調査日時分を付ける"""
    now = datetime.now(JST)
    return {
        "status": "unresolved",
        "reasonTag": reason_tag,
        "reasonLabel": UNRESOLVED_REASON_TAGS.get(reason_tag, reason_tag),
        "detail": detail,
        "checkedAt": now.isoformat(timespec="seconds"),
        "checkedAtDisplay": now.strftime("%Y-%m-%d %H:%M JST"),
        "checkedUrls": sorted(set(checked_urls)),
    }


def filter_verified_sources(extracted_urls: list[str], fetched_ok_urls: set[str]) -> list[str]:
    """実取得（HTTP 200）できた公式URL集合と一致するものだけ残す"""
    return [u for u in extracted_urls if u in fetched_ok_urls]


if __name__ == "__main__":
    sample_url = normalize_url("https://example.ac.jp/キャンパス/案内.html")
    ok_set = {sample_url}
    kept = filter_verified_sources([sample_url, "https://example.ac.jp/hallucinated.html"], ok_set)
    print("normalized:", sample_url)
    print("verified_sources:", kept)
    print("unresolved_sample:", make_unresolved_record("NO_GRADE_SPECIFIED", "学部案内に学年別の記載なし", list(ok_set)))
```

モデル選定は 2026 年 12 月末時点で `gemini-3.5-flash-lite` を既定にし、`/v1beta/models` の一覧からフォールバック解決する構成にしています。また、取得フェーズの中間 JSONL を GCS に残しておくことで、モデル変更やプロンプト修正時に取得先へ再クロールせず抽出だけやり直せます。

## 4. 重点45校・638ページの実測結果（2026年12月31日）

![先行12校と重点45校の実測結果と未確認理由タグの内訳](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/05_2026-12-31_gcp-free-tier-gemini-batch_fig-results.png)

上の図のとおり、重点 45 校を 5 並列取得・1 タスク 15 秒間隔（4 RPM）抽出で回した結果、42/45 校（93.3%、638 ページ / 約 157.1 MB）を正常取得し、抽出エラー 0 件・出典捏造 0 件・米国 IP タイムアウト 0 校で完走しました。

| 項目 | 実測値（2026-12-31 時点） |
|---|---|
| 対象・取得成功 | 42 / 45 校（93.3%）、638 ページ / 約 157.1 MB |
| 取得保留の内訳 | `ROBOTS_DISALLOWED` 2 校、`FETCH_SSL_ERROR` 1 校（米国 IP タイムアウト 0 校） |
| 抽出結果 | 42 / 42 校完走（エラー 0 件、429 枯渇 0 件、出典捏造 0 件） |
| 判明 vs 未確認 | 新規判明 16 校（出典付き） ／ `NO_GRADE_SPECIFIED` 26 校（`2026-12-31 14:51 JST` 記録） |
| 無料枠の消費 | GCS 約 198 MB / 5 GB（約 4%）、Gemini 課金 0 円、常設サーバー 0 台 |

### まだ踏んでいない天井（今後の大規模検証で実測する点）

45 校連続までは無停止でしたが、全国 1,114 校規模へ広げたときに最初に当たりそうな天井は次の 3 点で、今後の Wave 運用で実測予定です。

- **未課金 Gemini API の日次上限（RPD）と TPM**：42 校連続（4 RPM）では 429 なし。1 日何校・何 MB の PDF で先に止まるかは未検証（未課金のため超過時は課金されず `HTTP 429` で停止し、GCS の中間ファイルから翌日再開可能）。
- **GCS 5 GB 無料枠**：取得 42 校の中間データ約 157.1 MB（平均約 3.7 MB/校）から単純試算すると、1,114 校を一括保持すると約 4.1 GB で 5 GB に接近。100〜200 校ごとの Wave 分割と中間ファイル掃除を前提とする。
- **全国展開時の相手先側保留率**：45 校では保留 3 校（6.7%）・米国 IP タイムアウト 0 校だが、短大や古い大学サーバーまで広げた際の海外 IP ブロック率・SSL エラー率は未検証。

## 5. 実行前に確認する公式リンク

- [Google Cloud 常時無料枠（対象サービス・リージョン・上限）](https://cloud.google.com/free/docs/free-cloud-features)
- [Gemini API 料金・無料枠・モデル一覧](https://ai.google.dev/gemini-api/docs/pricing)
- [Gemini API 追加利用規約](https://ai.google.dev/gemini-api/terms)

内部の仕組みや、ここに至るまでの経緯は、個人サイトの記事に書きました。

[詳細を読む（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-31_gcp-free-tier-gemini-batch/#detail)

---

※ ヘッダー画像は AI（画像生成）で作成しています。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
