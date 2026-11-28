<template>
  <div class="page">
    <PageHeader :title="pack ? record?.name : $t('starterPack.title')">
      <template v-if="pack" #actions>
        <v-menu>
          <template #activator="{ props: menuProps }">
            <v-btn v-bind="menuProps" icon="mdi-dots-horizontal" variant="text" :aria-label="$t('post.more')" />
          </template>
          <v-list density="compact">
            <v-list-item prepend-icon="mdi-link-variant" :title="$t('post.copyLink')" @click="copyLink" />
            <template v-if="isMine">
              <v-list-item
                prepend-icon="mdi-pencil-outline"
                :title="$t('starterPack.edit')"
                :to="{ name: 'starterPackEdit', params: { rkey } }"
              />
              <v-list-item prepend-icon="mdi-delete-outline" :title="$t('starterPack.delete')" @click="confirmDelete = true" />
            </template>
          </v-list>
        </v-menu>
      </template>
    </PageHeader>

    <v-alert v-if="error" type="error" variant="tonal" class="ma-4">{{ error }}</v-alert>
    <div v-else-if="!pack" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
    </div>

    <template v-else>
      <section class="sp-head">
        <div class="sp-head__icon" aria-hidden="true"><v-icon icon="mdi-account-multiple-plus" size="32" /></div>
        <div class="sp-head__body">
          <h2 class="sp-head__name">{{ record?.name }}</h2>
          <p class="sp-head__by">
            <i18n-t keypath="starterPack.byLink" tag="span">
              <template #user>
                <router-link :to="profileRoute(pack.creator.handle)">{{ pack.creator.displayName || pack.creator.handle }}</router-link>
              </template>
            </i18n-t>
          </p>
        </div>
      </section>
      <div class="px-4 pb-2">
        <RichTextView v-if="record?.description" :text="record.description" :facets="record.descriptionFacets" />
        <p class="sp-head__stats">
          <span>{{ $t('starterPack.memberCount', { n: formatCount(pack.list?.listItemCount ?? members.length, locale) }) }}</span>
          <span v-if="pack.joinedAllTimeCount">{{ $t('starterPack.joined', { n: formatCount(pack.joinedAllTimeCount, locale) }) }}</span>
          <span v-if="pack.joinedWeekCount">{{ $t('starterPack.joinedWeek', { n: formatCount(pack.joinedWeekCount, locale) }) }}</span>
        </p>
        <v-btn
          v-if="membersLoaded"
          color="primary"
          variant="flat"
          block
          prepend-icon="mdi-account-multiple-plus"
          :loading="following"
          :disabled="unfollowed === 0"
          @click="onFollowAll"
        >
          {{ unfollowed === 0 ? $t('starterPack.allFollowed') : $t('starterPack.followAll', { n: unfollowed }) }}
        </v-btn>
      </div>

      <v-tabs v-model="tab" :aria-label="$t('starterPack.tabsLabel')">
        <v-tab value="members">{{ $t('starterPack.members') }}</v-tab>
        <v-tab v-if="pack.feeds?.length" value="feeds">{{ $t('starterPack.feeds') }}</v-tab>
        <v-tab v-if="pack.list" value="posts">{{ $t('starterPack.posts') }}</v-tab>
      </v-tabs>

      <template v-if="tab === 'members'">
        <ActorItem v-for="m in members" :key="m.did" :actor="m" />
        <InfiniteLoader :loading="!membersLoaded" :done="membersLoaded" :empty="membersLoaded && members.length === 0" />
      </template>
      <template v-else-if="tab === 'feeds'">
        <FeedGeneratorItem v-for="f in pack.feeds" :key="f.uri" :feed="f" />
      </template>
      <FeedList
        v-else
        :items="posts"
        :loading="postsLoading"
        :done="postsDone"
        :error="postsError"
        @load="loadPosts"
        @deleted="(uri) => removePost((i) => i.post.uri === uri)"
      />
    </template>

    <v-dialog v-model="confirmDelete" max-width="420">
      <v-card :title="$t('starterPack.delete')" :text="$t('starterPack.deleteConfirm')">
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmDelete = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" :loading="deleting" @click="onDelete">{{ $t('post.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import FeedGeneratorItem from '@/components/common/FeedGeneratorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import RichTextView from '@/components/post/RichTextView.vue'
import FeedList from '@/components/post/FeedList.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import { formatCount } from '@/lib/format'
import { paramString, profileRoute } from '@/lib/uri'
import { deleteStarterPack, fetchMembers, followAll, starterPackRecord, starterPackUri, starterPackWebUrl } from '@/lib/starterPack'
import type { StarterPackView } from '@/lib/starterPack'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { FeedViewPost, ProfileView } from '@/types'

