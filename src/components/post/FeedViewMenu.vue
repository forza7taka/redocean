<template>
  <!-- フィードごとにリポスト・引用を隠す (#104)。Bluesky の feedViewPref に保存する -->
  <v-menu v-if="visible" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <v-btn
        v-bind="menuProps"
        icon="mdi-tune-variant"
        variant="text"
        :aria-label="$t('repostFilter.feedMenu')"
        :title="$t('repostFilter.feedMenu')"
        class="feed-view-menu"
      />
    </template>
    <v-list density="compact" role="menu" :aria-label="$t('repostFilter.feedMenu')">
      <v-list-item
        v-for="f in FIELDS"
        :key="f"
        role="menuitemcheckbox"
        :aria-checked="String(current[f])"
        :prepend-icon="current[f] ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'"
        :title="$t(`repostFilter.feed.${f}`)"
        @click="toggle(f)"
      />
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAgent } from '@/lib/agent'
import { setFeedViewHidden } from '@/lib/repostFilter'
import { useBskyStore } from '@/stores/bsky'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'

const props = defineProps<{
  /** feedViewPref のキー (Following は 'home'、カスタムフィード・リストは AT-URI)。null なら出さない */
  feedKey: string | null
}>()
const FIELDS = ['hideReposts', 'hideQuotePosts'] as const
const bsky = useBskyStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const saving = ref(false)

const visible = computed(() => settings.features.repostFilter && Boolean(props.feedKey) && Boolean(bsky.prefs))
const current = computed(() => {
  const p = props.feedKey ? bsky.prefs?.feedViewPrefs?.[props.feedKey] : undefined
  return { hideReposts: Boolean(p?.hideReposts), hideQuotePosts: Boolean(p?.hideQuotePosts) }
})

async function toggle(field: (typeof FIELDS)[number]) {
  const key = props.feedKey
  if (!key || saving.value) return
  saving.value = true
  try {
    await setFeedViewHidden(useAgent(), bsky, key, field, !current.value[field])
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = false
  }
}
</script>
