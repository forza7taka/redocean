<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('feeds.manage')">
      <template #actions>
        <v-btn color="primary" variant="flat" :disabled="!dirty" :loading="saving" @click="save">{{ $t('common.save') }}</v-btn>
      </template>
    </PageHeader>
    <p class="pa-4 text-body-medium mb-0">{{ $t('feeds.manageHelp') }}</p>
    <v-list>
      <v-list-item v-for="(f, i) in list" :key="f.id" :title="nameOf(f)" :subtitle="$t(`feeds.types.${f.type}`)">
        <template #prepend>
          <v-btn
            :icon="f.pinned ? 'mdi-pin' : 'mdi-pin-outline'"
            variant="text"
            :color="f.pinned ? 'primary' : undefined"
            :aria-pressed="f.pinned"
            :aria-label="f.pinned ? $t('feeds.unpin') : $t('feeds.pin')"
            @click="f.pinned = !f.pinned; dirty = true"
          />
        </template>
        <template #append>
          <v-btn icon="mdi-arrow-up" variant="text" :disabled="i === 0" :aria-label="$t('login.moveUp')" @click="move(i, -1)" />
          <v-btn icon="mdi-arrow-down" variant="text" :disabled="i === list.length - 1" :aria-label="$t('login.moveDown')" @click="move(i, 1)" />
          <v-btn v-if="f.type !== 'timeline'" icon="mdi-delete-outline" variant="text" :aria-label="$t('feeds.remove')" @click="list.splice(i, 1); dirty = true" />
        </template>
      </v-list-item>
    </v-list>
    <div class="pa-4">
      <v-btn variant="outlined" prepend-icon="mdi-compass-outline" :to="{ name: 'customFeedList' }">{{ $t('feeds.discover') }}</v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import { useAgent } from '@/lib/agent'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { SavedFeed } from '@/types'

const { t } = useI18n()
const bsky = useBskyStore()
const { catchError } = useCatchError()
const toast = useToast()
const list = ref<SavedFeed[]>([])
const names = reactive<Record<string, string>>({})
const dirty = ref(false)
const saving = ref(false)

const nameOf = (f: SavedFeed) => (f.type === 'timeline' ? t('feeds.following') : (names[f.value] ?? f.value))

function move(i: number, delta: number) {
  const [item] = list.value.splice(i, 1)
  list.value.splice(i + delta, 0, item)
  dirty.value = true
}

async function save() {
  saving.value = true
  try {
    await useAgent().overwriteSavedFeeds(list.value.map((f) => ({ id: f.id, type: f.type, value: f.value, pinned: f.pinned })))
    await bsky.loadPreferences()
    dirty.value = false
    toast.success(t('common.saved'))
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = false
  }
}

watch(
  () => bsky.savedFeeds,
  async (saved) => {
    list.value = saved.map((f) => ({ ...f }))
    const agent = useAgent()
    const feeds = saved.filter((f) => f.type === 'feed').map((f) => f.value)
    if (feeds.length) {
      try {
        const { data } = await agent.app.bsky.feed.getFeedGenerators({ feeds })
        data.feeds.forEach((g) => (names[g.uri] = g.displayName))
      } catch {
        // 表示名が取れなくても並べ替えは可能
      }
    }
    for (const f of saved.filter((f) => f.type === 'list')) {
      agent.app.bsky.graph.getList({ list: f.value, limit: 1 }).then(({ data }) => (names[f.value] = data.list.name)).catch(() => {})
    }
  },
  { immediate: true },
)
</script>
