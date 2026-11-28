import Parse from 'parse'
import type { AppLocale } from '@/types'
import { useSettingsStore } from '@/stores/settings'
import { useAccountsStore } from '@/stores/accounts'

/**
 * Parse Server を使った設定の同期 (任意機能)。
 * 同期するのはアプリ設定とアカウント一覧 (DID / ハンドル / サーバ / 色など) のみで、
 * ログインセッション (トークン) は送信しない。
 */
let initialized = false

export function parseEnabled(): boolean {
  return Boolean(import.meta.env.VITE_PARSE_APP_ID && import.meta.env.VITE_PARSE_SERVER_URI)
}

export function initParse(): boolean {
  if (initialized || !parseEnabled()) return initialized
  Parse.initialize(import.meta.env.VITE_PARSE_APP_ID!, import.meta.env.VITE_PARSE_JAVASCRIPT_KEY ?? '')
  Parse.serverURL = import.meta.env.VITE_PARSE_SERVER_URI!
  initialized = true
  return true
}

export function currentParseUser(): Parse.User | null {
  return initParse() ? (Parse.User.current() ?? null) : null
}

function privateAcl(user: Parse.User): Parse.ACL {
  return new Parse.ACL(user)
}

export function useParseSettings() {
  async function upload() {
    const user = currentParseUser()
    if (!user) return
    const settings = useSettingsStore()
    const accounts = useAccountsStore()

    const Setting = Parse.Object.extend('setting')
    const setting = (await new Parse.Query(Setting).equalTo('userId', user.id).first()) ?? new Setting()
    setting.setACL(privateAcl(user))
    setting.set('userId', user.id)
    setting.set('translationApiKey', settings.translation.apiKey || null)
    setting.set('translationLang', settings.translation.targetLang || null)
    setting.set('handed', settings.handed !== 'left')
    setting.set('locale', settings.locale)
    await setting.save()

    const AccountSetting = Parse.Object.extend('accountSetting')
    const existing = await new Parse.Query(AccountSetting).equalTo('parent', setting).limit(1000).find()
    const byDid = new Map(existing.map((o) => [o.get('did'), o]))

    await Promise.all(
      accounts.accounts.map((a, index) => {
        const prefs = settings.prefsFor(a.did)
        const obj = byDid.get(a.did) ?? new AccountSetting()
        byDid.delete(a.did)
        obj.setACL(privateAcl(user))
        obj.set('parent', setting)
        obj.set('index', index)
        obj.set('did', a.did)
        obj.set('handle', a.handle)
        obj.set('server', a.service)
        obj.set('avatar', a.avatar ?? null)
        obj.set('color', prefs.color)
        obj.set('pushEnable', prefs.push.enable)
        obj.set('pushEnableFollowed', prefs.push.follow)
        obj.set('pushEnableReposted', prefs.push.repost)
        obj.set('pushEnableReplied', prefs.push.reply)
        obj.set('pushEnableLiked', prefs.push.like)
        obj.set('pushEnableMention', prefs.push.mention)
        obj.set('pushEnableQuote', prefs.push.quote)
        obj.set('langs1', prefs.postLangs[0] ?? '')
        obj.set('langs2', prefs.postLangs[1] ?? '')
        obj.set('langs3', prefs.postLangs[2] ?? '')
        return obj.save()
      }),
    )
    // 端末から削除されたアカウントはサーバからも削除する
    await Promise.all([...byDid.values()].map((o) => o.destroy()))
  }

  async function download() {
    const user = currentParseUser()
    if (!user) return false
    const settings = useSettingsStore()
    const accounts = useAccountsStore()

    const Setting = Parse.Object.extend('setting')
    const setting = await new Parse.Query(Setting).equalTo('userId', user.id).first()
    if (!setting) return false
    settings.translation.apiKey = setting.get('translationApiKey') ?? ''
    settings.translation.targetLang = setting.get('translationLang') ?? 'ja'
    settings.handed = setting.get('handed') === false ? 'left' : 'right'
    if (setting.get('locale') !== undefined) settings.locale = setting.get('locale') as AppLocale | null

    const AccountSetting = Parse.Object.extend('accountSetting')
    const rows = await new Parse.Query(AccountSetting).equalTo('parent', setting).ascending('index').limit(1000).find()
    for (const row of rows) {
      const did = row.get('did')
      if (!did) continue
      accounts.upsertAccount({
        did,
        handle: row.get('handle'),
        service: row.get('server') || 'https://bsky.social',
        avatar: row.get('avatar') ?? undefined,
      })
      settings.updateAccountPrefs(did, {
        color: row.get('color') ?? null,
        postLangs: [row.get('langs1'), row.get('langs2'), row.get('langs3')].filter(Boolean),
        push: {
          enable: Boolean(row.get('pushEnable')),
          follow: row.get('pushEnableFollowed') ?? true,
          repost: row.get('pushEnableReposted') ?? true,
          reply: row.get('pushEnableReplied') ?? true,
          like: row.get('pushEnableLiked') ?? true,
          mention: row.get('pushEnableMention') ?? true,
          quote: row.get('pushEnableQuote') ?? true,
        },
      })
    }
    return true
  }

  return { upload, download }
}
