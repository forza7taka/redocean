<template>
  <div class="page">
    <PageHeader :title="title" />
    <PrivateBookmarkToolbar
      v-if="privateOn && pbState"
      v-model="folderFilter"
      :state="pbState"
      @manage="foldersOpen = true"
      @retry="loadPrivate(true)"
    />
    <FeedList
      :domain-mute="false"
      :items="shownItems"
      :loading="loading"
      :done="done"
      :error="error"
      :empty-text="shownEmptyText"
      @load="loadMore"
      @deleted="onDeleted"
    >
      <template v-if="privateOn && pbState?.loaded" #item-footer="{ item }">
        <PrivateBookmarkFooter
          :folder="folderOf(pbState, item.post.uri)"
          :note="pbState.infos[item.post.uri]?.note"
          :author-name="item.post.author.displayName || item.post.author.handle"
          @edit="openEditor(item.post.uri)"
        />
      </template>
    </FeedList>
    <template v-if="privateOn && pbState">
      <BookmarkInfoDialog
        v-model="editorOpen"
        :folders="pbState.folders"
        :info="editingSubject ? (pbState.infos[editingSubject] ?? null) : null"
        :saving="saving"
        :error="pbState.error"
        @save="saveEditor"
      />
      <BookmarkFoldersDialog v-model="foldersOpen" :state="pbState" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AppBskyFeedDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import FeedList from '@/components/post/FeedList.vue'
import PrivateBookmarkToolbar from '@/components/bookmarks/PrivateBookmarkToolbar.vue'
import PrivateBookmarkFooter from '@/components/bookmarks/PrivateBookmarkFooter.vue'
import BookmarkInfoDialog from '@/components/bookmarks/BookmarkInfoDialog.vue'
import BookmarkFoldersDialog from '@/components/bookmarks/BookmarkFoldersDialog.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { paramString } from '@/lib/uri'
import { folderOf, loadPrivateBookmarks, matchesFolder, privateBookmarkState, saveBookmarkInfo } from '@/lib/privateBookmarks'
import type { FolderFilter } from '@/lib/privateBookmarks'
import { SpaceUnavailableError } from '@/lib/space'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { FeedViewPost } from '@/types'

// 投稿の一覧を表示する画面: ブックマーク (bookmarks) / ある投稿を引用した投稿 (quotes)
const route = useRoute()
const { t } = useI18n()
const kind = String(route.meta.kind ?? 'bookmarks')
// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const uri = paramString(route.params.uri)

const title = computed(() => (kind === 'quotes' ? t('post.quotes') : t('nav.bookmarks')))
const emptyText = computed(() => (kind === 'bookmarks' ? t('bookmarks.empty') : ''))

async function fetchPage(cursor?: string): Promise<FeedPage<FeedViewPost>> {
  const agent = useAgent()
  if (kind === 'quotes') {
    const { data } = await agent.app.bsky.feed.getQuotes({ uri, cursor, limit: 30 })
    return { items: data.posts.map((post) => ({ post })), cursor: data.cursor }
  }
  const { data } = await agent.app.bsky.bookmark.getBookmarks({ cursor, limit: 30 })
  // 削除済み・ブロックされた投稿は一覧に出さない
  const items = data.bookmarks.flatMap((b) => (AppBskyFeedDefs.isPostView(b.item) ? [{ post: b.item }] : []))
  return { items, cursor: data.cursor }
}

const { items, loading, done, error, loadMore, remove } = useFeed(fetchPage)

function onDeleted(postUri: string) {
  remove((item) => item.post.uri === postUri)
}

onMounted(loadMore)

// ---- 非公開のブックマークのフォルダとメモ (#219) ----
// 一覧は公式のブックマークから作る。付加情報は表示を足すだけで、読めなくても公式の一覧はそのまま出す
const settings = useSettingsStore()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()

const privateOn = computed(() => kind === 'bookmarks' && settings.features.privateBookmarks)
const did = computed(() => accounts.activeDid)
const pbState = computed(() => (privateOn.value && did.value ? privateBookmarkState(did.value) : null))
const folderFilter = ref<FolderFilter>('all')

const shownItems = computed(() => {
  const st = pbState.value
  if (!st || folderFilter.value === 'all') return items.value
  return items.value.filter((item) => matchesFolder(st, item.post.uri, folderFilter.value))
})
const shownEmptyText = computed(() =>
  pbState.value && folderFilter.value !== 'all' ? t('bookmarks.private.emptyFolder') : emptyText.value,
)

async function loadPrivate(force = false) {
  const current = did.value
  if (!privateOn.value || !current) return
  try {
    await loadPrivateBookmarks(useAgent(), current, force)
  } catch (e) {
    // 理由は注意書き (SpaceNotice) と読み込みの失敗の表示に出す。分からないエラーだけトーストにする
    if (!(e instanceof SpaceUnavailableError)) catchError(e)
  }
}

watch([privateOn, did], () => loadPrivate(), { immediate: true })

// 絞り込んでいたフォルダが消えたら「すべて」に戻す
watch(
  () => pbState.value?.folders,
  (folders) => {
    const f = folderFilter.value
    if (folders && f !== 'all' && f !== 'none' && !folders.some((x) => x.rkey === f)) folderFilter.value = 'all'
  },
)

const foldersOpen = ref(false)
const editorOpen = ref(false)
const editingSubject = ref<string | null>(null)
const saving = ref(false)

/** 編集を開いたときのフォルダとメモ (保存では、これから変えた項目だけを送る) */
let editingOpened: { folder?: string; note?: string } = {}

function openEditor(subject: string) {
  if (saving.value) return
  const info = did.value ? privateBookmarkState(did.value).infos[subject] : undefined
  editingOpened = { folder: info?.folder, note: info?.note }
  editingSubject.value = subject
  editorOpen.value = true
}

async function saveEditor(changes: { folder: string | null; note: string }) {
  // 開いたときの投稿とアカウントで保存する (保存中に画面やアカウントが変わっても、別の投稿・アカウントに付けない)
  const subject = editingSubject.value
  const owner = did.value
  if (!subject || !owner || saving.value) return
  saving.value = true
  try {
    // 開いたときから変えた項目だけを送る (変えていない項目は、サーバーの今の値を使う)
    const diff: { folder?: string | null; note?: string } = {}
    if ((changes.folder ?? undefined) !== editingOpened.folder) diff.folder = changes.folder
    if (changes.note !== (editingOpened.note ?? '')) diff.note = changes.note
    await saveBookmarkInfo(useAgent(), owner, subject, diff)
    editorOpen.value = false
    toast.success(t('common.saved'))
  } catch (e) {
    if (!(e instanceof SpaceUnavailableError)) catchError(e)
  } finally {
    saving.value = false
  }
}
</script>
