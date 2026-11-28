<template>
  <router-link :to="listRoute(list)" class="list-card">
    <span class="list-card__icon" aria-hidden="true">
      <img v-if="list.avatar" :src="list.avatar" alt="" />
      <v-icon v-else :icon="isModList(list) ? 'mdi-shield-account-outline' : 'mdi-format-list-bulleted'" />
    </span>
    <span class="list-card__body">
      <span class="list-card__name">{{ list.name }}</span>
      <span class="list-card__meta">
        {{ isModList(list) ? $t('lists.mod') : $t('lists.curate') }} · {{ $t('lists.by', { handle: list.creator.handle }) }}
        <template v-if="list.listItemCount !== undefined">
          · {{ $t('lists.memberCount', { n: formatCount(list.listItemCount, locale) }) }}</template
        >
      </span>
      <span v-if="list.description" class="list-card__desc">{{ list.description }}</span>
    </span>
  </router-link>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatCount } from '@/lib/format'
import { isModList, listRoute } from '@/lib/lists'
import type { ListView } from '@/lib/lists'

defineProps<{ list: ListView }>()
const { locale } = useI18n()
</script>

<style scoped>
.list-card {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 16px;
  border-bottom: 1px solid var(--dads-divider);
  color: inherit !important;
  text-decoration: none !important;
}

.list-card:hover {
  background: rgb(0 0 0 / 3%);
}

.list-card__icon {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--redocean-sunset);
  color: #fff;
}

.list-card__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.list-card__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.list-card__name {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.list-card__meta {
  color: var(--dads-text-sub);
  font-size: var(--font-size-14);
  overflow-wrap: anywhere;
}

.list-card__desc {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
}
</style>
