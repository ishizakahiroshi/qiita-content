---
title: SwitchBot APIでシーリングライトの明るさと色温度を変える方法（常夜灯から全灯までのシーン実装）
tags:
  - SwitchBot
  - スマートホーム
  - 照明
  - 個人開発
  - API
private: false
updated_at: '2026-12-17T11:34:57+09:00'
id: 0509f1f92a491097cf85
organization_url_name: null
slide: false
ignorePublish: false
posting_campaign_uuid: null
agreed_posting_campaign_term: false
---

先に、結論を3行で書きます。

- SwitchBot APIのstatusは、シーリングライトの明るさ（1〜100％）と色温度（2700〜6500K）まで返します。「点灯」だけで潰すのはもったいないです。
- 自作の家電画面に、言葉＋％＋バー＋光り方の表示と、常夜灯から全灯までのシーン5種を実装しました。
- 明るさ不明・古い値のときは光らせず、読み戻しで確認できた値だけを選択中として見せるのが要点でした。

![](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/02_2026-12-17_switchbot-light-scenes_infographic.png)

時間に合わせて、読み方を選べます。

- 少し忙しい人向け：[5分で読める要約版（個人サイト）](https://ishizakahiroshi.com/articles/2026/2026-12-17_switchbot-light-scenes/)
- 読み物として読みたい人向け：[note版](https://note.com/ishizakahiroshi/n/n856f078777f4)
- もっと深掘りしたい人は、このまま本文へどうぞ。

## 結局これをやる

シーンは「明るさと色温度の組」を1ボタンにしたものです。

| シーン | 明るさ | 色温度 |
| --- | ---: | ---: |
| 常夜灯 | 5% | 2700K |
| くつろぎ | 40% | 2700K |
| 食事 | 70% | 3500K |
| 読書 | 80% | 4000K |
| 全灯 | 100% | 5000K |

送信はこの順番です。再試行はしません。

1. 消灯が確認できているときだけ `turnOn`
2. `setBrightness` で明るさ
3. `setColorTemperature` で色温度
4. statusを読み戻して、指示と一致するか確認

## APIで取れるもの、送れるもの

公式ドキュメントの Ceiling Light のページで確認した範囲です（[SwitchBotAPI devices/lighting/ceiling-light.md](https://github.com/OpenWonderLabs/SwitchBotAPI/blob/main/devices/lighting/ceiling-light.md)）。

statusには次のフィールドがあります。

- `power`: ON/OFF
- `brightness`: 1〜100
- `colorTemperature`: 2700〜6500
- `onlineStatus`: online/offline

コマンドは次の5つです。

- `turnOn` / `turnOff` / `toggle`
- `setBrightness`（パラメータ 1〜100）
- `setColorTemperature`（パラメータ 2700〜6500）

コマンド送信の形は、デバイスIDとコマンド名とパラメータの組です。トークン類は環境変数などから読み、コードや記事には書きません。

```json
{
  "command": "setBrightness",
  "commandType": "command",
  "parameter": 40
}
```

デバイスIDも同じく、設定側に置いて記事やコードの表に出さない形にしています。

## 表示は「言葉＋％＋バー＋光り方」

数字だけだと、40％がどれくらいなのか感覚が湧きません。表示は4重にしました。

- 言葉: 1〜15％「うっすら」、16〜50％「くつろぎ」、51〜85％「明るい」、86〜100％「全開」
- ％: 正確な値は数字で添える
- バー: 幅は平方根スケール。5％は約22％幅、40％は約63％幅、100％は100％幅
- 光り方: カードの発光の強さは明るさ寄り、色は色温度で補間（2700Kは琥珀、5000Kは白）

バーを平方根にしたのは、低明度が正直な比例だと見えなくなるからです。正確さは％表示に任せ、バーは比較のためのものと割り切りました。

![](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/04_2026-12-17_switchbot-light-scenes_scenes.png)

ポーリングは増やしていません。既存のstatus取得で返ってくる `brightness` と `colorTemperature` を読むだけです。表示のためにAPI呼び出しを増やすと、呼び出し上限にも機器側の負荷にも効いてきます。

## 分からないときは光らせない

ここが一番の設計判断でした。

- 点灯だが明るさ不明: 「点灯（明るさ不明）」と表示し、バーも発光も付けない
- 古い値（stale）: 「40％？」と疑問符を付け、バーは薄く、発光なし
- 応答なし（壁スイッチOFFなど）: 従来どおり「応答なし」として扱う
- シーンの選択中ハイライト: 電源・明るさ・色温度がすべて確認済みで、明るさ完全一致かつ色温度±100Kのときだけ

色温度の許容を±100Kにしたのは、スライダーの刻みが100Kで、シーン同士の間隔は500K以上あるからです。二重に選択中になることはありません。

読み戻しで指示と違う値が返ったら、両方表示します。「明るさは指示40％に対して読み戻し38％」のような形です。押した気になって終わる画面にしないためです。

![](https://raw.githubusercontent.com/ishizakahiroshi/qiita-content/main/public/images/03_2026-12-17_switchbot-light-scenes_card.png)

実画面です。くつろぎ40％・2700Kで、くつろぎボタンが選択中になっています。「色温度 2700K を確認しました」は読み戻しの結果表示です。

## 表示ロジックの核心部分

言葉への変換は、閾値表を1か所に置いて、画面と試験の両方から参照する形にしました。シーン表も同じで、サーバー側と画面側の定義が食い違うと試験が落ちます。

```text
brightnessWord(pct):
  pct <= 15  -> うっすら
  pct <= 50  -> くつろぎ
  pct <= 85  -> 明るい
  else       -> 全開

barWidth(pct) = sqrt(pct / 100) * 100   # 5% -> 22.4%, 40% -> 63.2%
```

発光は、電源と明るさの両方が確認済みのときだけ付けます。色は色温度を2700〜6500Kでclampし、2700Kの琥珀から4000Kの暖白、5000Kの白、6500Kの淡い青白へ線形補間します。色温度が取れていないときは4000K相当の中間色にし、明るさ不明のときは発光自体を付けません。

選択中シーンの判定は次の形です。

```text
activeScene(state):
  if not (power, brightness, colorTemperature がすべて確認済み): return none
  for scene in scenes:
    if state.brightness == scene.brightness
       and abs(state.colorTemperature - scene.colorTemperature) <= 100:
      return scene
  return none
```

試験は、言葉の閾値、バー幅、色の補間、選択中判定を単体で固定し、画面側はモックで「畳んだ状態から展開、定期更新でも閉じない、シーン送信、閲覧のみでは開かない」を確認しました。実機では常夜灯の送信と読み戻し確認まで通しています。

## コンパクト表示でも押せるようにする

シーンとスライダーは前から実装済みでした。ただ、表示倍率を下げたコンパクト表示では隠す設計になっていて、普段の画面では押せませんでした。

カードをタップしたらその場で展開する形に変えました。開閉状態は保持して、定期更新の再描画で勝手に閉じないようにしています。閲覧のみのアカウントや操作不可の機器では、展開しても操作部は出しません。

シーン名はリモコンの言葉に寄せました。「作業（100％・5000K）」は「全灯」に改名し、常夜灯と食事を足しています。家族が使う画面では、説明のいらない言葉が強いです。

## まとめ

- SwitchBot APIは明るさと色温度まで読み書きできます。表示と操作の両方に使えます
- 言葉を主役にして、％とバーと光り方を添えると、一覧で比べられます
- 不明・古い値を推測で光らせないこと、読み戻しで確認することが、家電画面の信頼につながります

ルーメンの絶対値はAPIから取れないので、％表示のままです。そこは割り切りました。

---

※ ヘッダー画像とインフォグラフィックは、文字と図形を組み立てて作成しています（AI画像生成ではありません）。

書いた人: ishizakahiroshi
群馬の北部で、保護猫2匹と暮らす、在宅エンジニア（何でも屋）
https://ishizakahiroshi.com/
https://github.com/ishizakahiroshi
X（業務委託・各種相談はこちら）：
https://x.com/ishizakahiroshi

バックエンド・インフラ・AI連携まわりで、業務委託のご相談を受け付けています。フルリモートです。スポットや週2〜3時間からでも歓迎で、いろんな案件に携われたらうれしいです。こんな相談、歓迎です。
