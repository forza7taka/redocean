<template>
  <div class="page">
    <PageHeader :title="$t('lists.title')">
      <template #actions>
        <v-btn v-if="smAndUp" color="primary" variant="flat" prepend-icon="mdi-plus" @click="editing = true">{{
          $t('lists.create')
        }}</v-btn>
        <v-btn
          v-else
          color="primary"
          variant="flat"
          icon="mdi-plus"
          size="small"
          :aria-label="$t('lists.create')"
          @click="editing = true"
        />
      </template>
    </PageHeader>

    <v-tabs v-model="tab" :aria-label="$t('lists.tabsLabel')">
      <v-tab value="mine">{{ $t('lists.mine') }}</v-tab>
      <v-tab value="muted">{{ $t('lists.muted') }}</v-tab>
      <v-tab value="blocked">{{ $t('lists.blocked') }}</v-tab>
    </v-tabs>

    <ListCard v-for="l in items" :key="l.uri" :list="l" />
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" :empty-text="emptyText" @load="loadMore" />

    <ListEditDialog v-model="editing" @saved="onCreated" />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import { useI18n } from 'vue-i18n'
import { AtUri } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import ListCard from '@/components/lists/ListCard.vue'
import ListEditDialog from '@/components/lists/ListEditDialog.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { ListView } from '@/lib/lists'
import { useAccountsStore } from '@/stores/accounts'
import { useToast } from '@/common/toast'

type Tab = 'mine' | 'muted' | 'blocked'

const { smAndUp } = useDisplay()
const { t } = useI18n()
const router = useRouter()
const accounts = useAccountsStore()
const toast = useToast()
const tab = ref<Tab>('mine')
const editing = ref(false)

const emptyText = computed(() => t(tab.value === 'mine' ? 'lists.none' : tab.value === 'muted' ? 'lists.noneMuted' : 'lists.noneBlocked'))

const { items, loading, done, error, loadMore, reset } = useFeed<ListView>(
  async (cursor) => {
    const agent = useAgent()
    if (tab.value === 'muted') {
      const { data } = await agent.app.bsky.graph.getListMutes({ cursor, limit: 50 })
      return { items: data.lists, cursor: data.cursor }
    }
    if (tab.value === 'blocked') {
      const { data } = await agent.app.bsky.graph.getListBlocks({ cursor, limit: 50 })
      return { items: data.lists, cursor: data.cursor }
    }
    const actor = accounts.activeDid
    if (!actor) return { items: [] }
    // スターターパック用の referencelist は除く
    const { data } = await agent.app.bsky.graph.getLists({ actor, cursor, limit: 50, purposes: ['curatelist', 'modlist'] })
    return { items: data.lists, cursor: data.cursor }
  },
  { keyOf: (l) => l.uri },
)

function onCreated(uri: string) {
  toast.success(t('lists.created'))
  const u = new AtUri(uri)
  router.push({ name: 'list', params: { handle: accounts.active?.handle || u.host, rkey: u.rkey } })
}

watch(tab, () => reset())
onMounted(reset)
// 他の画面でリストを作成・削除して戻ってきたときに取り直す
let activatedOnce = false
onActivated(() => {
  if (!activatedOnce) {
    activatedOnce = true
    return
  }
  reset()
})
</script>
