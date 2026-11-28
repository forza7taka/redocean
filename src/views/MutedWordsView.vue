<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('settings.mutedWords')" />
    <section class="settings-section">
      <p class="text-body-medium mb-4">{{ $t('mutedWords.help') }}</p>
      <v-form @submit.prevent="add">
        <v-text-field v-model="word" :label="$t('mutedWords.word')" variant="outlined" maxlength="100" counter="100" />
        <v-radio-group v-model="target" inline :label="$t('mutedWords.target')">
          <v-radio :label="$t('mutedWords.targetContent')" value="content" />
          <v-radio :label="$t('mutedWords.targetTag')" value="tag" />
        </v-radio-group>
        <v-select
          v-model="duration"
          :items="DURATIONS.map((d) => ({ title: $t(`mutedWords.duration.${d.key}`), value: d.key }))"
          :label="$t('mutedWords.durationLabel')"
          variant="outlined"
        />
        <v-checkbox v-model="excludeFollowing" :label="$t('mutedWords.excludeFollowing')" hide-details />
        <v-btn type="submit" color="primary" variant="flat" :disabled="!word.trim()" :loading="busy" class="mt-2">{{
          $t('mutedWords.add')
        }}</v-btn>
      </v-form>
    </section>
    <section class="settings-section">
      <h2 class="section-title">{{ $t('mutedWords.list') }}</h2>
      <p v-if="!words.length" class="text-medium-emphasis">{{ $t('common.empty') }}</p>
      <v-list>
        <v-list-item v-for="w in words" :key="w.id ?? w.value" :title="w.value" :subtitle="describe(w)">
          <template #append>
            <v-btn icon="mdi-delete-outline" variant="text" :aria-label="$t('mutedWords.remove', { word: w.value })" @click="remove(w)" />
          </template>
        </v-list-item>
      </v-list>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '@/components/common/PageHeader.vue'
import { useAgent } from '@/lib/agent'
import { formatDate } from '@/lib/format'
import { useBskyStore } from '@/stores/bsky'
import { useCatchError } from '@/common/catchError'
import type { AppBskyActorDefs, AtpAgent } from '@atproto/api'

type MutedWord = AppBskyActorDefs.MutedWord

// ミュートワードは Bluesky の preferences (app.bsky.actor.defs#mutedWordsPref) に保存され、全クライアントで共有される
const DURATIONS = [
  { key: 'forever', ms: 0 },
  { key: 'day', ms: 86_400_000 },
  { key: 'week', ms: 7 * 86_400_000 },
  { key: 'month', ms: 30 * 86_400_000 },
]

const { t, locale } = useI18n()
const bsky = useBskyStore()
const { catchError } = useCatchError()
const word = ref('')
const target = ref('content')
const duration = ref('forever')
const excludeFollowing = ref(false)
const busy = ref(false)

const words = computed(() => bsky.prefs?.moderationPrefs?.mutedWords ?? [])

function describe(w: MutedWord) {
  const parts = [w.targets?.includes('content') ? t('mutedWords.targetContent') : t('mutedWords.targetTag')]
  if (w.actorTarget === 'exclude-following') parts.push(t('mutedWords.excludeFollowing'))
  if (w.expiresAt) parts.push(t('mutedWords.until', { date: formatDate(w.expiresAt, locale.value) }))
  return parts.join(' · ')
}

async function withReload(fn: (agent: AtpAgent) => Promise<unknown>) {
  busy.value = true
  try {
    await fn(useAgent())
    await bsky.loadPreferences()
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}

function add() {
  const value = word.value.trim().replace(/^#/, '')
  if (!value) return
  const ms = DURATIONS.find((d) => d.key === duration.value)?.ms
  return withReload(async (agent) => {
    await agent.addMutedWord({
      value,
      targets: target.value === 'tag' ? ['tag'] : ['content', 'tag'],
      actorTarget: excludeFollowing.value ? 'exclude-following' : 'all',
      expiresAt: ms ? new Date(Date.now() + ms).toISOString() : undefined,
    })
    word.value = ''
  })
}

const remove = (w: MutedWord) => withReload((agent) => agent.removeMutedWord(w))
</script>

<style scoped>
.settings-section {
  padding: 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}
</style>
