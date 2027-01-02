# store-texts.py・store_prepare.rb・submit_check.rb と Fastfile のテスト(#298)。
# 偽の App Store Connect の上で動かす: bundle exec ruby fastlane/test/store_prepare_test.rb [名前の一部]
require "json"
require "open3"
require "tempfile"
require "fastlane"
require_relative "fake_store"
require_relative "../submit_check"

ROOT = File.expand_path("../..", __dir__)
TEXTS = File.join(ROOT, "fastlane/store-texts.py")
VERSION = "1.0.0"
LOCALES = %w[en-US ja].freeze
SECRETS = ["偽の名", "偽の姓", "+81-偽の電話", "偽@example.com", "偽の利用者", "偽の合言葉", "偽の権利者"] # 表示してはいけない値(下で鍵の中身も足す)
TESTS = {}
ONLY = ARGV.first
Fastlane.load_actions
# fastlane は、画像の送信が切れると 30 秒ずつ待ってやり直す。テストでは短くする
ENV["SPACESHIP_SCREENSHOT_UPLOAD_TIMEOUT"] = "0"
Kernel.define_method(:sleep) { |*| Kernel.select(nil, nil, nil, 0.005) }
# その場で作った、どこにも通らない鍵
KEY = OpenSSL::PKey::EC.generate("prime256v1")
Spaceship::ConnectAPI.token = Spaceship::ConnectAPI::Token.create(key_id: "FAKE", issuer_id: "fake", key: KEY.to_pem)
SECRETS.concat(KEY.private_to_pem.lines.map(&:strip).reject { |line| line.start_with?("-----") })
# 文と画像を並べたフォルダ。終わったら消す
PLAN_DIR = Dir.mktmpdir
at_exit { FileUtils.rm_rf(PLAN_DIR) }
raise "文が取り出せない" unless system("python3", TEXTS, "app-store", VERSION, PLAN_DIR)

def test(name, &body) = TESTS[name] = body

def same(want, got, about = "")
  raise "#{about} 期待 #{want.inspect} / 実際 #{got.inspect}" unless want == got
end

def texts = JSON.parse(File.read(File.join(PLAN_DIR, "plan.json"), encoding: "UTF-8"))

def store(**options) = FakeStore.first(VERSION, **options).install

# 画像は、fastlane の本物の送る処理を、偽物の上で通す
def send_screenshots
  lambda do |_, folder|
    Deliver.cache = { app: StorePrepare.app("jp.forza7.app.redocean") }
    shots = Deliver::Loader.load_app_screenshots(folder, false)
    Deliver::UploadScreenshots.new.upload({ overwrite_screenshots: true, platform: "ios", screenshot_processing_timeout: 5 }, shots)
  end
end

def prepare(plan = texts, build: "1234")
  StorePrepare.new(plan: plan, build_number: build, root: PLAN_DIR, send_screenshots: send_screenshots, wait: 0).run
end

# 表示した物を全部集める(連絡先が出ていないかも見る)
def shown
  before = $stdout
  $stdout = Tempfile.new(encoding: "UTF-8") # fastlane が端末の幅を調べるので、本物のファイルにする
  FastlaneCore::UI.ui_object = nil
  error = nil
  begin
    yield
  rescue StandardError => e
    error = e
  end
  $stdout.rewind
  out = $stdout.read
  $stdout.close!
  $stdout = before
  SECRETS.each { |secret| raise "連絡先・アカウント・著作権・鍵の値が表示された" if "#{out}#{error&.message}".include?(secret) }
  [out, error]
end

def stops(pattern, fake = nil)
  before = fake&.writes&.size
  _, error = shown { yield }
  raise "止まらない(#{pattern.inspect})" unless error
  raise "止まった訳が違う: #{error.class} #{error.message}" unless error.message.match?(pattern)
  same(before, fake.writes.size, "止まる前に書き込んだ") if fake
end

def passes
  out, error = shown { yield }
  raise error if error
  out
end

# 版の中の、言語ごとの文
def localizations(fake, version = fake.all("appStoreVersions").last)
  fake.all("appStoreVersionLocalizations", parent: version).to_h { |t| [fake.at(t)["locale"], t] }
