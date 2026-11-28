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
            @click="togglePin(f)"
          />
        </template>
        <template #append>
          <v-btn icon="mdi-arrow-up" variant="text" :disabled="i === 0" :aria-label="$t('login.moveUp')" @click="move(i, -1)" />
          <v-btn
            icon="mdi-arrow-down"
            variant="text"
            :disabled="i === list.length - 1"
            :aria-label="$t('login.moveDown')"
            @click="move(i, 1)"
          />
          <v-btn
            v-if="f.type !== 'timeline'"
            icon="mdi-delete-outline"
            variant="text"
            :aria-label="$t('feeds.remove')"
            @click="removeAt(i)"
          />
        </template>
      </v-list-item>
    </v-list>
    <div class="pa-4">
      <v-btn variant="outlined" prepend-icon="mdi-compass-outline" :to="{ name: 'customFeedList' }">{{ $t('feeds.discover') }}</v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import { useAgent } from '@/lib/agent'
import { feedName, loadFeedNames } from '@/lib/feedNames'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { SavedFeed } from '@/types'

const { t } = useI18n()
const bsky = useBskyStore()
const { catchError } = useCatchError()
const toast = useToast()
const list = ref<SavedFeed[]>([])
const dirty = ref(false)
const saving = ref(false)

const nameOf = (f: SavedFeed) => (f.type === 'timeline' ? t('feeds.following') : (feedName(f.value) ?? f.value))

function togglePin(f: SavedFeed) {
  f.pinned = !f.pinned
  dirty.value = true
}

function removeAt(i: number) {
  list.value.splice(i, 1)
  dirty.value = true
}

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
  (saved) => {
    list.value = saved.map((f) => ({ ...f }))
    loadFeedNames(saved).catch(() => undefined)
  },
  { immediate: true },
)
</script>
