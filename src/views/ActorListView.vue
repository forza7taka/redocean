<template>
  <div class="page">
    <PageHeader :title="title" />
    <ActorItem v-for="a in items" :key="a.did" :actor="a" />
    <InfiniteLoader :loading="loading" :done="done" :empty="items.length === 0" @load="loadMore" />
  </div>
</template>

<script setup>
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'

// followers / follows / mutes / blocks / suggestions を共通で表示する
const route = useRoute()
const { t } = useI18n()
const kind = route.meta.kind

const title = computed(() => {
  const handle = route.params.handle
  switch (kind) {
    case 'followers':
      return t('profile.followersOf', { handle })
    case 'follows':
      return t('profile.followsOf', { handle })
    default:
      return t(`nav.${kind}`)
  }
})

async function fetchPage(cursor) {
  const agent = useAgent()
  const actor = route.params.handle
  const params = { cursor, limit: 50 }
  switch (kind) {
    case 'followers': {
      const { data } = await agent.getFollowers({ ...params, actor })
      return { items: data.followers, cursor: data.cursor }
    }
    case 'follows': {
      const { data } = await agent.getFollows({ ...params, actor })
      return { items: data.follows, cursor: data.cursor }
    }
    case 'mutes': {
      const { data } = await agent.app.bsky.graph.getMutes(params)
      return { items: data.mutes, cursor: data.cursor }
    }
    case 'blocks': {
      const { data } = await agent.app.bsky.graph.getBlocks(params)
      return { items: data.blocks, cursor: data.cursor }
    }
    default: {
      const { data } = await agent.getSuggestions(params)
      return { items: data.actors, cursor: data.cursor }
    }
  }
}

const { items, loading, done, loadMore } = useFeed(fetchPage, { keyOf: (a) => a.did })
onMounted(loadMore)
</script>