end

# 画面の大きさごとの、画像の名前の並び
def shot_names(fake, text)
  fake.all("appScreenshotSets", parent: text).to_h do |set|
    [fake.at(set)["screenshotDisplayType"], fake.all("appScreenshots", parent: set).map { |s| fake.at(s)["fileName"] }]
  end
end

{ "初めからある版が 1.0.0" => VERSION, "版がまだ無い" => nil }.each do |name, existing|
  test("初めての準備(#{name}): 版・文・画像・番号が全部入り、審査には出さない") do
    fake = store(version: existing)
    fake.fill_by_hand if existing
    out = passes { prepare }
    same(1, fake.all("appStoreVersions").size)
    version = fake.all("appStoreVersions").first
    same([VERSION, "PREPARE_FOR_SUBMISSION", "MANUAL"], fake.at(version).values_at("versionString", "appVersionState", "releaseType"))
    same(fake.all("builds").first, fake.items[version][:links][:build])
    plan = texts
    by_locale = localizations(fake, version)
    same(LOCALES, by_locale.keys.sort)
    LOCALES.each do |locale|
      want = plan["version_texts"][locale]
      same(want.values_at("description", "promotional_text", "keywords", "support_url"),
           fake.at(by_locale[locale]).values_at("description", "promotionalText", "keywords", "supportUrl"))
      same(nil, fake.at(by_locale[locale])["whatsNew"], "新機能")
      # 2 つの大きさで元の名前が同じ画像も、片方が消えずに入る
      names = shot_names(fake, by_locale[locale])
      same({ "APP_IPAD_PRO_3GEN_129" => 8, "APP_IPHONE_67" => 7 }, names.transform_values(&:size).sort.to_h)
      same(plan["screenshots"][locale].map { |p| File.basename(p) }.sort, names.values.flatten.sort)
      names.each_value { |list| same(list.sort, list, "画像の順") }
    end
    info = fake.all("appInfos").last
    got = fake.all("appInfoLocalizations", parent: info).to_h { |t| [fake.at(t)["locale"], fake.at(t).values_at("name", "subtitle", "privacyPolicyUrl")] }
    same(plan["info_texts"].transform_values { |t| t.values_at("name", "subtitle", "privacy_policy_url") }, got)
    detail = fake.at(fake.all("appStoreReviewDetails", parent: version).first)
    same([plan["review"]["notes"], true], detail.values_at("notes", "demoAccountRequired"))
    same([], fake.writes.select { |_, path, _| path.include?("reviewSubmission") }, "審査への書き込み")
    sent = fake.writes.flat_map { |_, _, body| body.is_a?(Hash) && body[:data].is_a?(Hash) ? (body[:data][:attributes] || {}).keys.map(&:to_s) : [] }
    same([], sent & %w[copyright contactFirstName contactLastName contactPhone contactEmail demoAccountName demoAccountPassword], "触らない欄")
    filled = existing ? "入っている" : "入っていない"
    ["審査の連絡先(名前・電話・メール): #{filled}", "名前とパスワードは#{filled}", "著作権の表示: #{filled}"].each do |line|
      raise "有無が出ていない: #{line}" unless out.include?(line)
    end
  end
end

test("plan に画像が無い言語の画像は、中身も順番も変えない") do
  fake = store
  set = fake.add("appScreenshotSets", { screenshotDisplayType: "APP_IPHONE_67" }, parent: localizations(fake)["ja"])
  %w[b a].each { |name| fake.add("appScreenshots", { fileName: "#{name}.png", sourceFileChecksum: name, assetDeliveryState: { "state" => "COMPLETE" } }, parent: set) }
  plan = texts
  plan["screenshots"].delete("ja")
  passes { prepare(plan) }
  same({ "APP_IPHONE_67" => ["b.png", "a.png"] }, shot_names(fake, localizations(fake)["ja"]))
end

test("もう一度動かしても、何も書き込まない") do
  fake = store
  passes { prepare }
  count = fake.writes.size
  passes { prepare }
  same(count, fake.writes.size)
