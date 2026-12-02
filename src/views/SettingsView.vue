<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('settings.title')" />

    <section class="settings-section">
      <h2 class="section-title">{{ $t('settings.app') }}</h2>
      <v-select
        v-model="settings.locale"
        :items="[{ title: $t('settings.localeAuto'), value: null }, ...LOCALES.map((l) => ({ title: l.name, value: l.code }))]"
        :label="$t('settings.locale')"
        variant="outlined"
      />
      <v-radio-group v-model="settings.handed" :label="$t('settings.handed')" inline>
        <v-radio :label="$t('settings.rightHanded')" value="right" />
        <v-radio :label="$t('settings.leftHanded')" value="left" />
      </v-radio-group>
    </section>

    <section class="settings-section">
      <h2 class="section-title">{{ $t('settings.display') }}</h2>
      <v-switch
        v-model="settings.display.collapseDuplicateReposts"
        :label="$t('settings.collapseDuplicateReposts')"
        color="primary"
        hide-details
        inset
      />
      <v-switch v-model="settings.display.hideNoAltImages" :label="$t('settings.hideNoAltImages')" color="primary" hide-details inset />
      <v-switch v-model="settings.display.hideCounts" :label="$t('settings.hideCounts')" color="primary" hide-details inset />
      <v-switch v-model="settings.display.hideProfileCounts" :label="$t('settings.hideProfileCounts')" color="primary" hide-details inset />
      <FeedReadingSettings />
    </section>

    <section class="settings-section">
      <h2 class="section-title">{{ $t('settings.features') }}</h2>
      <p class="text-body-small text-medium-emphasis">{{ $t('settings.featuresHelp') }}</p>
      <fieldset v-for="group in featureGroups" :key="group.label" class="feature-group">
        <legend class="feature-group__title">{{ $t(`settings.featureGroup.${group.label}`) }}</legend>
        <v-switch
          v-for="key in group.keys"
          :key="key"
          v-model="settings.features[key]"
          :label="$t(`settings.feature.${key}`)"
          color="primary"
          hide-details
          inset
        />
        <!-- 自分だけのスペースのデータをまとめて消す (#232)。機能をオフにしたあとでも消せるように、スイッチによらず出す -->
        <div v-if="group.label === 'spaces' && accounts.isLoggedIn" class="mt-2">
          <p class="text-body-small text-medium-emphasis mb-1">{{ $t('spaceCleanup.all.help') }}</p>
          <SpaceDataDeleteButton scope="all" />
        </div>
      </fieldset>
    </section>

    <section v-if="accounts.isLoggedIn" id="settings-sync" class="settings-section">
      <h2 class="section-title">{{ $t('settingsSync.title') }}</h2>
      <SettingsSyncPanel />
      <DeviceSyncPanel />
    </section>

    <section class="settings-section">
      <h2 class="section-title">{{ $t('settings.translation') }}</h2>
      <p class="text-body-medium mb-4">{{ $t('settings.translationHelp') }}</p>
      <v-text-field
        v-model="settings.translation.apiKey"
        :label="$t('settings.translationApiKey')"
        type="password"
        autocomplete="off"
        variant="outlined"
        clearable
      />
      <v-select
        v-model="settings.translation.targetLang"
        :items="LANGUAGE_OPTIONS"
        :label="$t('settings.translationTarget')"
        variant="outlined"
      />
    </section>

    <section v-if="accounts.isLoggedIn" class="settings-section">
      <h2 class="section-title">{{ $t('settings.account', { handle: accounts.active?.handle }) }}</h2>
      <fieldset class="color-field">
        <legend class="text-body-medium mb-2">{{ $t('settings.color') }}</legend>
        <div class="color-swatches">
          <button
            v-for="c in ACCOUNT_COLORS"
            :key="c.value ?? 'none'"
            type="button"
            class="color-swatch"
            :class="{ 'color-swatch--active': prefs.color === c.value }"
            :style="{ background: c.value ?? 'transparent' }"
            :aria-label="$t(`settings.colors.${c.name}`)"
            :aria-pressed="prefs.color === c.value"
            @click="update({ color: c.value })"
          >
            <v-icon v-if="!c.value" icon="mdi-cancel" size="18" />
          </button>
        </div>
      </fieldset>
      <v-select
        :model-value="prefs.postLangs"
        :items="LANGUAGE_OPTIONS"
        :label="$t('settings.postLangs')"
        :hint="$t('settings.postLangsHint')"
        persistent-hint
        multiple
        chips
        closable-chips
        variant="outlined"
        class="mt-4"
        @update:model-value="(v) => update({ postLangs: v.slice(0, 3) })"
      />

      <ChatSettings />

      <h3 class="subsection-title">{{ IS_ANDROID_APP ? $t('settings.pushApp') : $t('settings.push') }}</h3>
      <v-switch
        :model-value="prefs.push.enable"
        :label="IS_ANDROID_APP ? $t('settings.pushEnableApp') : $t('settings.pushEnable')"
        color="primary"
        hide-details
        @update:model-value="togglePush"
      />
      <div v-if="prefs.push.enable" class="ml-4">
        <v-checkbox
          v-for="key in PUSH_KEYS"
          :key="key"
          :model-value="prefs.push[key]"
          :label="$t(`settings.pushReasons.${key}`)"
          density="compact"
          hide-details
          @update:model-value="(v) => update({ push: { ...prefs.push, [key]: v } })"
        />
      </div>

      <AgeAssuranceSettings v-if="settings.features.ageAssurance" />

      <v-list class="mt-4" lines="two" role="none">
        <v-list-item
          :to="{ name: 'moderationSettings' }"
          prepend-icon="mdi-shield-half-full"
          :title="$t('settings.moderation')"
          :subtitle="$t('settings.moderationHelp')"
          append-icon="mdi-chevron-right"
        />
        <v-list-item
          :to="{ name: 'mutedWords' }"
          prepend-icon="mdi-comment-remove-outline"
          :title="$t('settings.mutedWords')"
          :subtitle="$t('settings.mutedWordsHelp')"
          append-icon="mdi-chevron-right"
        />
        <v-list-item
          v-if="
            settings.features.softMute ||
            settings.features.timedMute ||
            settings.features.timedBlock ||
            settings.features.domainMute ||
            settings.features.repostFilter
          "
          :to="{ name: 'softMutes' }"
          prepend-icon="mdi-eye-off-outline"
          :title="$t('moderationPlus.manageTitle')"
          :subtitle="$t('moderationPlus.manageHelp')"
          append-icon="mdi-chevron-right"
        />
        <v-list-item
          v-if="settings.features.lists"
          :to="{ name: 'lists' }"
          prepend-icon="mdi-format-list-bulleted"
          :title="$t('lists.title')"
          append-icon="mdi-chevron-right"
        />
        <v-list-item :to="{ name: 'customFeedSort' }" prepend-icon="mdi-sort" :title="$t('feeds.manage')" append-icon="mdi-chevron-right" />
      </v-list>
    </section>

    <section class="settings-section">
      <h2 class="section-title">{{ $t('settings.other') }}</h2>
      <v-list role="none">
        <v-list-item
          :to="{ name: 'about' }"
          prepend-icon="mdi-information-outline"
          :title="$t('nav.about')"
          append-icon="mdi-chevron-right"
        />
        <v-list-item
          :to="{ name: 'privacypolicy' }"
          prepend-icon="mdi-shield-account-outline"
          :title="$t('nav.privacy')"
          append-icon="mdi-chevron-right"
        />
      </v-list>
    </section>
  </div>
</template>

<script setup lang="ts">
import SettingsSyncPanel from '@/components/settings/SettingsSyncPanel.vue'
import DeviceSyncPanel from '@/components/settings/DeviceSyncPanel.vue'
import SpaceDataDeleteButton from '@/components/settings/SpaceDataDeleteButton.vue'
import FeedReadingSettings from '@/components/settings/FeedReadingSettings.vue'
import AgeAssuranceSettings from '@/components/settings/AgeAssuranceSettings.vue'
import { FEATURE_GROUPS, visibleFeatureGroups } from '@/stores/settings'
import { LOCALES } from '@/lang/locales'
import { computed } from 'vue'
import PageHeader from '@/components/common/PageHeader.vue'
import ChatSettings from '@/components/chat/ChatSettings.vue'
import { useSettingsStore } from '@/stores/settings'
import { requestNotifyPermission } from '@/lib/notifier'
import { IS_ANDROID_APP } from '@/lib/platform'
import { useAccountsStore } from '@/stores/accounts'
import { LANGUAGE_OPTIONS } from '@/lib/languages'
import { ACCOUNT_COLORS } from '@/lib/colors'
import type { AccountPrefs } from '@/types'

/** アプリ版では、効かない機能の切り替えを出さない (#147) */
const featureGroups = visibleFeatureGroups(FEATURE_GROUPS, IS_ANDROID_APP)

const PUSH_KEYS = ['follow', 'like', 'repost', 'reply', 'mention', 'quote'] as const

const settings = useSettingsStore()
const accounts = useAccountsStore()
const prefs = computed(() => settings.prefsFor(accounts.activeDid))

function update(patch: Partial<AccountPrefs>) {
  settings.updateAccountPrefs(accounts.activeDid, patch)
}

async function togglePush(enable: boolean | null) {
  if (enable) await requestNotifyPermission()
  update({ push: { ...prefs.value.push, enable: Boolean(enable) } })
}
</script>

<style scoped>
.settings-section {
  padding: 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.color-field {
  border: 0;
  padding: 0;
  margin: 0;
}

.color-swatches {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.color-swatch {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgb(var(--v-border-color), 0.4);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.color-swatch--active {
  outline: 3px solid rgb(var(--v-theme-on-surface));
  outline-offset: 2px;
}

.feature-group {
  margin: 8px 0 0;
  padding: 0;
  border: 0;
}

.feature-group__title {
  margin: 8px 0 0;
  font-weight: 700;
}
</style>
