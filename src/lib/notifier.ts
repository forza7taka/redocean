/**
 * 端末の通知を出す (#138)。
 * - ブラウザ版: Notification API
 * - アプリ版 (Android・iOS): 端末の通知 (@capacitor/local-notifications。アプリの WebView には Notification API がない)
 */

export interface DeviceNotification {
  title: string
  body: string
  /** 同じ内容を二重に出さないための識別子 (通知の URI) */
  tag: string
  icon?: string
}

/** 通知を出す許可があるか */
export async function canNotify(): Promise<boolean> {
  if (__NATIVE_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    return (await LocalNotifications.checkPermissions()).display === 'granted'
  }
  return 'Notification' in window && Notification.permission === 'granted'
}

/** 通知の許可を求める (まだ決めていないときだけ尋ねる) */
export async function requestNotifyPermission(): Promise<boolean> {
  if (__NATIVE_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const current = await LocalNotifications.checkPermissions()
    if (current.display === 'granted') return true
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  }
  if (!('Notification' in window)) return false
  if (Notification.permission === 'default') await Notification.requestPermission()
  return Notification.permission === 'granted'
}

/**
 * アプリ版の通知の ID (32 ビットの整数)。
 * ハッシュだと別の通知と重なり上書きされることがあるため、起動時刻 (秒) から始まる連番にする。
 * 同じ通知 (識別子) には同じ ID を返す。
 */
const ids = new Map<string, number>()
let nextId = Math.floor(Date.now() / 1000) % 2_000_000_000

export function notificationIdOf(tag: string): number {
  let id = ids.get(tag)
  if (id === undefined) {
    id = nextId
    nextId = (nextId + 1) % 2_000_000_000
    ids.set(tag, id)
  }
  return id
}

/** Android の通知チャンネル。ロック画面では内容 (相手の名前など) を隠す */
export const ANDROID_CHANNEL_ID = 'bluesky-notifications'
let channelReady: Promise<void> | null = null

/** 通知チャンネルを用意する (Android アプリ版だけ。iOS には通知チャンネルがなく、呼ぶと失敗する) */
export async function ensureAndroidChannel(channelName = 'Bluesky'): Promise<void> {
  if (!__NATIVE_APP__ || __IOS_APP__) return
  const { LocalNotifications } = await import('@capacitor/local-notifications')
  channelReady ??= LocalNotifications.createChannel({ id: ANDROID_CHANNEL_ID, name: channelName, importance: 3, visibility: 0 })
  await channelReady
}

export async function showNotification(n: DeviceNotification, channelName = 'Bluesky'): Promise<void> {
  if (__NATIVE_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    // VISIBILITY_PRIVATE のチャンネル: ロック画面では「通知があります」だけを出す
    await ensureAndroidChannel(channelName)
    await LocalNotifications.schedule({
      notifications: [{ id: notificationIdOf(n.tag), title: n.title, body: n.body, channelId: ANDROID_CHANNEL_ID }],
    })
    return
  }
  const notification = new Notification(n.title, { body: n.body, icon: n.icon || '/favicon.ico', tag: n.tag })
  notification.onclick = () => {
    window.focus()
    notification.close()
  }
}

/** 予約の識別子から、アプリ版の通知の ID を作る (アプリを開き直しても同じ値になるよう、ハッシュにする) */
export function stableNotificationIdOf(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0
  // 連番の通知 (notificationIdOf、0 以上) と重ならないよう、負の値にする
  return -1 - (Math.abs(h) % 1_000_000_000)
}
