<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('spaces.join.title')" />

    <v-alert v-if="!space" type="error" variant="tonal" class="ma-4">{{ $t('spaces.join.invalid') }}</v-alert>

    <SpaceFeatureOff v-else-if="!featureOn" :feature="feature" />

    <div v-else class="pa-4">
      <SpaceNotice :error="error" />

      <div class="join__owner">
        <UserAvatar :profile="owner" :size="48" />
        <div class="join__owner-name">
          <p class="text-body-small text-medium-emphasis mb-0">
            {{ isCircle ? $t('spaces.join.kindCircle') : $t('spaces.join.kindGroup') }}
          </p>
          <p class="font-weight-bold text-truncate mb-0">{{ owner?.displayName || owner?.handle || space.authority }}</p>
          <p v-if="owner?.handle" class="text-body-small text-medium-emphasis text-truncate mb-0">@{{ owner.handle }}</p>
        </div>
      </div>

      <v-alert v-if="isOwn" type="info" variant="tonal" density="compact" class="mb-3">
        {{ $t('spaces.join.own') }}
      </v-alert>

      <template v-else>
        <p class="text-body-medium">{{ $t('spaces.join.help') }}</p>
        <p class="text-body-small text-medium-emphasis">{{ $t('spaces.join.privacy') }}</p>
        <p class="text-body-small text-medium-emphasis">{{ $t('spaces.common.redoceanOnly') }} {{ $t('spaces.common.notEncrypted') }}</p>

        <v-alert v-if="result === 'joined'" type="success" variant="tonal" density="compact" class="mb-3" role="status">
          {{ $t('spaces.join.joined') }}
        </v-alert>
        <v-alert v-else-if="result === 'notInvited'" type="error" variant="tonal" density="compact" class="mb-3" role="alert">
          {{ $t('spaces.join.notInvited') }}
        </v-alert>
        <v-alert v-else-if="result === 'failed'" type="error" variant="tonal" density="compact" class="mb-3" role="alert">
          {{ $t('spaces.join.failed') }}
        </v-alert>

        <v-btn v-if="result !== 'joined'" color="primary" variant="flat" :loading="joining" :disabled="joining" @click="join">
          {{ $t('spaces.join.join') }}
        </v-btn>
      </template>

      <v-btn v-if="result === 'joined' || isOwn" variant="outlined" class="ml-0" :to="openRoute">{{ $t('spaces.join.open') }}</v-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref as vueRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceFeatureOff from '@/components/space/SpaceFeatureOff.vue'
import { useAgent } from '@/lib/agent'
import { CIRCLE_COLLECTIONS, CIRCLE_SPACE_TYPE, GROUP_COLLECTIONS, SpaceUnavailableError } from '@/lib/space'
import { isAccessRevoked, joinSpace, listSharedRecords, parseSharedRef } from '@/lib/spaceShare'
import { GROUP_INFO_RKEY, parseGroupInfo } from '@/lib/group'
import { createLoadGuard } from '@/lib/spaceContent'
import { paramString } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import type { ProfileViewDetailed } from '@/types'

/**
 * 招待のリンクの参加の画面 (#220・#221): /spaces/join?ref=...
 * 参照を確かめ、持ち主を出し、「参加する」で読めるか (credential が取れるか) を確かめてから参加の記録を残す。
 */
const route = useRoute()
const accounts = useAccountsStore()
const settings = useSettingsStore()

const space = parseSharedRef(paramString(route.query.ref))
const isCircle = space?.type === CIRCLE_SPACE_TYPE
const feature = isCircle ? 'closeFriends' : 'sharedGroups'
const featureOn = computed(() => settings.features[feature])

const owner = vueRef<ProfileViewDetailed | null>(null)
const joining = vueRef(false)
const result = vueRef<'joined' | 'notInvited' | 'failed' | null>(null)
const error = vueRef<unknown>(null)
const guard = createLoadGuard()

const isOwn = computed(() => !!space && space.authority === accounts.activeDid)
const openRoute = computed(() => (isCircle ? { name: 'friends' } : { name: 'group', query: { ref: space?.ref ?? '' } }))

watch(
  () => [accounts.activeDid, featureOn.value],
  async () => {
    const did = accounts.activeDid
    const token = guard.begin(did)
    result.value = null
    owner.value = null
    if (!did || !space || !featureOn.value) return
    try {
      const { data } = await useAgent().app.bsky.actor.getProfile({ actor: space.authority })
      if (guard.isCurrent(token, accounts.activeDid)) owner.value = data
    } catch {
      // 持ち主のプロフィールが読めなくても参加はできる (DID を出す)
    }
  },
  { immediate: true },
)

async function join() {
  const did = accounts.activeDid
  if (!did || !space || joining.value || space.authority === did) return
  const token = guard.begin(did)
  joining.value = true
  result.value = null
  const agent = useAgent()
  try {
    // 読めるかをその場で確かめる (メンバーでなければ credential を断られる)
    let label: string | undefined
    if (isCircle) {
      await listSharedRecords(agent, did, space, space.authority, CIRCLE_COLLECTIONS.post)
    } else {
      const rows = await listSharedRecords(agent, did, space, space.authority, GROUP_COLLECTIONS.info)
      label = parseGroupInfo(rows.find((r) => r.rkey === GROUP_INFO_RKEY)?.value)?.name
    }
    if (!guard.isCurrent(token, accounts.activeDid)) return
    await joinSpace(agent, did, space, label)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    error.value = null
    result.value = 'joined'
  } catch (e) {
    if (!guard.isCurrent(token, accounts.activeDid)) return
    if (isAccessRevoked(e)) result.value = 'notInvited'
    else if (!(e instanceof SpaceUnavailableError)) result.value = 'failed'
    error.value = e
  } finally {
    joining.value = false
  }
}
</script>

<style scoped>
.join__owner {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0 16px;
}

.join__owner-name {
  flex: 1;
  min-width: 0;
}
</style>
