<template>
  <header class="page-header">
    <v-btn v-if="back" icon="mdi-arrow-left" variant="text" :aria-label="$t('common.back')" @click="goBack" />
    <h1 class="page-header__title">
      <slot>{{ title }}</slot>
    </h1>
    <div class="page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

defineProps({
  title: { type: String, default: '' },
  back: { type: Boolean, default: true },
})
const router = useRouter()

function goBack() {
  if (window.history.state?.back) {
    router.back()
  } else {
    router.push({ name: 'home' })
  }
}
</script>
