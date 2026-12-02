import { ref } from 'vue'
import type { Agent } from '@atproto/api'
import { hasAgent, useAgent } from '@/lib/agent'
import { deviceSyncError, deviceSyncTooLarge, waitForDeviceSync } from '@/lib/deviceSync'
import { forgetPrivateBookmarks } from '@/lib/privateBookmarks'
import { PERSONAL_COLLECTIONS, SpaceUnavailableError, deleteOwnSpaceRecord, listOwnSpaceRecords, personalSpaceRef } from '@/lib/space'
import { useBskyStore } from '@/stores/bsky'
import { useDeviceSyncStore } from '@/stores/deviceSync'
import { useSettingsStore } from '@/stores/settings'

/**
 * 自分だけのスペースに保存したデータを、redocean の画面から消す (#232)。
 *
 * - 消すのはスペースのレコードだけ。端末に保存しているデータ (ミュートしたドメインなど) は消さない。
 * - 自動で保存し直す機能 (端末のデータの同期・設定のスペースへの保存) は、消す前にオフにする
 *   (オンのままだと、次の同期でまた保存される)。同期中なら終わるのを待ってから消す。
 * - 自分が持ち主の親しい友だち・グループのスペースは別 (それぞれの画面で削除する)。
 * - 設定の同期の公開のレコード (公開のリポジトリにある設定) は消さない (設定の同期の欄の「Bluesky に保存した設定を削除」で消す)。
 */

/** 消す範囲 */
export type SpaceCleanupScope = 'deviceData' | 'all'

/** 範囲ごとに消すコレクション */
export const CLEANUP_COLLECTIONS: Record<SpaceCleanupScope, readonly string[]> = {
  deviceData: [PERSONAL_COLLECTIONS.deviceData],
  all: [
    PERSONAL_COLLECTIONS.settings,
    PERSONAL_COLLECTIONS.deviceData,
    PERSONAL_COLLECTIONS.bookmark,
    PERSONAL_COLLECTIONS.bookmarkFolder,
    PERSONAL_COLLECTIONS.joinedSpace,
  ],
}

/** 一度に読むレコードの上限 (非公開のブックマークの付加情報は最大 5000 件) */
const LIST_LIMIT = 10_000
/** 読んでは消すのを繰り返す回数の上限 (他の端末が書き続けていても止まるように) */
const MAX_ROUNDS = 3

export interface SpaceCleanupResult {
  /** 消したレコードの数 */
  deleted: number
  /** 消せなかったレコードの数 (スペースが使えない理由が分かるエラーは、数えずに投げる) */
  failed: number
  /** 途中でアカウントが切り替わるなどして止めた */
  aborted: boolean
}

/**
 * 自分だけのスペースの、指定したコレクションのレコードをすべて消す。
 * - スペースがなければ何もしない (0 件)。
 * - SpaceUnavailableError (サーバーが対応していない・権限がない) はそのまま投げる。
 * - それ以外の 1 件ごとの失敗は数えて、残りを消し続ける。
 */
export async function deletePersonalCollections(
  agent: Agent,
  did: string,
  collections: readonly string[],
  isCurrent: () => boolean = () => true,
): Promise<SpaceCleanupResult> {
  const result: SpaceCleanupResult = { deleted: 0, failed: 0, aborted: false }
  const space = personalSpaceRef(did)
  for (const collection of collections) {
    const failedKeys = new Set<string>()
    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (!isCurrent()) return { ...result, aborted: true }
      const listed = await listOwnSpaceRecords(agent, did, space, collection, LIST_LIMIT)
      const rows = listed.filter((r) => !failedKeys.has(r.rkey))
      if (!rows.length) break
      for (const { rkey } of rows) {
        if (!isCurrent()) return { ...result, aborted: true }
        try {
          await deleteOwnSpaceRecord(agent, did, space, collection, rkey)
          result.deleted++
        } catch (e) {
          if (e instanceof SpaceUnavailableError) throw e
          failedKeys.add(rkey)
          result.failed++
        }
      }
      // 上限まで読めたときだけ、残りがないかもう一度読む
      if (listed.length < LIST_LIMIT) break
    }
  }
  return result
}

/** 削除中か (画面のボタンの状態に使う) */
export const spaceCleanupBusy = ref(false)
let running: Promise<SpaceCleanupResult> | null = null

/** いま表示中のアカウントではない・ログインしていないときのエラー */
export class SpaceCleanupAccountError extends Error {
  constructor() {
    super('The account is not active')
    this.name = 'SpaceCleanupAccountError'
  }
}

/**
 * そのアカウントの自分だけのスペースのデータを消す (画面から呼ぶ)。
 * - 二重に押しても、実行中のものを返す (二重に走らない)。
 * - 先に自動で保存し直す機能をオフにする (deviceData: 端末のデータの同期。all: それに加えて設定のスペースへの保存)。
 * - 端末のデータそのもの (ミュートしたドメインなど) は消さない。同期の状態 (ハッシュと日時) だけを消す。
 */
export function deletePersonalSpaceData(did: string, scope: SpaceCleanupScope): Promise<SpaceCleanupResult> {
  if (running) return running
  running = (async () => {
    spaceCleanupBusy.value = true
    try {
      const settings = useSettingsStore()
      const bsky = useBskyStore()
      if (!hasAgent() || bsky.userDid !== did || useAgent().did !== did) throw new SpaceCleanupAccountError()
      const agent = useAgent()
      // オンのままだと、次の同期でまた保存される
      settings.features.spaceDeviceSync = false
      if (scope === 'all') settings.features.spaceSync = false
      // 同期の途中なら、終わるのを待つ (オフにしたので、残りの保存は止まる)
      await waitForDeviceSync()
      const isCurrent = () => hasAgent() && useAgent() === agent && agent.did === did && bsky.userDid === did
      const result = await deletePersonalCollections(agent, did, CLEANUP_COLLECTIONS[scope], isCurrent)
      // もう一度オンにしたとき、初めての同期として扱う (この端末のデータを保存し直す)
      const store = useDeviceSyncStore()
      const meta = { ...store.meta }
      delete meta[did]
      const syncedAt = { ...store.syncedAt }
      delete syncedAt[did]
      store.meta = meta
      store.syncedAt = syncedAt
      // 途中で止めた (アカウントを切り替えた) ときは、切り替え先のアカウントの同期の表示を消さない
      if (!result.aborted) {
        deviceSyncError.value = null
        deviceSyncTooLarge.value = []
      }
      // 非公開のブックマークは画面を開いている間だけメモリに持つので、読み直させる
      if (scope === 'all') forgetPrivateBookmarks(did)
      return result
    } finally {
      spaceCleanupBusy.value = false
      running = null
    }
  })()
  return running
}
