<template>
  <div class="page">
    <PageHeader :title="isNew ? $t('starterPack.create') : $t('starterPack.edit')">
      <template #actions>
        <v-btn color="primary" variant="flat" :loading="saving" :disabled="!canSave" @click="save">{{ $t('common.save') }}</v-btn>
      </template>
    </PageHeader>

    <div v-if="loading" class="d-flex justify-center pa-8">
      <v-progress-circular indeterminate color="primary" :aria-label="$t('common.loading')" />
    </div>
    <v-form v-else class="pa-4" @submit.prevent="save">
      <p class="text-medium-emphasis mb-4">{{ $t('starterPack.help') }}</p>
      <v-text-field
        v-model="name"
        :label="$t('starterPack.name')"
        :counter="MAX_NAME_GRAPHEMES"
        :rules="[(v) => !!v.trim() || $t('common.required'), (v) => graphemes(v) <= MAX_NAME_GRAPHEMES || $t('common.tooLong')]"
      />
      <v-textarea
        v-model="description"
        :label="$t('starterPack.description')"
        :counter="MAX_DESCRIPTION_GRAPHEMES"
        :rules="[(v) => graphemes(v) <= MAX_DESCRIPTION_GRAPHEMES || $t('common.tooLong')]"
        rows="3"
        auto-grow
      />

      <h2 class="section-title">{{ $t('starterPack.members') }} ({{ members.length + 1 }} / {{ MAX_MEMBERS }})</h2>
      <v-text-field
        v-model="query"
        :label="$t('starterPack.addMembers')"
        prepend-inner-icon="mdi-magnify"
        clearable
        hide-details
        autocomplete="off"
      />
      <v-list v-if="results.length" lines="two" class="border rounded mt-1" :aria-label="$t('starterPack.searchResults')">
        <v-list-item
          v-for="a in results"
          :key="a.did"
          :title="a.displayName || a.handle"
          :subtitle="`@${a.handle}`"
          :disabled="!isMember(a) && full"
          @click="toggle(a)"
        >
          <template #prepend><UserAvatar :profile="a" :size="40" :link="false" class="mr-3" /></template>
          <template #append>
            <v-icon :icon="isMember(a) ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'" />
          </template>
        </v-list-item>
      </v-list>
      <p class="text-medium-emphasis text-body-small mt-2">{{ $t('starterPack.selfIncluded') }}</p>
      <ul class="member-list">
        <li v-for="m in members" :key="m.did" class="member-list__item">
          <UserAvatar :profile="m" :size="32" :link="false" />
          <span class="member-list__name"
            >{{ m.displayName || m.handle }} <span class="text-medium-emphasis">@{{ m.handle }}</span></span
          >
          <v-btn
            icon="mdi-close"
            size="small"
            variant="text"
            :aria-label="$t('starterPack.removeMember', { name: m.handle })"
            @click="toggle(m)"
          />
        </li>
      </ul>

      <h2 class="section-title">{{ $t('starterPack.feeds') }} ({{ feeds.length }} / {{ MAX_FEEDS }})</h2>
      <p class="text-medium-emphasis text-body-small">{{ $t('starterPack.feedsHelp') }}</p>
      <p v-if="savedFeeds.length === 0" class="text-medium-emphasis">{{ $t('starterPack.noSavedFeeds') }}</p>
      <v-checkbox
        v-for="f in savedFeeds"
        :key="f.uri"
        v-model="feeds"
        :value="f.uri"
        :label="f.displayName"
        :disabled="!feeds.includes(f.uri) && feeds.length >= MAX_FEEDS"
        density="compact"
        hide-details
      />
    </v-form>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { watchDebounced } from '@vueuse/core'
import { AtUri, RichText } from '@atproto/api'
import type { AppBskyFeedDefs } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { paramString } from '@/lib/uri'
import {
  MAX_DESCRIPTION_GRAPHEMES,
  MAX_FEEDS,
  MAX_MEMBERS,
  MAX_NAME_GRAPHEMES,
  createStarterPack,
  fetchMembers,
  starterPackRecord,
  starterPackUri,
  updateStarterPack,
} from '@/lib/starterPack'
import { useAccountsStore } from '@/stores/accounts'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import type { AnyProfileView } from '@/types'

