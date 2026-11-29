/**
 * 端末の通知を出す (#138)。
 * - ブラウザ版: Notification API
 * - Android アプリ版: Android の通知 (@capacitor/local-notifications。WebView には Notification API がない)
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
  if (__ANDROID_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    return (await LocalNotifications.checkPermissions()).display === 'granted'
  }
  return 'Notification' in window && Notification.permission === 'granted'
}

/** 通知の許可を求める (まだ決めていないときだけ尋ねる) */
export async function requestNotifyPermission(): Promise<boolean> {
  if (__ANDROID_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    const current = await LocalNotifications.checkPermissions()
    if (current.display === 'granted') return true
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  }
  if (!('Notification' in window)) return false
  if (Notification.permission === 'default') await Notification.requestPermission()
  return Notification.permission === 'granted'
}

/** Android の通知の ID (32 ビットの整数) を識別子から作る */
export function notificationIdOf(tag: string): number {
  let h = 0
  for (let i = 0; i < tag.length; i++) h = (Math.imul(h, 31) + tag.charCodeAt(i)) | 0
  return h
}

export async function showNotification(n: DeviceNotification): Promise<void> {
  if (__ANDROID_APP__) {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    await LocalNotifications.schedule({ notifications: [{ id: notificationIdOf(n.tag), title: n.title, body: n.body }] })
    return
  }
  const notification = new Notification(n.title, { body: n.body, icon: n.icon || '/favicon.ico', tag: n.tag })
  notification.onclick = () => {
    window.focus()
    notification.close()
  }
}
