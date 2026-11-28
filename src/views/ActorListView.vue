<template>
  <div class="page">
    <PageHeader :title="title" />
    <ActorItem v-for="a in items" :key="a.did" :actor="a" />
    <InfiniteLoader :loading="loading" :done="done" :error="error" :empty="items.length === 0" @load="loadMore" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import ActorItem from '@/components/common/ActorItem.vue'
import InfiniteLoader from '@/components/common/InfiniteLoader.vue'
import { useAgent } from '@/lib/agent'
import { useFeed } from '@/lib/useFeed'
import type { FeedPage } from '@/lib/useFeed'
import { paramString } from '@/lib/uri'
import type { ProfileView } from '@/types'

// followers / follows / mutes / blocks / suggestions を共通で表示する
const route = useRoute()
const { t } = useI18n()
// KeepAlive で画面ごとにインスタンスが分かれるため、対象は生成時に一度だけ読む
const kind = String(route.meta.kind ?? 'suggestions')
const actor = paramString(route.params.handle)
const postUri = paramString(route.params.uri)

const title = computed(() => {
  const handle = actor
  switch (kind) {
    case 'followers':
      return t('profile.followersOf', { handle })
    case 'follows':
      return t('profile.followsOf', { handle })
    case 'knownFollowers':
      return t('profile.knownFollowersTitle')
    case 'postLikes':
      return t('post.likedBy')
    case 'postReposts':
      return t('post.repostedByList')
    default:
      return t(`nav.${kind}`)
  }
})

async function fetchPage(cursor?: string): Promise<FeedPage<ProfileView>> {
  const agent = useAgent()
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
    case 'knownFollowers': {
      const { data } = await agent.app.bsky.graph.getKnownFollowers({ ...params, actor })
      return { items: data.followers, cursor: data.cursor }
    }
    case 'postLikes': {
      const { data } = await agent.app.bsky.feed.getLikes({ ...params, uri: postUri })
      return { items: data.likes.map((l) => l.actor), cursor: data.cursor }
    }
    case 'postReposts': {
      const { data } = await agent.app.bsky.feed.getRepostedBy({ ...params, uri: postUri })
      return { items: data.repostedBy, cursor: data.cursor }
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

const { items, loading, done, error, loadMore } = useFeed(fetchPage, { keyOf: (a) => a.did })
onMounted(loadMore)
</script>
