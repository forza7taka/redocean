# iOS 27 SDK で組む

- 日付: 2027-01-01
- 議題番号: 80

**依頼** (ユーザー)

- iOS 版を iOS 27 SDK に変える。

**調べたこと**

- Apple は、2027 年 4 月から、iOS 27 SDK 以降で組むことを求める (<https://developer.apple.com/app-store/submissions/>)。
- GitHub の `macos-26` には Xcode 26 しかない。`xcode-27` の環境 (macOS 27) には Xcode 27 が入っていて、既定は 27.1。
- iOS 27 SDK では UIScene と起動画面の指定が必須。このアプリはどちらも設定済み。
- Xcode 27 の対象は iOS 15 以上なので、対応する iOS は 16 以上のまま変えない。

**実装 → TODO #280**

- `ios.yml` の全部の job を `xcode-27` にした。署名と送信も、組んだ Xcode とそろえる。
- 組んだアプリの Info.plist を見て、iOS 27 SDK でなければ止める。Xcode は環境の既定を使い、細かい版は固定しない (古い版は環境から消えるため)。
- シミュレーターは iOS 27 の iPhone を選ぶ。
- `ios-appstore.yml` は、アプリを組まないので変えていない。

**確かめていないこと**

- GitHub での実行 (`main` に入ってから、手動で試す)。macOS 27 での署名と TestFlight への送信 (次の提出が初めて)。実機での表示と動作。
