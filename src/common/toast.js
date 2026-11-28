import { ref } from 'vue'

// アプリ全体で共有するスナックバー通知キュー (v-snackbar-queue に渡す)
export const toastQueue = ref([])

function push(text, color, timeout = 5000) {
  toastQueue.value.push({ text: String(text), color, timeout })
}

export function useToast() {
  return {
    error: (text) => push(text, 'error', 8000),
    success: (text) => push(text, 'success'),
    info: (text) => push(text, 'info'),
  }
}