end

test("どこで通信が切れても、もう一度動かせば同じ形にそろう") do
  fake = store(version: nil)
  passes { prepare }
  raise "書き込みが少なすぎる(#{fake.writes.size})" if fake.writes.size < 20
  (1..fake.writes.size).each do |at|
    fake = store(version: nil)
    fake.fail_at = at
    _, error = shown { prepare }
    next if fake.writes.size < at # 画像の並べ替えは、届いた順番が違う時だけ書き込むので、回数は毎回少し違う
    # 画像の送信だけは、fastlane が自分でやり直して続ける
    raise "#{at} 回目で止まらない" unless error || fake.writes[at - 1][1].include?("appScreenshot")
    fake.fail_at = nil
    passes { prepare }
    same(1, fake.all("appStoreVersions").size, "#{at} 回目の後の版の数")
    same(LOCALES, localizations(fake).keys.sort, "#{at} 回目の後の言語")
    sizes = localizations(fake).values.map { |text| shot_names(fake, text).values.map(&:size).sort }
    same([[7, 8], [7, 8]], sizes, "#{at} 回目の後の画像の数")
  end
end

test("変わった欄だけを送る") do
  fake = store
  passes { prepare }
  plan = texts
  plan["version_texts"]["en-US"]["promotional_text"] += " More."
  before = fake.writes.size
  passes { prepare(plan) }
  same([{ promotionalText: plan["version_texts"]["en-US"]["promotional_text"] }], fake.writes.drop(before).map { |w| w[2][:data][:attributes] })
end

test("画像の順番が違えば、その言語だけ入れ直す") do
  fake = store
  passes { prepare }
  first = fake.all("appScreenshots", parent: fake.all("appScreenshotSets", parent: localizations(fake)["en-US"]).first).first
  fake.items[first] = fake.items.delete(first)
  before = fake.writes.size
  out = passes { prepare }
  raise "入れ直していない" unless out.include?("en-US 画像: 替える") && out.include?("ja 画像: 変わらない")
  same(15, fake.writes.drop(before).count { |verb, path, _| verb == "POST" && path == "v1/appScreenshots" })
end

test("改行の形と前後の空白の違いは、同じとみなす") do
  fake = store
  passes { prepare }
  fake.all("appStoreVersionLocalizations").each { |t| fake.at(t)["description"] = "#{fake.at(t)['description'].gsub("\n", "\r\n")}\n " }
  before = fake.writes.size
  passes { prepare }
  same(before, fake.writes.size)
end

test("読み直した文が違えば、欄と何文字目かを出して失敗する") do
  fake = store
  passes { prepare }
  # 書いても、Apple の側で 5 文字目が変わってしまう時
  fake.define_singleton_method(:patch) do |path, body|
    super(path, body).tap { all("appStoreVersionLocalizations").each { |t| at(t)["promotionalText"][4] = "?" if at(t)["locale"] == "en-US" } }
  end
  text = fake.all("appStoreVersionLocalizations").select { |t| fake.at(t)["locale"] == "en-US" }.last
  fake.at(text)["promotionalText"] = "違う物"
  out, error = shown { prepare }
  raise "止まらない" unless error&.message&.include?("入れた物と、読み直した物が違う(1 件)")
  raise "場所が出ていない: #{out}" unless out.include?("promotional_text(en-US): 5 文字目から違う")
end

