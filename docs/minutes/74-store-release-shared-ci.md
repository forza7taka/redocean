# Android の提出を共通の CI に合わせる

- 日付: 2027-01-01
- 議題番号: 74

**要望**

- GitLab での Android のビルドと提出を、共通の CI の定義にそろえる (統括の会議で決定。ユーザーの指示に基づく)。

**検討**

- 今の GitLab のビルドの定義を読めるようになった。GitLab の設定は共通の CI の定義を指していて、このリポジトリの `.gitlab-ci.yml` は読まれない。#270 で足した提出の定義は動かない。
- 今のビルドは `.github/workflows/android.yml` の段を名前で呼んでいる。GitHub の予備のビルドをやめるときも、このファイルは消せない。
- `v*` はまだ保護しない。提出すると決めたときに、署名鍵の渡し方を確かめてから保護する (#272)。

**実装 → TODO #276 (fastlane の部分)**

- `fastlane/Fastfile` の Android の internal と production が読む変数を、`PLAY_SERVICE_ACCOUNT_JSON_BASE64`・`STORE_VERSION`・`STORE_VERSION_CODE`・`STORE_AAB` にした。iOS の変数 (`RELEASE_*`) は変えていない。
- サービスアカウントの JSON は base64 から戻して使う。戻した中身は CI のマスクの対象にならないので、形が違うときのエラーにも中身を出さない。
- `.gitlab-ci.yml` と `.gitlab/ci/store-release.yml` は、共通の CI に入ってから消す。
- docs/store-release.md の登録する鍵の一覧を直した。署名鍵を新しく登録する案内は取り下げた。
- 06 章・07 章・署名の README のうち、読まれていない定義を前提にした記述を直した。

**関連 → #266**

- GitLab から GitHub への同期の認証が、トークンから SSH 鍵に替わった。06 章の記述を合わせた。

**確認**

- fastlane を偽の鍵で動かし、内部テスト・本番の両方が Google の認証で断られるところまで進むことを確かめた。鍵がない・base64 でない・壊れた JSON・版や番号の形が違うときは、その前に止まる。`--verbose` でも鍵の中身はログに出ない。
- iOS の 2 つのレーンは、今までどおり `RELEASE_*` を読む。
- セキュリティレビュー (reviewer): 高 0・中 3・低 4。全部直した (壊れた JSON を `--verbose` で動かすと鍵の中身が出る問題を含む)。
- **確かめていないこと**: 本物の鍵での提出、共通の CI からの実行。
