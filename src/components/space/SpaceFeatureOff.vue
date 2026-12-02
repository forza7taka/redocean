<template>
  <v-alert type="info" variant="tonal" class="ma-4">
    <p class="mb-2">{{ $t('spaces.common.featureOff', { feature: $t(`settings.feature.${feature}`) }) }}</p>
    <v-btn variant="outlined" size="small" :to="{ name: 'settings' }">{{ $t('spaces.common.openSettings') }}</v-btn>
  </v-alert>
</template>

<script setup lang="ts">
/** スペースの機能 (#220・#221) が設定でオフのときの案内 */
defineProps<{ feature: 'closeFriends' | 'sharedGroups' }>()
</script>
