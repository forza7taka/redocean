import { computed, ref, shallowRef } from 'vue'

export interface ToastItem {
  text: string
  color: 'error' | 'success' | 'info'
  timeout: number
}

// アプリ全体で共有するスナックバー通知キュー (v-snackbar-queue に渡す)
export const toastQueue = ref<ToastItem[]>([])

/**
 * 進行中の処理の知らせと、その失敗の知らせ。通知キューとは別に持つ
 * (キューは 1 件ずつ出すため、終わるまで出す知らせがほかの通知を待たせ、ほかの通知が失敗の知らせを待たせる)
 */
export interface Notice {
  id: number
  text: string
  failed: boolean
}
const notices = shallowRef<Notice[]>([])
/** 表示する知らせ (いちばん新しいもの) */
export const currentNotice = computed(() => notices.value.at(-1))
let lastId = 0

function addNotice(text: string, failed: boolean): number {
  notices.value = [...notices.value, { id: ++lastId, text, failed }]
  return lastId
}

export function closeNotice(id: number) {
  notices.value = notices.value.filter((n) => n.id !== id)
}

/** 処理が終わるまで text を出し続け、失敗したらすぐ failedText に替える (失敗はここで知らせるので、投げ直さない) */
async function during(text: string, failedText: string, run: () => Promise<unknown>): Promise<void> {
  // 前の失敗の知らせは片づける (やり直して成功したあとに、もう一度出てしまうため)
  notices.value = notices.value.filter((n) => !n.failed)
  const id = addNotice(text, false)
  try {
    await run()
  } catch {
    addNotice(failedText, true)
  } finally {
    closeNotice(id)
  }
}

function push(text: unknown, color: ToastItem['color'], timeout = 5000) {
  toastQueue.value.push({ text: String(text), color, timeout })
}

export function useToast() {
  return {
    error: (text: unknown) => push(text, 'error', 8000),
    success: (text: unknown) => push(text, 'success'),
    info: (text: unknown) => push(text, 'info'),
    during,
  }
}
