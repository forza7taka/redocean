<template>
  <fieldset class="feed-reading-settings">
    <legend class="feed-reading-settings__title">{{ $t('feedReading.settingsTitle') }}</legend>
    <v-switch v-model="settings.display.keepScrollOnNew" :label="$t('feedReading.keepScrollOnNew')" color="primary" hide-details inset />
    <v-switch v-model="settings.display.markLastRead" :label="$t('feedReading.markLastRead')" color="primary" hide-details inset />
    <v-switch
      v-model="settings.display.stopAtLastRead"
      :label="$t('feedReading.stopAtLastRead')"
      :disabled="!settings.display.markLastRead"
      color="primary"
      hide-details
      inset
    />
  </fieldset>
</template>

<script setup lang="ts">
import { useSettingsStore } from '@/stores/settings'

// タイムラインの読み方の設定 (TODO #39・#64・#65)
const settings = useSettingsStore()
</script>

<style scoped>
.feed-reading-settings {
  min-width: 0;
  margin: 8px 0 0;
  padding: 0;
  border: 0;
}

.feed-reading-settings__title {
  margin: 8px 0 0;
  font-weight: 700;
}
</style>
