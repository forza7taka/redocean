# 偽の App Store Connect(#298 のテスト用)。fastlane の通信の所だけを置き換えるので、Apple にはつながらない。
# 知らない番地や、触ってはいけない物への書き込みは、その場で失敗にする。
require "spaceship"
require "deliver"
require "json"
require "monitor"

class FakeStore
  Reply = Spaceship::ConnectAPI::Response
  LISTS = { "appStoreVersions" => "version", "appStoreVersionLocalizations" => "text", "appInfos" => "info",
            "appInfoLocalizations" => "info_text", "appScreenshotSets" => "set" }.freeze

  attr_reader :items, :writes
  # 何回目の書き込みで通信が切れるか / 審査に出した時にする事
  attr_accessor :fail_at, :on_submit

  def initialize
    @items = {}
    @writes = []
    @next = 0
    @lock = Monitor.new # 画像は、fastlane が何枚も同時に送る
  end

  def add(type, attributes = {}, **links)
    id = "#{type}-#{@next += 1}"
    @items[id] = { type: type, attributes: attributes.transform_keys(&:to_s), links: links }
    id
  end

  def all(type, **links)
    @items.select { |_, i| i[:type] == type && links.all? { |k, v| i[:links][k] == v } }.keys
  end

  def at(id)
    @items.fetch(id)[:attributes]
  end

  def get(path, params = nil)
    params ||= {}
    case path
    when "v1/apps" then list(all("apps"))
    when "v1/builds"
      want = params[:filter]
      list(all("builds").select { |b| at(b)["version"] == want[:version] && at(@items[b][:links][:train])["version"] == want["preReleaseVersion.version"] })
    when %r{\Av1/appStoreVersions/([^/]+)/build\z} then one(@items[$1][:links][:build])
    when %r{\Av1/appStoreVersions/([^/]+)/appStoreReviewDetail\z} then one(all("appStoreReviewDetails", parent: $1).first)
    when %r{\Av1/apps/([^/]+)/reviewSubmissions\z} then list(all("reviewSubmissions"))
    when %r{\Av1/reviewSubmissions/([^/]+)/items\z} then list(all("reviewSubmissionItems", parent: $1))
    when %r{\Av1/[^/]+/([^/]+)/(\w+)\z}
      raise "知らない番地(GET): #{path}" unless LISTS.key?($2)
      list(all($2, parent: $1).select { |id| matches?(id, params[:filter] || {}) })
    when %r{\Av1/\w+/([^/]+)\z} then one($1)
    else raise "知らない番地(GET): #{path}"
    end
  end

  def post(path, body, **)
    body = copy(body)
    write("POST", path, body)
    data = body[:data]
    links = (data[:relationships] || {}).transform_values { |r| r[:data][:id] if r[:data].is_a?(Hash) }
    type = path.delete_prefix("v1/")
    raise "知らない番地(POST): #{path}" unless %w[appStoreVersions appStoreVersionLocalizations appInfoLocalizations appStoreReviewDetails
                                              appScreenshotSets appScreenshots reviewSubmissions reviewSubmissionItems].include?(type)
    check_names(type, data[:attributes] || {})
    links[:parent] = links.values_at(:app, :appInfo, :appStoreVersionLocalization, :appScreenshotSet, :reviewSubmission, :appStoreVersion).compact.first
    id = add(type, data[:attributes] || {}, **links)
    after_post(type, id)
    one(id)
  end

  def patch(path, body)
    body = copy(body)
    write("PATCH", path, body)
    type, id, more = path.delete_prefix("v1/").split("/")
    raise "知らない番地(PATCH): #{path}" unless %w[appStoreVersions appStoreVersionLocalizations appInfoLocalizations appStoreReviewDetails
                                               appScreenshots appScreenshotSets reviewSubmissions].include?(type)
    return reorder(id, body[:data].map { |d| d[:id] }) if more
    data = body[:data]
    check_names(type, data[:attributes] || {})
    at(id).merge!((data[:attributes] || {}).transform_keys(&:to_s))
    build = data.dig(:relationships, :build, :data, :id)
    @items[id][:links][:build] = build if build
    at(id)["assetDeliveryState"] = { "state" => "COMPLETE" } if type == "appScreenshots"
    on_submit&.call(self) if type == "reviewSubmissions" && data[:attributes][:submitted]
    one(id)
  end

  def delete(path, *)
    write("DELETE", path, nil)
    raise "知らない番地(DELETE): #{path}" unless path =~ %r{\Av1/appScreenshot(Set)?s/([^/]+)\z}
    gone = [$2, *all("appScreenshots", parent: $2)]
    gone.each { |id| @items.delete(id) }
    Reply.new(body: nil)
  end

  private

  # 本物と同じく JSON で渡した事にする(同じ文字列を、送る側と分け合わない)
  def copy(body) = JSON.parse(JSON.generate(body), symbolize_names: true)

  def write(verb, path, body)
    @writes << [verb, path, body]
    raise "通信が切れた(偽)" if fail_at == @writes.size
  end

  # Apple は、知らない名前の欄を受け付けない(snake_case のままで送る間違いを見つける)
  def check_names(type, attributes)
    bad = attributes.keys.map(&:to_s).grep(/_/)
    raise "欄の名前の形が違う(#{type}): #{bad.join(', ')}" unless bad.empty?
  end

  # 新しい版は、前の版の言語と文を引き継ぎ(新機能は空)、直せるアプリ情報が出てくる
  def after_post(type, id)
    case type
    when "appStoreVersions"
      old = (all("appStoreVersions") - [id]).last
      at(id).merge!("appVersionState" => "PREPARE_FOR_SUBMISSION", "copyright" => old && at(old)["copyright"])
      return add("appStoreVersionLocalizations", { locale: "ja" }, parent: id) unless old
      all("appStoreVersionLocalizations", parent: old).each do |text|
        copy = add("appStoreVersionLocalizations", at(text).merge("whatsNew" => nil), parent: id)
        all("appScreenshotSets", parent: text).each do |set|
          new_set = add("appScreenshotSets", at(set).dup, parent: copy)
          all("appScreenshots", parent: set).each { |s| add("appScreenshots", at(s).dup, parent: new_set) }
        end
      end
      all("appStoreReviewDetails", parent: old).each { |d| add("appStoreReviewDetails", at(d).dup, parent: id) }
      live = all("appInfos").first
      info = add("appInfos", { "state" => "PREPARE_FOR_SUBMISSION" }, parent: @items[id][:links][:app])
      all("appInfoLocalizations", parent: live).each { |t| add("appInfoLocalizations", at(t).dup, parent: info) }
    when "appScreenshots"
      at(id).merge!("uploadOperations" => [], "assetDeliveryState" => { "state" => "AWAITING_UPLOAD" })
    when "reviewSubmissionItems"
      at(@items[id][:links][:appStoreVersion])["appVersionState"] = "READY_FOR_REVIEW"
    end
  end

  def reorder(set, ids)
    shots = ids.to_h { |id| [id, @items.delete(id)] }
    @items.merge!(shots)
    one(set)
  end

  def matches?(id, filter)
    states = filter[:appVersionState]
    states.nil? || states.split(",").include?(at(id)["appVersionState"])
  end

  def model(id)
    links = {}
    train = @items[id][:links][:train]
    links["preReleaseVersion"] = { "data" => { "id" => train, "type" => "preReleaseVersions" } } if train
    shots = all("appScreenshots", parent: id)
    links["appScreenshots"] = { "data" => shots.map { |s| { "id" => s, "type" => "appScreenshots" } } } if @items[id][:type] == "appScreenshotSets"
    { "id" => id, "type" => @items[id][:type], "attributes" => at(id).dup, "relationships" => links }
  end

  def one(id)
    Reply.new(body: { "data" => id && model(id), "included" => id ? included([id]) : [] }, client: self)
  end

  def list(ids)
    Reply.new(body: { "data" => ids.map { |id| model(id) }, "included" => included(ids) }, client: self)
  end

  def included(ids)
    ids.flat_map { |id| [*all("appScreenshots", parent: id), *@items[id][:links][:train]].map { |i| model(i) } }
  end

  public

  def locked(&) = @lock.synchronize(&)

  # fastlane の通信を、この偽物に向ける
  def install
    fake = self
    Spaceship::ConnectAPI::APIClient.class_eval do
      %i[get post patch delete].each { |verb| define_method(verb) { |*args, **rest| fake.locked { fake.public_send(verb, *args, **rest) } } }
      define_method(:raw_request) { |*| raise "raw_request は使わないはず" }
      define_method(:request) { |*| raise "本物の通信をしようとした" }
    end
    Spaceship::ConnectAPI::FileUploader.define_singleton_method(:upload) { |*| nil }
    self
  end

  # まだ一度も出していない redocean。number の版の番号 1234 が TestFlight にある。
  # version: App Store Connect に初めからある版(nil なら、まだ無い)。文は空で、公開は自動になっている
  def self.first(number, version: number)
    store = new
    app = store.add("apps", { bundleId: "jp.forza7.app.redocean", name: "redocean" })
    info = store.add("appInfos", { state: "PREPARE_FOR_SUBMISSION" }, parent: app)
    store.add("appInfoLocalizations", { locale: "ja", name: "redocean" }, parent: info)
    train = store.add("preReleaseVersions", { version: number, platform: "IOS" })
    store.add("builds", { version: "1234", processingState: "VALID", expired: false, usesNonExemptEncryption: false }, train: train, parent: app)
    return store unless version
    id = store.add("appStoreVersions", { versionString: version, appVersionState: "PREPARE_FOR_SUBMISSION", releaseType: "AFTER_APPROVAL" }, parent: app)
    store.add("appStoreVersionLocalizations", { locale: "ja" }, parent: id)
    store
  end

  # 持ち主が画面で入れる欄(値は偽物)
  def fill_by_hand
    version = all("appStoreVersions").last
    at(version)["copyright"] = "2026 偽の権利者"
    detail = all("appStoreReviewDetails", parent: version).first || add("appStoreReviewDetails", {}, parent: version)
    at(detail).merge!("contactFirstName" => "偽の名", "contactLastName" => "偽の姓", "contactPhone" => "+81-偽の電話", "contactEmail" => "偽@example.com",
                      "demoAccountName" => "偽の利用者", "demoAccountPassword" => "偽の合言葉")
    self
  end
end
