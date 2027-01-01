import { shallowRef } from 'vue'
import { IS_IOS_APP } from '@/lib/platform'

/**
 * iOS アプリ版: 取得が終わり、保存のボタンを待っているファイル (SaveFileDialog.vue が表示する)。
 * 取得中に画面を移動しても消えないよう、アプリ全体で 1 つ持つ。
 */
export const pendingSave = shallowRef<{ blob: Blob; name: string } | null>(null)

/**
 * 時間のかかる取得のあとで保存する。
 * iOS の共有シートは、ボタンを押した直後でないと開けない (取得を待つと断られる) ため、もう一度押してもらう。
 */
export async function saveFetchedFile(blob: Blob, name: string): Promise<void> {
  if (IS_IOS_APP) pendingSave.value = { blob, name }
  else await saveFile(blob, name)
}

/**
 * ファイルとして保存する。保存しなかった (共有シートを閉じた) ときは false。
 * iOS アプリ版の WebView では download 属性の付いたリンクで保存できないため、共有シート (「ファイルに保存」「ビデオを保存」など) を開く。
 */
export async function saveFile(blob: Blob, name: string): Promise<boolean> {
  if (IS_IOS_APP) {
    const file = new File([blob], name, { type: blob.type })
    try {
      await navigator.share({ files: [file] })
    } catch (e) {
      // AbortError: 共有シートを閉じただけ。InvalidStateError: 二重に押した (共有シートはもう開いている)
      if (e instanceof DOMException && (e.name === 'AbortError' || e.name === 'InvalidStateError')) return false
      throw e
    }
    return true
  }
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
