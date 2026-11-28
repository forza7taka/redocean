<template>
  <router-link :to="starterPackRoute(pack)" class="sp-item" :class="{ 'sp-item--compact': compact }">
    <span class="sp-item__icon" aria-hidden="true"><v-icon icon="mdi-account-multiple-plus" /></span>
    <span class="sp-item__body">
      <span class="sp-item__name">{{ record.name }}</span>
      <span class="sp-item__meta">
        {{ $t('starterPack.by', { handle: pack.creator.handle }) }}
        <template v-if="pack.joinedAllTimeCount">
          · {{ $t('starterPack.joined', { n: formatCount(pack.joinedAllTimeCount, locale) }) }}</template
        >
      </span>
      <span v-if="record.description && !compact" class="sp-item__desc">{{ record.description }}</span>
    </span>
  </router-link>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatCount } from '@/lib/format'
import { starterPackRecord, starterPackRoute } from '@/lib/starterPack'
import type { StarterPackViewBasic } from '@/lib/starterPack'

const props = withDefaults(defineProps<{ pack: StarterPackViewBasic; compact?: boolean }>(), { compact: false })
const { locale } = useI18n()
const record = computed(() => starterPackRecord(props.pack))
</script>

<style scoped>
.sp-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dads-divider);
  color: inherit !important;
  text-decoration: none !important;
}

.sp-item:hover {
  background: rgb(0 0 0 / 3%);
}

.sp-item--compact {
  padding: 8px 12px;
  border: 1px solid var(--dads-divider);
  border-radius: 8px;
}

.sp-item__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  background: var(--redocean-sunset);
  color: #fff;
}

.sp-item__body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.sp-item__name {
  font-weight: 700;
}

.sp-item:hover .sp-item__name {
  text-decoration: underline;
}

.sp-item__meta {
  color: var(--dads-text-sub);
  font-size: var(--font-size-14);
}

.sp-item__desc {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  margin-top: 2px;
}
</style>