type Tab = 'members' | 'feeds' | 'posts'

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

const pack = ref<StarterPackView | null>(null)
const error = ref('')
const members = ref<ProfileView[]>([])
const membersLoaded = ref(false)
const tab = ref<Tab>('members')
const following = ref(false)
const confirmDelete = ref(false)
const deleting = ref(false)

const record = computed(() => (pack.value ? starterPackRecord(pack.value) : null))
const isMine = computed(() => pack.value?.creator.did === accounts.activeDid)
const unfollowed = computed(
  () =>
    members.value.filter((m) => m.did !== accounts.activeDid && !m.viewer?.following && !m.viewer?.blocking && !m.viewer?.blockedBy).length,
)

const {
  items: posts,
  loading: postsLoading,
  done: postsDone,
  error: postsError,
  loadMore: loadPosts,
  remove: removePost,
} = useFeed<FeedViewPost>(async (cursor) => {
  const list = pack.value?.list?.uri
  if (!list) return { items: [] }
  const { data } = await useAgent().app.bsky.feed.getListFeed({ list, cursor, limit: 30 })
  return { items: data.feed, cursor: data.cursor }
})

async function load() {
  try {
    const agent = useAgent()
    const did = handle.startsWith('did:') ? handle : (await agent.resolveHandle({ handle })).data.did
    const { data } = await agent.app.bsky.graph.getStarterPack({ starterPack: starterPackUri(did, rkey) })
    pack.value = data.starterPack
    if (data.starterPack.list) {
      members.value = (await fetchMembers(data.starterPack.list.uri)).map((i) => i.subject)
    }
    membersLoaded.value = true
  } catch (e) {
    error.value = asError(e).message ?? String(e)
  }
}

async function onFollowAll() {
  const myDid = accounts.activeDid
  if (!pack.value || !myDid) return
  following.value = true
  try {
    const n = await followAll(myDid, pack.value, members.value)
    // フォロー状態を取り直す
    members.value = (await fetchMembers(pack.value.list!.uri)).map((i) => i.subject)
    toast.success(t('starterPack.followedN', { n }))
  } catch (e) {
    catchError(e)
  } finally {
    following.value = false
  }
}

async function copyLink() {
  if (!pack.value) return
  await copy(starterPackWebUrl(pack.value))
  toast.success(t('common.copied'))
}

async function onDelete() {
  const myDid = accounts.activeDid
  if (!pack.value || !myDid) return
  deleting.value = true
  try {
    await deleteStarterPack(myDid, pack.value)
    confirmDelete.value = false
    toast.success(t('starterPack.deleted'))
    router.replace({ name: 'profile', params: { handle: pack.value.creator.handle } })
  } catch (e) {
    catchError(e)
  } finally {
    deleting.value = false
  }
}

watch(tab, (v) => {
  if (v === 'posts' && posts.value.length === 0) loadPosts()
})
onMounted(load)
</script>

<style scoped>
.sp-head {
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 16px;
}

.sp-head__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  border-radius: 12px;
  background: var(--redocean-sunset);
  color: #fff;
}

.sp-head__body {
  min-width: 0;
}

.sp-head__name {
  margin: 0;
  font-size: var(--font-size-24, 1.5rem);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.sp-head__by {
  margin: 0;
  color: var(--dads-text-sub);
}

.sp-head__stats {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin: 8px 0 12px;
  color: var(--dads-text-sub);
  font-size: var(--font-size-14);
}
</style>
