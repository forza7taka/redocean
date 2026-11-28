import { ref } from 'vue'

export interface ToastItem {
  text: string
  color: 'error' | 'success' | 'info'
  timeout: number
}

// アプリ全体で共有するスナックバー通知キュー (v-snackbar-queue に渡す)
export const toastQueue = ref<ToastItem[]>([])

function push(text: unknown, color: ToastItem['color'], timeout = 5000) {
  toastQueue.value.push({ text: String(text), color, timeout })
}

export function useToast() {
  return {
    error: (text: unknown) => push(text, 'error', 8000),
    success: (text: unknown) => push(text, 'success'),
    info: (text: unknown) => push(text, 'info'),
  }
}
