<template>
  <section class="space-members" :aria-labelledby="`${uid}-title`">
    <h2 :id="`${uid}-title`" class="section-title">{{ title }}</h2>
    <p class="text-body-medium">{{ help }}</p>

    <form class="space-members__form" @submit.prevent="add">
      <v-text-field
        v-model="handleInput"
        :label="$t('spaces.members.handleLabel')"
        :placeholder="$t('spaces.members.handlePlaceholder')"
        :error-messages="addError ?? undefined"
        density="compact"
        variant="outlined"
        maxlength="253"
        autocomplete="off"
        :disabled="adding"
        autocapitalize="off"
        spellcheck="false"
        hide-details="auto"
        @update:model-value="addError = null"
      />
      <v-btn type="submit" variant="outlined" class="space-members__add" :loading="adding" :disabled="!handleInput.trim() || adding">
        {{ $t('spaces.members.add') }}
      </v-btn>
    </form>

    <!-- 招待のリンク: メンバーに足した人に送る (参照だけで、秘密は含まない) -->
    <div class="space-members__invite">
      <h3 class="subsection-title">{{ $t('spaces.members.inviteTitle') }}</h3>
      <p class="text-body-small mb-2">{{ $t('spaces.members.inviteHelp') }}</p>
      <div class="space-members__invite-row">
        <code class="space-members__url">{{ invite }}</code>
        <v-btn variant="outlined" size="small" prepend-icon="mdi-content-copy" @click="copyInvite">{{ $t('spaces.members.copy') }}</v-btn>
      </div>
    </div>

    <p v-if="loading" class="text-medium-emphasis">{{ $t('common.loading') }}</p>
    <v-alert v-else-if="loadFailed" type="error" variant="tonal" density="compact" class="mb-2">
      {{ $t('common.loadFailed') }}
      <template #append>
        <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
      </template>
    </v-alert>
    <p v-else-if="members.length === 0" class="text-medium-emphasis">{{ $t('spaces.members.none') }}</p>
    <ul v-else class="space-members__list" :aria-label="title">
      <li v-for="m in members" :key="m.did" class="space-members__item">
        <UserAvatar :profile="profiles.get(m.did) ?? null" :size="36" />
        <div class="space-members__name">
          <span class="d-block text-truncate font-weight-bold">{{ nameOf(m.did) }}</span>
          <span class="d-block text-truncate text-body-small text-medium-emphasis">
            {{ handleOf(m.did) }} · {{ m.write ? $t('spaces.members.readWrite') : $t('spaces.members.readOnly') }}
          </span>
        </div>
        <v-btn
          v-if="settings.features.chat"
          icon="mdi-email-send-outline"
          size="small"
          variant="text"
          :aria-label="$t('spaces.members.sendDm', { handle: handleText(m.did) })"
          @click="openDm(m.did)"
        />
        <v-btn
          icon="mdi-account-remove-outline"
          size="small"
          variant="text"
          :loading="removing === m.did"
          :disabled="removing !== null && removing !== m.did"
          :aria-label="$t('spaces.members.remove', { handle: handleText(m.did) })"
          @click="askRemove(m.did)"
        />
      </li>
    </ul>

    <SpaceConfirmDialog
      v-model="confirmOpen"
      :title="$t('spaces.members.removeTitle')"
      :text="$t('spaces.members.removeConfirm', { handle: confirmDid ? handleText(confirmDid) : '' })"
      :confirm-label="$t('spaces.members.removeButton')"
      @confirm="remove"
    />

    <!-- DM で招待を送る: 送る内容を見せ、ユーザーが送るボタンを押したときだけ送る -->
    <v-dialog v-model="dmOpen" max-width="480">
      <v-card :title="$t('spaces.members.dmTitle', { handle: dmDid ? handleText(dmDid) : '' })">
        <v-card-text>
          <p class="text-body-small mb-2">{{ $t('spaces.members.dmPreview') }}</p>
          <p class="space-members__dm-text">{{ dmText }}</p>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" :disabled="dmSending" @click="dmOpen = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="dmSending" @click="sendDm">{{ $t('spaces.members.dmSend') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import UserAvatar from '@/components/common/UserAvatar.vue'
import SpaceConfirmDialog from '@/components/space/SpaceConfirmDialog.vue'
import { agentFor, useAgent } from '@/lib/agent'
import { isChatPermissionError, useChatAgent } from '@/lib/chat'
import { inviteUrl, listMembers, putMembers, removeMembers } from '@/lib/spaceShare'
import type { Member } from '@/lib/spaceShare'
import { createLoadGuard, fetchProfilesByDid } from '@/lib/spaceContent'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { ProfileViewDetailed } from '@/types'

/**
 * メンバー制のスペースのメンバー表 (持ち主だけ)。ハンドルで足す・外す、招待のリンク、DM で招待を送る。
 * 親しい友だち (#220) は読むだけ、グループ (#221) は読む・書く。
 */
const props = defineProps<{
  /** スペースの参照 (持ち主は表示中のアカウント) */
  spaceRef: string
  /** メンバーに書くことを許すか */
  write: boolean
  title: string
  help: string
  /** DM の本文 (招待のリンクを {url} に入れる前の文言を呼び出し側で決める) */
  dmMessage: (url: string) => string
}>()
const emit = defineEmits<{ error: [unknown] }>()

const { t } = useI18n()
const uid = useId()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const toast = useToast()
const { catchError } = useCatchError()
const { copy } = useClipboard({ legacy: true })

const members = ref<Member[]>([])
const profiles = ref(new Map<string, ProfileViewDetailed>())
const loading = ref(false)
const loadFailed = ref(false)
const handleInput = ref('')
const addError = ref<string | null>(null)
const adding = ref(false)
const removing = ref<string | null>(null)
const confirmOpen = ref(false)
const confirmDid = ref<string | null>(null)
const dmOpen = ref(false)
const dmDid = ref<string | null>(null)
const dmSending = ref(false)
const guard = createLoadGuard()

const invite = computed(() => inviteUrl(props.spaceRef))
const dmText = computed(() => props.dmMessage(invite.value))
/** 持ち主 (表示中のアカウント) の DID。参照から決まる */
const ownerDid = computed(() => props.spaceRef.split('/')[1] ?? '')

const handleText = (did: string) => profiles.value.get(did)?.handle ?? did
const handleOf = (did: string) => {
  const h = profiles.value.get(did)?.handle
  return h ? `@${h}` : did
}
const nameOf = (did: string) => profiles.value.get(did)?.displayName || profiles.value.get(did)?.handle || did

async function loadProfiles(dids: string[], did: string) {
  const agent = await agentFor(did)
  const map = await fetchProfilesByDid(async (actors) => (await agent.app.bsky.actor.getProfiles({ actors })).data.profiles, dids)
  if (accounts.activeDid !== did) return
  const next = new Map(profiles.value)
  for (const [k, v] of map) next.set(k, v)
  profiles.value = next
}

async function load() {
  const did = accounts.activeDid
  const token = guard.begin(did)
  members.value = []
  loadFailed.value = false
  // 表示中のアカウントが持ち主でなければ読まない (アカウントを切り替えた直後など)
  if (!did || did !== ownerDid.value) return
  loading.value = true
  try {
    const list = await listMembers(useAgent(), props.spaceRef)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    members.value = list.filter((m) => m.did !== did)
    await loadProfiles(
      members.value.map((m) => m.did),
      did,
    )
  } catch (e) {
    if (!guard.isCurrent(token, accounts.activeDid)) return
    loadFailed.value = true
    emit('error', e)
  } finally {
    if (guard.isCurrent(token, accounts.activeDid)) loading.value = false
  }
}

watch(() => [accounts.activeDid, props.spaceRef], load, { immediate: true })

async function add() {
  const did = accounts.activeDid
  const handle = handleInput.value.trim().replace(/^@/, '')
  if (!did || !handle || adding.value || did !== ownerDid.value) return
  adding.value = true
  const agent = useAgent()
  const ref = props.spaceRef
  try {
    let profile: ProfileViewDetailed
    try {
      profile = (await agent.app.bsky.actor.getProfile({ actor: handle })).data
    } catch {
      addError.value = t('spaces.members.notFound')
      return
    }
    if (profile.did === did) {
      addError.value = t('spaces.members.self')
      return
    }
    if (members.value.some((m) => m.did === profile.did)) {
      addError.value = t('spaces.members.already')
      return
    }
    await putMembers(agent, ref, [{ did: profile.did, read: true, write: props.write }])
    if (accounts.activeDid !== did || props.spaceRef !== ref) return
    members.value = [{ did: profile.did, read: true, write: props.write }, ...members.value]
    profiles.value = new Map(profiles.value).set(profile.did, profile)
    handleInput.value = ''
    toast.success(t('spaces.members.added', { handle: profile.handle }))
  } catch (e) {
    emit('error', e)
    catchError(e)
  } finally {
    adding.value = false
  }
}

function askRemove(did: string) {
  // 外している間は、別の人を外させない (他のボタンも押せなくしている。いじわるテストの指摘)
  if (removing.value) return
  confirmDid.value = did
  confirmOpen.value = true
}

async function remove() {
  const target = confirmDid.value
  const did = accounts.activeDid
  if (!target || !did || removing.value || did !== ownerDid.value) return
  removing.value = target
  const ref = props.spaceRef
  try {
    await removeMembers(useAgent(), ref, [target])
    if (accounts.activeDid !== did || props.spaceRef !== ref) return
    members.value = members.value.filter((m) => m.did !== target)
    toast.success(t('spaces.members.removed', { handle: handleText(target) }))
  } catch (e) {
    emit('error', e)
    catchError(e)
  } finally {
    removing.value = null
  }
}

async function copyInvite() {
  try {
    await copy(invite.value)
    toast.success(t('spaces.members.copied'))
  } catch (e) {
    catchError(e)
  }
}

function openDm(did: string) {
  dmDid.value = did
  dmOpen.value = true
}

async function sendDm() {
  const target = dmDid.value
  const did = accounts.activeDid
  if (!target || !did || dmSending.value) return
  dmSending.value = true
  const text = dmText.value
  try {
    const chat = useChatAgent()
    const { data } = await chat.chat.bsky.convo.getConvoAvailability({ members: [target] })
    if (!data.canChat) {
      toast.error(t('spaces.members.dmCannot', { handle: handleText(target) }))
      return
    }
    if (accounts.activeDid !== did) return
    const convo = data.convo ?? (await chat.chat.bsky.convo.getConvoForMembers({ members: [target] })).data.convo
    if (accounts.activeDid !== did) return
    await chat.chat.bsky.convo.sendMessage({ convoId: convo.id, message: { text } })
    dmOpen.value = false
    toast.success(t('spaces.members.dmSent'))
  } catch (e) {
    if (isChatPermissionError(e)) toast.error(t('chat.unavailable'))
    else catchError(asError(e))
  } finally {
    dmSending.value = false
  }
}
</script>

<style scoped>
.space-members__form {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 16px;
}

.space-members__add {
  flex-shrink: 0;
  height: 40px;
}

.space-members__invite {
  margin-bottom: 16px;
}

.space-members__invite-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.space-members__url {
  flex: 1 1 200px;
  min-width: 0;
  padding: 6px 8px;
  border-radius: 4px;
  background: rgb(var(--v-theme-surface-variant), 0.4);
  font-size: var(--font-size-14);
  overflow-wrap: anywhere;
}

.space-members__list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.space-members__item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.space-members__name {
  flex: 1;
  min-width: 0;
}

.space-members__dm-text {
  margin: 0;
  padding: 8px;
  border-radius: 4px;
  background: rgb(var(--v-theme-surface-variant), 0.4);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