type Member = Pick<AnyProfileView, 'did' | 'handle' | 'displayName' | 'avatar'> & AnyProfileView

const route = useRoute()
const router = useRouter()
const accounts = useAccountsStore()
const bsky = useBskyStore()
const { catchError } = useCatchError()

// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const rkey = paramString(route.params.rkey)
const isNew = !rkey

const loading = ref(!isNew)
const saving = ref(false)
const name = ref('')
const description = ref('')
const members = ref<Member[]>([])
const feeds = ref<string[]>([])
const savedFeeds = ref<AppBskyFeedDefs.GeneratorView[]>([])
const query = ref('')
const results = ref<Member[]>([])

const graphemes = (v: string) => new RichText({ text: v ?? '' }).graphemeLength
const isMember = (a: { did: string }) => members.value.some((m) => m.did === a.did)
// 作成者自身を含めて上限まで
const full = computed(() => members.value.length + 1 >= MAX_MEMBERS)
const canSave = computed(
  () =>
    !saving.value &&
    !loading.value &&
    name.value.trim().length > 0 &&
    graphemes(name.value) <= MAX_NAME_GRAPHEMES &&
    graphemes(description.value) <= MAX_DESCRIPTION_GRAPHEMES,
)

function toggle(a: Member) {
  if (isMember(a)) members.value = members.value.filter((m) => m.did !== a.did)
  else if (!full.value) members.value = [...members.value, a]
}

watchDebounced(
  query,
  async (q) => {
    const term = (q ?? '').trim()
    if (!term) {
      results.value = []
      return
    }
    try {
      const { data } = await useAgent().searchActorsTypeahead({ q: term, limit: 10 })
      results.value = data.actors.filter((a) => a.did !== accounts.activeDid)
    } catch (e) {
      catchError(e)
    }
  },
  { debounce: 250 },
)

/** 保存済みのカスタムフィード (おすすめフィードの候補) */
async function loadSavedFeeds(extra: string[]) {
  const uris = [...new Set([...bsky.savedFeeds.filter((f) => f.type === 'feed').map((f) => f.value), ...extra])]
  if (uris.length === 0) return
  const { data } = await useAgent().app.bsky.feed.getFeedGenerators({ feeds: uris.slice(0, 100) })
  savedFeeds.value = data.feeds
}

async function loadExisting() {
  const myDid = accounts.activeDid
  if (!myDid) return
  const { data } = await useAgent().app.bsky.graph.getStarterPack({ starterPack: starterPackUri(myDid, rkey) })
  const record = starterPackRecord(data.starterPack)
  name.value = record.name
  description.value = record.description ?? ''
  feeds.value = (record.feeds ?? []).map((f) => f.uri)
  members.value = (await fetchMembers(record.list)).map((i) => i.subject).filter((m) => m.did !== myDid)
}

async function save() {
  const myDid = accounts.activeDid
  if (!canSave.value || !myDid) return
  saving.value = true
  try {
    const input = { name: name.value, description: description.value, members: members.value.map((m) => m.did), feeds: feeds.value }
    let uri: string
    if (isNew) {
      uri = await createStarterPack(myDid, input)
    } else {
      uri = starterPackUri(myDid, rkey)
      await updateStarterPack(myDid, uri, input)
    }
    const handle = accounts.active?.handle ?? myDid
    router.replace({ name: 'starterPack', params: { handle, rkey: new AtUri(uri).rkey }, query: { t: Date.now() } })
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  try {
    if (!isNew) await loadExisting()
    await loadSavedFeeds(feeds.value)
  } catch (e) {
    catchError(e)
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.section-title {
  margin: 24px 0 8px;
  font-size: var(--font-size-18, 1.125rem);
}

.member-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
}

.member-list__item {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 4px 0;
  border-bottom: 1px solid var(--dads-divider);
}

.member-list__name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
