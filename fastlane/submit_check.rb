# 審査に出す直前に、持ち主が App Store Connect に直接入れる欄が空でないかを見る (#298)。何も書き込まない。
# ログは公開されるので、値は出さず、足りない欄の名前だけを出す。
require_relative 'store_prepare'

module SubmitCheck
  ACCOUNT = { 'demo_account_name' => 'ユーザー名', 'demo_account_password' => 'パスワード' }.freeze
  CONTACT = { 'contact_first_name' => '名', 'contact_last_name' => '姓', 'contact_phone' => '電話番号', 'contact_email' => 'メール' }.freeze

  def self.run(version)
    detail = StorePrepare.nil_if_no_data { version.fetch_app_store_review_detail }
    missing = empty(detail, CONTACT).map { |name| "審査の連絡先の#{name}" }
    missing += empty(detail, ACCOUNT).map { |name| "審査用のアカウントの#{name}" }
    missing += empty(version, { 'copyright' => '著作権' })
    return if missing.empty?

    FastlaneCore::UI.user_error!("App Store Connect で空の欄がある。画面で入れてから、もう一度動かす: #{missing.join('、')}")
  end

  def self.empty(model, names)
    names.reject { |key, _| model && !model.public_send(key).to_s.strip.empty? }.values
  end
end
