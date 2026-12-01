<template>
  <div class="page">
    <PageHeader :title="list ? list.name : $t('lists.title')">
      <template v-if="list" #actions>
        <FeedViewMenu v-if="!modList" :feed-key="feedKey" />
        <v-menu>
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" icon="mdi-dots-horizontal" variant="text" :aria-label="$t('post.more')" />
          </template>
          <v-list density="compact">
            <v-list-item prepend-icon="mdi-link-variant" :title="$t('post.copyLink')" @click="copyLink" />
            <template v-if="isMine">
              <v-list-item prepend-icon="mdi-pencil-outline" :title="$t('lists.edit')" @click="editing = true" />
              <v-list-item prepend-icon="mdi-delete-outline" :title="$t('lists.delete')" @click="confirm = 'delete'" />
            </template>
          </v-list>
        </v-menu>
      </template>
    </PageHeader>

    <v-alert v-if="loadError" type="error" variant="tonal" class="ma-4">{{ loadError }}</v-alert>
    <div v-else-if="!list" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
    </div>

    <template v-else>
      <section class="list-head">
        <div class="list-head__icon" aria-hidden="true">
          <img v-if="list.avatar" :src="list.avatar" alt="" />
          <v-icon v-else :icon="modList ? 'mdi-shield-account-outline' : 'mdi-format-list-bulleted'" size="32" />
        </div>
        <div class="list-head__body">
          <h2 class="list-head__name">{{ list.name }}</h2>
          <p class="list-head__by">
            {{ modList ? $t('lists.mod') : $t('lists.curate') }} ·
            <i18n-t keypath="lists.byLink" tag="span">
              <template #user>
                <router-link :to="profileRoute(list.creator.handle)">{{ list.creator.displayName || list.creator.handle }}</router-link>
              </template>
            </i18n-t>
          </p>
        </div>
      </section>
      <div class="px-4 pb-3">
        <RichTextView v-if="list.description" :text="list.description" :facets="list.descriptionFacets" />
        <p v-if="list.listItemCount !== undefined" class="list-head__stats">
          {{ $t('lists.memberCount', { n: formatCount(list.listItemCount, locale) }) }}
        </p>
        <template v-if="modList">
          <v-alert v-if="list.viewer?.muted || list.viewer?.blocked" type="info" variant="tonal" density="compact" class="mb-2">
            {{ list.viewer?.blocked ? $t('lists.youBlock') : $t('lists.youMute') }}
          </v-alert>
          <div class="list-head__actions">
            <v-btn
              variant="outlined"
              :prepend-icon="list.viewer?.muted ? 'mdi-volume-high' : 'mdi-volume-off'"
              :loading="busy === 'mute'"
              @click="list.viewer?.muted ? toggleMuteList() : (confirm = 'mute')"
            >
              {{ list.viewer?.muted ? $t('lists.unmuteList') : $t('lists.muteList') }}
            </v-btn>
            <v-btn
              variant="outlined"
              color="error"
              :prepend-icon="list.viewer?.blocked ? 'mdi-account-lock-open' : 'mdi-account-cancel'"
              :loading="busy === 'block'"
              @click="list.viewer?.blocked ? toggleBlockList() : (confirm = 'block')"
            >
              {{ list.viewer?.blocked ? $t('lists.unblockList') : $t('lists.blockList') }}
            </v-btn>
          </div>
        </template>
      </div>

      <v-tabs v-if="!modList" v-model="tab" :aria-label="$t('lists.tabsLabel')">
        <v-tab value="posts">{{ $t('lists.posts') }}</v-tab>
        <v-tab value="members">{{ $t('lists.members') }}</v-tab>
      </v-tabs>

      <FeedList
        v-if="tab === 'posts' && !modList"
        :items="posts"
        :loading="postsLoading"
        :done="postsDone"
        :error="postsError"
        :view-prefs="viewPrefsForFeed({ type: 'list', value: uri })"
        @load="loadPosts"
        @deleted="(uri) => removePost((i) => i.post.uri === uri)"
      />
      <template v-else>
        <div v-if="isMine" class="pa-3 add-member">
          <v-text-field
            v-model="query"
            :label="$t('lists.addMembers')"
            prepend-inner-icon="mdi-magnify"
            clearable
            hide-details
            autocomplete="off"
          />
          <v-list v-if="results.length" lines="two" class="border rounded mt-1" :aria-label="$t('lists.searchResults')">
            <v-list-item
              v-for="a in results"
              :key="a.did"
              :title="a.displayName || a.handle"
              :subtitle="`@${a.handle}`"
              :disabled="adding === a.did"
              @click="addMember(a)"
            >
              <template #prepend><UserAvatar :profile="a" :size="40" :link="false" class="mr-3" /></template>
              <template #append>
                <v-icon :icon="memberDids.has(a.did) ? 'mdi-checkbox-marked' : 'mdi-plus'" />
              </template>
            </v-list-item>
          </v-list>
        </div>
        <ActorItem v-for="m in members" :key="m.uri" :actor="m.subject">
          <template v-if="isMine" #append>
            <v-btn
              icon="mdi-close"
              size="small"
              variant="text"
              :loading="removing === m.uri"
              :aria-label="$t('lists.removeMember', { name: m.subject.handle })"
              @click="removeMember(m)"
            />
          </template>
        </ActorItem>
        <InfiniteLoader
          :loading="membersLoading"
          :done="membersDone"
          :error="membersError"
          :empty="members.length === 0"
          :empty-text="$t('lists.noMembers')"
          @load="loadMembers"
        />
      </template>
    </template>

    <ListEditDialog v-model="editing" :list="list" @saved="onSaved" />

    <v-dialog :model-value="confirm !== null" max-width="420" @update:model-value="(v) => !v && (confirm = null)">
      <v-card :title="confirmTitle" :text="confirmText">
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirm = null">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" :loading="busy !== null" @click="onConfirm">{{ $t('common.ok') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useClipboard, watchDebounced } from '@vueuse/core'
import { AtUri } from '@atproto/api'
import type { AppBskyGraphDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import FeedList from '@/components/post/FeedList.vue'
import FeedViewMenu from '@/components/post/FeedViewMenu.vue'
import { feedViewKey, viewPrefsForFeed } from '@/lib/repostFilter'
import ListEditDialog from '@/components/lists/ListEditDialog.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { formatCount } from '@/lib/format'
import { paramString, profileRoute } from '@/lib/uri'
import { addToList, deleteList, isModList, listUri, listWebUrl, removeFromList } from '@/lib/lists'
import type { ListView } from '@/lib/lists'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { FeedViewPost, ProfileViewBasic } from '@/types'

type Tab = 'posts' | 'members'
type Member = AppBskyGraphDefs.ListItemView

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()
const { copy } = useClipboard({ legacy: true })

// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const handle = paramString(route.params.handle)
const rkey = paramString(route.params.rkey)

const list = ref<ListView | null>(null)
const uri = ref('')
const loadError = ref('')
const tab = ref<Tab>('posts')
const editing = ref(false)
const confirm = ref<'delete' | 'mute' | 'block' | null>(null)
const busy = ref<'delete' | 'mute' | 'block' | null>(null)

const modList = computed(() => (list.value ? isModList(list.value) : false))
const isMine = computed(() => list.value?.creator.did === accounts.activeDid)
// リストのタイムラインのリポスト・引用の切り替え (#104)
const feedKey = computed(() => (uri.value ? feedViewKey({ type: 'list', value: uri.value }) : null))

const {
  items: posts,
  loading: postsLoading,
  done: postsDone,
  error: postsError,
  loadMore: loadPosts,
  remove: removePost,
} = useFeed<FeedViewPost>(async (cursor) => {
  if (!uri.value) return { items: [] }
  const { data } = await useAgent().app.bsky.feed.getListFeed({ list: uri.value, cursor, limit: 30 })
  return { items: data.feed, cursor: data.cursor }
})

const {
  items: members,
  loading: membersLoading,
  done: membersDone,
  error: membersError,
  loadMore: loadMembers,
  remove: removeMemberItem,
} = useFeed<Member>(
  async (cursor) => {
    if (!uri.value) return { items: [] }
    const { data } = await useAgent().app.bsky.graph.getList({ list: uri.value, cursor, limit: 50 })
    if (!cursor) list.value = data.list
    return { items: data.items, cursor: data.cursor }
  },
  { keyOf: (m) => m.uri },
)
const memberDids = computed(() => new Set(members.value.map((m) => m.subject.did)))

async function load() {
  try {
    const agent = useAgent()
    const did = handle.startsWith('did:') ? handle : (await agent.resolveHandle({ handle })).data.did
    uri.value = listUri(did, rkey)
    await loadMembers()
    if (membersError.value) throw new Error(membersError.value)
    if (list.value && isModList(list.value)) tab.value = 'members'
    else loadPosts()
  } catch (e) {
    loadError.value = asError(e).message ?? String(e)
  }
}

// ---- メンバーの追加・削除 (自分のリストのみ) ----
const query = ref('')
const results = ref<ProfileViewBasic[]>([])
const adding = ref<string | null>(null)
const removing = ref<string | null>(null)

watchDebounced(
  query,
  async (q) => {
    const term = (q ?? '').trim()
    if (!term) {
      results.value = []
      return
    }
    try {
      const { data } = await useAgent().app.bsky.actor.searchActorsTypeahead({ q: term, limit: 8 })
      results.value = data.actors
    } catch {
      results.value = []
    }
  },
  { debounce: 300 },
)

async function addMember(actor: ProfileViewBasic) {
  const myDid = accounts.activeDid
  if (!myDid || !list.value || memberDids.value.has(actor.did)) return
  adding.value = actor.did
  try {
    const itemUri = await addToList(myDid, list.value.uri, actor.did)
    // 検索結果は profileViewBasic なので、一覧の表示に使う項目だけを移す
    const { did, handle, displayName, avatar, viewer, labels, verification } = actor
    members.value.unshift({ uri: itemUri, subject: { did, handle, displayName, avatar, viewer, labels, verification } })
    if (list.value.listItemCount !== undefined) list.value.listItemCount++
    toast.success(t('lists.added', { list: list.value.name }))
  } catch (e) {
    catchError(e)
  } finally {
    adding.value = null
  }
}

async function removeMember(m: Member) {
  const myDid = accounts.activeDid
  if (!myDid || !list.value) return
  removing.value = m.uri
  try {
    await removeFromList(myDid, m.uri)
    removeMemberItem((i) => i.uri === m.uri)
    if (list.value.listItemCount) list.value.listItemCount--
    toast.success(t('lists.removed', { list: list.value.name }))
  } catch (e) {
    catchError(e)
  } finally {
    removing.value = null
  }
}

// ---- モデレーションリストの購読 (ミュート / ブロック) ----
const confirmTitle = computed(() =>
  confirm.value === 'delete' ? t('lists.delete') : confirm.value === 'block' ? t('lists.blockList') : t('lists.muteList'),
)
const confirmText = computed(() =>
  confirm.value === 'delete'
    ? t('lists.deleteConfirm')
    : confirm.value === 'block'
      ? t('lists.blockListConfirm')
      : t('lists.muteListConfirm'),
)

async function toggleMuteList() {
  const l = list.value
  if (!l) return
  busy.value = 'mute'
  try {
    const agent = useAgent()
    if (l.viewer?.muted) await agent.unmuteModList(l.uri)
    else await agent.muteModList(l.uri)
    l.viewer = { ...(l.viewer ?? {}), muted: !l.viewer?.muted }
    toast.success(t(l.viewer.muted ? 'lists.listMuted' : 'lists.listUnmuted'))
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = null
  }
}

async function toggleBlockList() {
  const l = list.value
  const myDid = accounts.activeDid
  if (!l || !myDid) return
  busy.value = 'block'
  try {
    const agent = useAgent()
    const blocked = l.viewer?.blocked
    if (blocked) {
      await agent.app.bsky.graph.listblock.delete({ repo: myDid, rkey: new AtUri(blocked).rkey })
      l.viewer = { ...(l.viewer ?? {}), blocked: undefined }
    } else {
      const res = await agent.blockModList(l.uri)
      l.viewer = { ...(l.viewer ?? {}), blocked: res.uri }
    }
    toast.success(t(l.viewer.blocked ? 'lists.listBlocked' : 'lists.listUnblocked'))
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = null
  }
}

async function onDelete() {
  const myDid = accounts.activeDid
  const l = list.value
  if (!myDid || !l) return
  busy.value = 'delete'
  try {
    await deleteList(myDid, l.uri)
    toast.success(t('lists.deleted'))
    router.replace({ name: 'lists' })
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = null
  }
}

async function onConfirm() {
  const action = confirm.value
  if (action === 'delete') await onDelete()
  else if (action === 'mute') await toggleMuteList()
  else if (action === 'block') await toggleBlockList()
  confirm.value = null
}

async function onSaved() {
  toast.success(t('common.saved'))
  try {
    const { data } = await useAgent().app.bsky.graph.getList({ list: uri.value, limit: 1 })
    list.value = data.list
  } catch {
    // 再取得に失敗しても表示中の内容はそのまま
  }
}

async function copyLink() {
  if (!list.value) return
  await copy(listWebUrl(list.value))
  toast.success(t('common.copied'))
}

onMounted(load)
</script>

<style scoped>
.list-head {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 16px;
}

.list-head__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  background: var(--redocean-sunset);
  color: #fff;
}

.list-head__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.list-head__body {
  min-width: 0;
}

.list-head__name {
  margin: 0;
  font-size: var(--font-size-24, 1.5rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.list-head__by {
  margin: 0;
  color: var(--dads-text-sub);
}

.list-head__stats {
  margin: 8px 0 12px;
  color: var(--dads-text-sub);
  font-size: var(--font-size-14);
}

.list-head__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.add-member {
  border-bottom: 1px solid var(--dads-divider);
}
</style>
