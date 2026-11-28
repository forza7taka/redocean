import { reactive } from 'vue'
import { AtUri } from '@atproto/api'
import { hasAgent, useAgent } from '@/lib/agent'
import type { SavedFeed } from '@/types'

/** フィード / リストの URI -> 表示名 (アプリ全体で共有するキャッシュ) */
const names = reactive<Record<string, string>>({})

/** 取得できなかった場合の表示名 (レコードキー) */
function fallbackName(uri: string): string {
  try {
    return new AtUri(uri).rkey || uri
  } catch {
    return uri
  }
}

/** 表示名を取得済みならそれを、未取得なら null を返す */
export function feedName(uri: string): string | null {
  return names[uri] ?? null
}

/** 保存済みフィードの表示名をまとめて取得する (取得済み・失敗済みのものは取り直さない) */
export async function loadFeedNames(feeds: readonly SavedFeed[]): Promise<void> {
  if (!hasAgent()) return
  const agent = useAgent()
  const generators = feeds.filter((f) => f.type === 'feed' && !(f.value in names)).map((f) => f.value)
  if (generators.length) {
    try {
      const { data } = await agent.app.bsky.feed.getFeedGenerators({ feeds: generators })
      data.feeds.forEach((g) => (names[g.uri] = g.displayName))
    } catch {
      // まとめて取得できない場合は下でレコードキーを表示名にする
    }
    generators.filter((uri) => !(uri in names)).forEach((uri) => (names[uri] = fallbackName(uri)))
  }
  await Promise.all(
    feeds
      .filter((f) => f.type === 'list' && !(f.value in names))
      .map(async (f) => {
        try {
          const { data } = await agent.app.bsky.graph.getList({ list: f.value, limit: 1 })
          names[f.value] = data.list.name
        } catch {
          names[f.value] = fallbackName(f.value)
        }
      }),
  )
}
