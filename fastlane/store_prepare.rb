# App Store の審査に出す前の準備。版を作り、文・画像・組みを入れ、公開を手動にして、読み直して確かめる。
# 審査への提出と公開はしない。使う鍵は提出も公開もできるので、書き込める先を WriteGuard で絞り、ほかは送る前に止める。
# アプリごとに違う物は、渡される JSON(plan)だけに置く:
#   {app_id, version, version_texts: {言語: {欄: 文}}, info_texts: {言語: {欄: 文}}, review: {notes, demo_account_required}, screenshots: {言語: [画像の道]}}
#   欄の名前は Spaceship と同じ。plan に無い言語・欄・画像は変えない
# 変わる所だけを入れるので、途中で失敗しても、もう一度動かせば続きからそろう。
# 審査の連絡先とデモ用アカウントは「入っている・いない」だけを出し、値は出さない。
require "spaceship"
require "deliver"
require "fileutils"
require "naturally"
require "tmpdir"

class StorePrepare
  Api = Spaceship::ConnectAPI
  UI = FastlaneCore::UI
  PLATFORM = Api::Platform::IOS

  EDITABLE = %w[PREPARE_FOR_SUBMISSION DEVELOPER_REJECTED REJECTED METADATA_REJECTED INVALID_BINARY].freeze
  FINISHED = %w[READY_FOR_DISTRIBUTION REPLACED_WITH_NEW_VERSION].freeze
  SUBMITTED = %w[WAITING_FOR_REVIEW IN_REVIEW].freeze
  # どの言語でも空だと、審査に出す所で止まる欄
  NEEDED_TEXTS = %w[description keywords support_url].freeze
  CONTACT = %w[contact_first_name contact_last_name contact_phone contact_email].freeze

  # 準備で書き込んでよい先。ここに無い物(審査への提出・公開・段階的な公開・価格・年齢・カテゴリなど)は、送る前に止める
  WRITABLE = {
    post: %w[appStoreVersions appStoreVersionLocalizations appInfoLocalizations appStoreReviewDetails appScreenshotSets appScreenshots],
    patch: %w[appStoreVersions appStoreVersionLocalizations appInfoLocalizations appStoreReviewDetails appScreenshotSets appScreenshots],
    delete: %w[appScreenshotSets appScreenshots]
  }.freeze

  # fastlane が App Store Connect に送る所の手前に入る。1 度入れると、そのプロセスの終わりまで外れない
  module WriteGuard
    def self.check(verb, path, body = nil)
      type = path.to_s[%r{\A/?v\d+/(\w+)(?:/|\z)}, 1]
      release = ((body || {}).dig(:data, :attributes) || {}).transform_keys(&:to_s)["releaseType"] if body.nil? || body[:data].is_a?(Hash)
      UI.user_error!("公開の仕方は手動にしか変えないので、送る前に止めた") unless [nil, "MANUAL"].include?(release)
      return if WRITABLE.fetch(verb, []).include?(type)
      UI.user_error!("準備では書き込めない先なので、送る前に止めた: #{verb.upcase} #{type || path}")
    end

    %i[post patch delete].each do |verb|
      define_method(verb) do |path, *args, **rest|
        WriteGuard.check(verb, path, args.first)
        super(path, *args, **rest)
      end
    end

    def raw_request(verb, path, *args)
      WriteGuard.check(verb, path, args.first) unless verb == :get
      super
    end
  end

  # fastlane は、画像を送った後に全部の言語の画像をファイル名の順に並べ直す。送っていない言語(日本語)の順を変えないようにする
  module SortOnlySent
    def sort_screenshots(localizations)
      super(localizations.select { |l| StorePrepare.sending.include?(l.locale) })
    end
  end

  # Apple の側に反映されるまでの待ち(秒)と回数
  WAIT = 10
  TRIES = 6

  # plan: 上の JSON。root: 画像の道の元。send_screenshots: 版と画像のフォルダ(<言語>/<画像>)を受けて送る処理
  def initialize(plan:, build_number:, root:, send_screenshots: nil, wait: WAIT)
    @plan = plan
    @build_number = build_number
    @root = root
    @send_screenshots = send_screenshots
    @wait = wait
  end

  def run
    Api::APIClient.prepend(WriteGuard)
    check_plan
    @app = self.class.app(@plan["app_id"])
    # ここまでで止まれば、App Store Connect は何も変わっていない
    build = self.class.build(@app, number, @build_number)
    version = self.class.version(@app, number)
    UI.message(version ? "版 #{number}: ある(#{version.app_version_state})" : "版 #{number}: 無いので作る")

    version ||= create_version
    @state = version.app_version_state
    @kept = kept_shots(version_texts(version))
    show_changes(version)
    put_version_texts(version)
    put_info_texts
    put_review(version)
    put_build(version, build)
    put_release_type(version)
    put_screenshots(version)

    left = again_until(:empty?) { differences(build) }
    unless left.empty?
      left.each { |line| UI.error(line) }
      UI.user_error!("入れた物と、読み直した物が違う(#{left.size} 件)。審査には出していない")
    end
    summary(build)
  end

  # 提出の前の確かめ。何も書き込まない。準備が終わりまで済み、今も文書のとおりか(文・画像・組み・公開が手動)
  def check_ready
    check_plan
    @app = self.class.app(@plan["app_id"])
    version = self.class.version(@app, number) || UI.user_error!("版 #{number} が無い。先に準備を動かす")
    @state = version.app_version_state
    left = differences(self.class.build(@app, number, @build_number))
    UI.user_error!("準備が済んでいない。先に準備を動かす: #{left.join('、')}") unless left.empty?
    version
  end

  class << self
    attr_accessor :sending

    def app(app_id)
      Api::App.find(app_id) || UI.user_error!("アプリ #{app_id} が見つからない")
    end

    # 処理が済んで使える組みだけを返す
    def build(app, number, build_number)
      builds = Api::Build.all(app_id: app.id, version: number, build_number: build_number, platform: PLATFORM)
      UI.user_error!("組み #{number}(#{build_number})が #{builds.size} 個ある(1 個のはず)") unless builds.size == 1
      build = builds.first
      UI.user_error!("組み #{number}(#{build_number})はまだ使えない(#{build.processing_state})") unless build.processing_state == "VALID"
      UI.user_error!("組み #{number}(#{build_number})は期限が切れている") if build.expired
      build
    end

    # 直せる状態の版。まだ無ければ nil。別の版が作りかけ・審査中なら止める(fastlane に任せると、その版の番号を書き替える)
    def version(app, number)
      versions = app.get_app_store_versions(filter: { platform: PLATFORM })
      others = versions.reject { |v| v.version_string == number || FINISHED.include?(v.app_version_state) }
      unless others.empty?
        UI.user_error!("別の版が終わっていない: #{others.map { |v| "#{v.version_string}(#{v.app_version_state})" }.join('、')}")
      end
      version = versions.find { |v| v.version_string == number }
      if version && !EDITABLE.include?(version.app_version_state)
        UI.user_error!("版 #{number} は直せない状態(#{version.app_version_state})")
      end
      version
    end

    # fastlane は、出す前の点検に落ちると、出さずに成功で終わる。本当に出たかを状態で見る
    def check_submitted(version, wait: WAIT)
      state = nil
      TRIES.times do |i|
        sleep(wait) if i.positive?
        state = Api::AppStoreVersion.get(app_store_version_id: version.id).app_version_state
        return state if SUBMITTED.include?(state)
      end
      UI.user_error!("審査に出ていない(状態 #{state})")
    end

    def selected_build(version)
      nil_if_no_data { version.get_build }
    end

    # Spaceship は、中身が無い返事(data が null)を例外にする
    def nil_if_no_data
      yield
    rescue RuntimeError => error
      raise unless error.message == "No data"
      nil
    end
  end

  private

  def number
    @plan["version"]
  end

  # 何も変える前に、画像が読めて iPad などの画面の大きさに合うかを見る
  def check_plan
    @shots = (@plan["screenshots"] || {}).transform_values do |paths|
      paths.map do |path|
        full = File.join(@root, path)
        UI.user_error!("画像が無い: #{path}") unless File.file?(full)
        type = Deliver::AppScreenshot.calculate_display_type(full)
        UI.user_error!("画像の大きさが合わない: #{path}") unless type
        { path: full, type: type, checksum: Deliver::UploadScreenshots.calculate_checksum(full) }
      end
    end
  end

  # 条件(メソッドの名前)に合うまで、間をあけて読み直す。合わなければ最後に読んだ物を返す
  def again_until(done)
    value = nil
    TRIES.times do |i|
      sleep(@wait) if i.positive?
      value = yield
      return value if value.public_send(done)
    end
    value
  end

  def create_version
    Api.post_app_store_version(app_id: @app.id, attributes: { versionString: number, platform: PLATFORM, releaseType: "MANUAL" })
    again_until(:itself) { self.class.version(@app, number) } || UI.user_error!("作った版 #{number} が読めない。少し待って、もう一度動かす")
  end

  def version_texts(version)
    version.get_app_store_version_localizations.to_h { |l| [l.locale, l] }
  end

  # 直せるアプリ情報(名前など)は、新しい版を作ると出てくる
  def app_info
    again_until(:itself) { @app.fetch_edit_app_info } || UI.user_error!("直せるアプリ情報が無い。少し待って、もう一度動かす")
  end

  def info_texts
    app_info.get_app_info_localizations.to_h { |l| [l.locale, l] }
  end

  def review(version)
    self.class.nil_if_no_data { version.fetch_app_store_review_detail }
  end

  # 改行の形と、前後の空白の違いは同じとみなす
  def plain(value)
    value.is_a?(String) ? value.gsub(/\r\n?/, "\n").strip : value
  end

  def same?(now, want)
    plain(now.nil? ? "" : now) == plain(want)
  end

  # 今の値と違う欄だけ
  def changed(model, wanted)
    wanted.reject { |key, want| model && same?(model.public_send(key), want) }
  end

  def show_changes(version)
    lines = []
    now = version_texts(version)
    @plan["version_texts"].each { |locale, wanted| lines << [locale, now[locale], changed(now[locale], wanted).keys] }
    info = info_texts
    (@plan["info_texts"] || {}).each { |locale, wanted| lines << ["#{locale} アプリ情報", info[locale], changed(info[locale], wanted).keys] }
    detail = review(version)
    lines << ["審査の情報", detail, changed(detail, @plan["review"]).keys]
    lines.each do |name, model, keys|
      UI.message("#{name}: #{model ? '' : '新しく足す。'}#{keys.empty? ? '変わらない' : "変わる欄 #{keys.join('、')}"}")
    end
    @shots.each_key { |locale| UI.message("#{locale} 画像: #{shots_same?(now[locale], locale) ? '変わらない' : '替える'}") }
  end

  # Spaceship は、足す時だけ欄の名前を Apple の形に直さないので、ここで直す
  def put_texts(now, wanted_by_locale, type)
    wanted_by_locale.each do |locale, wanted|
      if now[locale]
        change = changed(now[locale], wanted)
        now[locale].update(attributes: change) unless change.empty?
      else
        yield(type.reverse_attr_mapping({ "locale" => locale }.merge(wanted)))
      end
    end
  end

  def put_version_texts(version)
    put_texts(version_texts(version), @plan["version_texts"], Api::AppStoreVersionLocalization) do |attributes|
      version.create_app_store_version_localization(attributes: attributes)
    end
  end

  # 版に言語を足すと、アプリ情報の側にも自動で足される事があるので、ここで読み直す
  def put_info_texts
    return if (@plan["info_texts"] || {}).empty?
    info = app_info
    now = info.get_app_info_localizations.to_h { |l| [l.locale, l] }
    put_texts(now, @plan["info_texts"], Api::AppInfoLocalization) do |attributes|
      info.create_app_info_localization(attributes: attributes)
    end
  end

  # 連絡先は読んでも送らない。返事にも入っているので、表示しない
  def put_review(version)
    detail = review(version)
    change = changed(detail, @plan["review"])
    return if change.empty?
    detail ? detail.update(attributes: change) : version.create_app_store_review_detail(attributes: change)
  end

  def put_build(version, build)
    version.select_build(build_id: build.id) unless self.class.selected_build(version)&.id == build.id
  end

  def put_release_type(version)
    version.update(attributes: { release_type: "MANUAL" }) unless version.release_type == "MANUAL"
  end

  # 画像は、違いがある言語だけを全部入れ替える
  def put_screenshots(version)
    now = version_texts(version)
    locales = @shots.keys.reject { |locale| shots_same?(now[locale], locale) }
    return if locales.empty?
    self.class.sending = locales
    Deliver::UploadScreenshots.prepend(SortOnlySent)
    Dir.mktmpdir do |dir|
      locales.each do |locale|
        folder = FileUtils.mkdir_p(File.join(dir, locale)).first
        @shots[locale].each { |shot| FileUtils.cp(shot[:path], folder) }
      end
      @send_screenshots.call(number, dir)
    end
  end

  # 画面の大きさごとの、画像の中身の並び(まだ処理が済んでいない画像は nil)
  def shots_of(localization)
    sets = localization.get_app_screenshot_sets.reject { |set| (set.app_screenshots || []).empty? }
    sets.to_h { |set| [set.screenshot_display_type, set.app_screenshots.map { |s| s.complete? ? s.source_file_checksum : nil }] }
  end

  # 画像を変えない言語の、今の並び
  def kept_shots(texts)
    texts.reject { |locale, _| @shots.key?(locale) }.transform_values { |text| shots_of(text) }
  end

  def shots_same?(localization, locale)
    return false unless localization
    now = shots_of(localization)
    want = @shots[locale].group_by { |shot| shot[:type] }
    want = want.transform_values { |shots| Naturally.sort_by(shots) { |s| File.basename(s[:path]) }.map { |s| s[:checksum] } }
    now == want
  end

  # 全部読み直して、違う所を 1 行ずつ返す
  def differences(build)
    version = self.class.version(@app, number)
    return ["版 #{number} が無い"] unless version
    texts = version_texts(version)
    left = text_differences(texts, @plan["version_texts"])
    left += text_differences(info_texts, @plan["info_texts"] || {})
    left += text_differences({ "審査の情報" => review(version) }, { "審査の情報" => @plan["review"] })
    texts.each do |locale, model|
      NEEDED_TEXTS.each { |key| left << "#{key}(#{locale}): 空" if model.public_send(key).to_s.strip.empty? }
    end
    @shots.each_key { |locale| left << "画像(#{locale}): 違う" unless shots_same?(texts[locale], locale) }
    left << "画像: 変えないはずの言語の画像が変わった" if @kept && kept_shots(texts).slice(*@kept.keys) != @kept
    left << "組み: #{build.version} でない" unless self.class.selected_build(version)&.id == build.id
    left << "公開の仕方: 手動でない(#{version.release_type})" unless version.release_type == "MANUAL"
    # 審査で戻された版は、直しても、出し直すまで戻された時の状態のまま
    left << "版の状態: #{version.app_version_state} に変わった" unless ["PREPARE_FOR_SUBMISSION", @state].include?(version.app_version_state)
    left
  end

  def text_differences(now, wanted_by_name)
    wanted_by_name.flat_map do |name, wanted|
      next ["#{name}: 無い"] unless now[name]
      changed(now[name], wanted).map { |key, want| "#{key}(#{name}): #{where(now[name].public_send(key), want)}" }
    end
  end

  def where(now, want)
    return "#{want} のはずが #{now.inspect}" unless want.is_a?(String)
    a = plain(now.to_s)
    b = plain(want)
    at = (0..[a.size, b.size].max).find { |i| a[i] != b[i] }
    "#{at + 1} 文字目から違う(入れる物 #{b.size} 字、今 #{a.size} 字)"
  end

  def summary(build)
    version = self.class.version(@app, number)
    info = info_texts
    detail = review(version)
    lines = ["## 審査に出す前の準備: #{@plan['app_id']} #{number}", "",
             "審査には出していない。版の状態: #{version.app_version_state}、組み: #{build.version}、公開: 手動", "",
             "| 言語 | 名前 | 説明 | 新機能 | 宣伝文 | キーワード | サポートの番地 | ポリシーの番地 | 画像 |",
             "|---|---|---|---|---|---|---|---|---|"]
    version_texts(version).each do |locale, text|
      sizes = [text.description, text.whats_new, text.promotional_text, text.keywords].map { |v| "#{v.to_s.size} 字" }
      shots = text.get_app_screenshot_sets.sum { |set| (set.app_screenshots || []).size }
      lines << "| #{[locale, info[locale]&.name || 'なし', *sizes, text.support_url || 'なし', info[locale]&.privacy_policy_url || 'なし', "#{shots} 枚"].join(' | ')} |"
    end
    lines += ["", "- 審査のメモ: #{detail.notes.to_s.size} 字",
              "- 審査の連絡先(名前・電話・メール): #{filled(detail, CONTACT)}",
              "- デモ用アカウント: #{detail.demo_account_required ? "要る。名前とパスワードは#{filled(detail, %w[demo_account_name demo_account_password])}" : '要らない'}",
              "- 著作権の表示: #{filled(version, %w[copyright])}"]
    lines.each { |line| UI.message(line) }
    File.write(ENV["GITHUB_STEP_SUMMARY"], "#{lines.join("\n")}\n", mode: "a") unless ENV["GITHUB_STEP_SUMMARY"].to_s.empty?
  end

  def filled(model, keys)
    keys.all? { |key| !model.public_send(key).to_s.strip.empty? } ? "入っている" : "入っていない(App Store Connect で入れる)"
  end
end