test("何も変えずに止まる: 初めからある版が 1.0 のまま・別の版が審査中・直せない状態") do
  fake = store(version: "1.0")
  stops(/別の版が終わっていない: 1\.0\(PREPARE_FOR_SUBMISSION\)/, fake) { prepare }
  { "1.1.1" => "PREPARE_FOR_SUBMISSION", "0.9.9" => "WAITING_FOR_REVIEW", "0.9.8" => "PENDING_DEVELOPER_RELEASE" }.each do |number, state|
    fake = store(version: nil)
    fake.add("appStoreVersions", { versionString: number, appVersionState: state }, parent: fake.all("apps").first)
    stops(/別の版が終わっていない: #{number}\(#{state}\)/, fake) { prepare }
  end
  %w[WAITING_FOR_REVIEW IN_REVIEW READY_FOR_REVIEW PENDING_DEVELOPER_RELEASE READY_FOR_DISTRIBUTION].each do |state|
    fake = store
    fake.at(fake.all("appStoreVersions").first)["appVersionState"] = state
    stops(/直せない状態\(#{state}\)/, fake) { prepare }
  end
end

test("何も変えずに止まる: 組みが無い・処理中・期限切れ、画像が無い") do
  fake = store
  stops(/0 個ある/, fake) { prepare(build: "9999") }
  fake.at(fake.all("builds").first)["processingState"] = "PROCESSING"
  stops(/まだ使えない\(PROCESSING\)/, fake) { prepare }
  fake.at(fake.all("builds").first).merge!("processingState" => "VALID", "expired" => true)
  stops(/期限/, fake) { prepare }
  plan = texts
  plan["screenshots"]["en-US"] += ["docs/無い.png"]
  stops(/画像が無い/, store) { prepare(plan) }
end

test("提出の前の確かめ: 準備が済んでいない・文や番号が違う・公開が手動でない時は止める") do
  ready = ->(plan = texts) { StorePrepare.new(plan: plan, build_number: "1234", root: PLAN_DIR, wait: 0).check_ready }
  fake = store
  stops(/先に準備を動かす/, fake) { ready.call }
  # 画像を送る所で失敗した準備の後は、組みも手動の公開も入っているが、提出はできない
  _, error = shown { StorePrepare.new(plan: texts, build_number: "1234", root: PLAN_DIR, send_screenshots: ->(*) { raise "画像が送れない" }, wait: 0).run }
  raise "止まらない" unless error
  stops(/準備が済んでいない.*画像\(ja\): 違う、画像\(en-US\): 違う\z/, fake) { ready.call }
  passes { prepare }
  count = fake.writes.size
  passes { ready.call }
  same(count, fake.writes.size, "確かめるだけのはず")
  plan = texts
  plan["version_texts"]["ja"]["description"] += "足した"
  stops(/description\(ja\): \d+ 文字目から違う/, fake) { ready.call(plan) }
  version = fake.all("appStoreVersions").last
  fake.at(version)["releaseType"] = "AFTER_APPROVAL"
  stops(/公開の仕方: 手動でない/, fake) { ready.call }
  fake.at(version)["releaseType"] = "MANUAL"
  fake.items[version][:links][:build] = nil
  stops(/組み: 1234 でない/, fake) { ready.call }
end

test("提出の後の確かめ: 本当に審査に出た時だけ通る") do
  fake = store
  passes { prepare }
  id = fake.all("appStoreVersions").last
  version = Struct.new(:id).new(id)
  stops(/審査に出ていない\(状態 PREPARE_FOR_SUBMISSION\)/, fake) { StorePrepare.check_submitted(version, wait: 0) }
  fake.at(id)["appVersionState"] = "WAITING_FOR_REVIEW"
  passes { StorePrepare.check_submitted(version, wait: 0) }
end

test("準備の中からは、審査への提出と公開を送れない") do
  fake = store
  passes { prepare }
  app = StorePrepare.app("jp.forza7.app.redocean")
  version = app.get_app_store_versions.find { |v| v.version_string == VERSION }
  {
    "POST reviewSubmissions" => -> { app.create_review_submission(platform: "IOS") },
    "PATCH reviewSubmissions" => -> { Spaceship::ConnectAPI.patch_review_submission(review_submission_id: "1", attributes: { submitted: true }) },
    "POST reviewSubmissionItems" => -> { Spaceship::ConnectAPI.post_review_submission_item(review_submission_id: "1", app_store_version_id: version.id) },
    "POST appStoreVersionSubmissions" => -> { version.create_app_store_version_submission },
    "POST appStoreVersionReleaseRequests" => -> { version.create_app_store_version_release_request },
    "POST appStoreVersionPhasedReleases" => -> { version.create_app_store_version_phased_release(attributes: {}) },
    "PATCH apps" => -> { app.update(attributes: {}) },
    "DELETE appStoreVersions" => -> { Spaceship::ConnectAPI.client.tunes_request_client.delete("v1/appStoreVersions/#{version.id}") },
    "POST reviewSubmissions " => -> { Spaceship::ConnectAPI.client.tunes_request_client.raw_request(:post, "v1/reviewSubmissions", {}) }
  }.each { |target, send| stops(/送る前に止めた: #{target.strip}/, fake, &send) }
  stops(/公開の仕方は手動にしか変えない/, fake) { version.update(attributes: { release_type: "AFTER_APPROVAL" }) }
  # fastlane の審査に出す処理を丸ごと呼んでも止まる
  Deliver.cache = { app: app }
  options = { platform: "ios", app_version: VERSION, build_number: "1234", submission_information: {} }
  _, error = shown { Deliver::SubmitForReview.new.submit!(options) }
  raise "止まらない: #{error&.message}" unless error&.message&.include?("送る前に止めた: POST reviewSubmissions")
  same("PREPARE_FOR_SUBMISSION", fake.at(version.id)["appVersionState"])
end

test("準備の間に版の状態が変わったら失敗する。審査で戻された版は、そのままの状態で準備できる") do
  fake = store
  passes { prepare }
  id = fake.all("appStoreVersions").last
  fake.at(id)["appVersionState"] = "REJECTED"
  passes { prepare }
  fake.at(id).merge!("appVersionState" => "PREPARE_FOR_SUBMISSION", "releaseType" => "AFTER_APPROVAL")
  fake.define_singleton_method(:patch) { |path, body| super(path, body).tap { at(id)["appVersionState"] = "INVALID_BINARY" } }
  out, error = shown { prepare }
  raise "止まらない: #{error&.message}" unless error && out.include?("版の状態: INVALID_BINARY に変わった")
end

test("提出の前の確かめ: 画面で入れる欄が空なら、値は出さずに欄の名前だけを出して止める") do
  fake = store
  passes { prepare }
  check = -> { SubmitCheck.run(StorePrepare.version(StorePrepare.app("jp.forza7.app.redocean"), VERSION)) }
  stops(/審査の連絡先の名、審査の連絡先の姓、審査の連絡先の電話番号、審査の連絡先のメール、審査用のアカウントのユーザー名、審査用のアカウントのパスワード、著作権\z/, fake, &check)
  fake.fill_by_hand
  passes(&check)
  detail = fake.all("appStoreReviewDetails").last
  { "demoAccountName" => "ユーザー名", "demoAccountPassword" => "パスワード", "contactPhone" => "電話番号" }.each do |key, name|
    before = fake.at(detail)[key]
    fake.at(detail)[key] = " "
    stops(/: [^、]*#{name}\z/, fake, &check)
    fake.at(detail)[key] = before
  end
  fake.at(fake.all("appStoreVersions").last)["copyright"] = ""
  stops(/: 著作権\z/, fake, &check)
  fake.items.delete(detail)
  stops(/連絡先の名.*パスワード、著作権\z/, fake, &check)
end

# Fastfile の lane をそのまま動かす(鍵の形の確かめと、fastlane の本物の送る処理を通る)
def lane(name, version: VERSION, build: "1234")
  values = { "RELEASE_VERSION" => version, "RELEASE_BUILD" => build, "STORE_PLAN_DIR" => PLAN_DIR,
             "APPSTORE_API_KEY_ID" => "FAKE", "APPSTORE_API_ISSUER_ID" => "fake",
             "APPSTORE_API_PRIVATE_KEY" => KEY.private_to_pem }
  before = values.keys.to_h { |key| [key, ENV.fetch(key, nil)] }
  ENV.update(values)
  Dir.chdir(ROOT) { ($fastfile ||= Fastlane::FastFile.new(File.join(ROOT, "fastlane/Fastfile"))).runner.execute(name, :ios) }
ensure
  ENV.update(before) if before
end

test("Fastfile: prepare は準備だけをし、submit は準備と画面の欄がそろった時だけ審査に出す") do
  fake = store
  submitted = -> { fake.writes.count { |_, path, _| path.include?("reviewSubmission") } }
  stops(/先に準備を動かす/, fake) { lane(:submit) }
  stops(/文の版かアプリが違う/, fake) { lane(:prepare, version: "1.0.1") }
  passes { lane(:prepare) }
  same([0, "PREPARE_FOR_SUBMISSION"], [submitted.call, fake.at(fake.all("appStoreVersions").last)["appVersionState"]])
  stops(/App Store Connect で空の欄がある/, fake) { lane(:submit) }
  fake.fill_by_hand
  passes { lane(:prepare) }
end

# WriteGuard は 1 度入れるとプロセスの終わりまで外れないので、提出は別のプロセスで確かめる
test("Fastfile: submit で審査に出る。出ていなければ失敗にする") do
  next passes_in_new_process("Fastfile: submit で") unless ONLY
  [["WAITING_FOR_REVIEW", nil], ["READY_FOR_REVIEW", /審査に出ていない/]].each do |state, stop|
    fake = store.fill_by_hand
    version = fake.all("appStoreVersions").last
    ready(fake, version)
    fake.on_submit = ->(s) { s.at(version)["appVersionState"] = state }
    before = fake.writes.size
    stop ? stops(stop) { lane(:submit) } : passes { lane(:submit) }
    same(["PATCH v1/appStoreVersions", "POST v1/reviewSubmissions", "POST v1/reviewSubmissionItems", "PATCH v1/reviewSubmissions"],
         fake.writes.drop(before).map { |verb, path, _| "#{verb} #{path.split('/').first(2).join('/')}" })
    same("MANUAL", fake.at(version)["releaseType"])
  end
end

def passes_in_new_process(name)
  out, status = Open3.capture2e(RbConfig.ruby, __FILE__, name)
  raise out unless status.success?
end

# 準備を通さずに、準備が済んだ形を偽物の中に作る
def ready(fake, version)
  plan = texts
  fake.at(version)["releaseType"] = "MANUAL"
  fake.items[version][:links][:build] = fake.all("builds").first
  fake.at(fake.all("appStoreReviewDetails").last).merge!("notes" => plan["review"]["notes"], "demoAccountRequired" => true)
  info = fake.all("appInfos").last
  LOCALES.each do |locale|
    { "appStoreVersionLocalizations" => [version, plan["version_texts"][locale], Spaceship::ConnectAPI::AppStoreVersionLocalization],
      "appInfoLocalizations" => [info, plan["info_texts"][locale], Spaceship::ConnectAPI::AppInfoLocalization] }.each do |type, (parent, wanted, model)|
      id = fake.all(type, parent: parent).find { |t| fake.at(t)["locale"] == locale } || fake.add(type, { locale: locale }, parent: parent)
      fake.at(id).merge!(model.reverse_attr_mapping(wanted).transform_keys(&:to_s))
    end
    shots = plan["screenshots"][locale].map { |path| File.join(PLAN_DIR, path) }
    shots.group_by { |path| Deliver::AppScreenshot.calculate_display_type(path) }.each do |type, paths|
      set = fake.add("appScreenshotSets", { screenshotDisplayType: type }, parent: localizations(fake)[locale])
      paths.each do |path|
        fake.add("appScreenshots", { fileName: File.basename(path), sourceFileChecksum: Deliver::UploadScreenshots.calculate_checksum(path),
                                     assetDeliveryState: { "state" => "COMPLETE" } }, parent: set)
      end
    end
  end
end

TESTS.select! { |name, _| name.include?(ONLY) } if ONLY
abort("当てはまるテストが無い") if TESTS.empty?
failed = TESTS.reject do |name, body|
  body.call
  puts "OK  #{name}"
  true
rescue StandardError => e
  puts "NG  #{name}\n    #{e.class}: #{e.message}\n    #{(e.backtrace || []).grep(/fastlane\/(test|store)/).first(4).join("\n    ")}"
  false
end
puts "#{TESTS.size - failed.size} / #{TESTS.size}"
exit(failed.empty? ? 0 : 1)
