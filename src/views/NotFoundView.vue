<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('notFound.title')" />
    <div class="pa-4">
      <p>{{ $t('notFound.message') }}</p>
      <v-btn class="mt-4" color="primary" variant="flat" :to="{ name: 'home' }">{{ $t('notFound.home') }}</v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import PageHeader from '@/components/common/PageHeader.vue'
</script>
