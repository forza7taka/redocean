<template>
  <!-- グループのメンバーと設定 (#205)。管理 (追加・削除・名前・ロックの解除) は作成者だけ -->
  <v-dialog v-model="open" max-width="480" scrollable>
    <v-card :title="mode === 'add' ? $t('chat.group.addMembers') : manageable ? $t('chat.group.manage') : $t('chat.members')">
      <v-card-text class="group-dialog">
        <!-- ---- メンバーの追加 ---- -->
        <template v-if="mode === 'add'">
          <p class="text-medium-emphasis mb-2">
            {{
              slots === null
                ? ''
                : slots > 0
                  ? $t('chat.group.slotsLeft', { n: Math.max(0, slots - selected.length) })
                  : $t('chat.group.full')
            }}
          </p>
          <div v-if="selected.length" class="d-flex flex-wrap ga-1 mb-2">
            <v-chip v-for="a in selected" :key="a.did" closable :aria-label="a.handle" @click:close="toggle(a)">
              {{ a.displayName || a.handle }}
            </v-chip>
          </div>
          <v-text-field
            v-model="query"
            :label="$t('chat.searchUsers')"
            prepend-inner-icon="mdi-magnify"
            clearable
            hide-details
            autofocus
            autocomplete="off"
          />
          <v-list class="mt-2" lines="two">
            <v-list-item
              v-for="a in results"
              :key="a.did"
              :title="a.displayName || a.handle"
              :subtitle="candidateNote(a) ? `@${a.handle} · ${candidateNote(a)}` : `@${a.handle}`"
              :disabled="Boolean(busy) || !canPick(a) || (!isSelected(a) && slotsLeft <= 0)"
              :active="isSelected(a)"
              @click="toggle(a)"
            >
              <template #prepend><UserAvatar :profile="a" :size="40" :link="false" class="mr-3" /></template>
              <template #append>
                <v-icon :icon="isSelected(a) || isMember(a) ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'" aria-hidden="true" />
              </template>
            </v-list-item>
          </v-list>
        </template>

        <!-- ---- メンバーの一覧と設定 ---- -->
        <template v-else>
          <section v-if="manageable" class="mb-4" :aria-label="$t('chat.group.settings')">
            <v-alert v-if="lockNotice" type="info" variant="tonal" density="compact" class="mb-3">{{ lockNotice }}</v-alert>
            <form class="group-name" @submit.prevent="saveName">
              <v-text-field
                v-model="nameDraft"
                :label="$t('chat.groupName')"
                :counter="MAX_GROUP_NAME_GRAPHEMES"
                :counter-value="graphemes"
                :rules="[nameRule]"
                :disabled="locked || busy === 'name'"
                class="group-name__field"
              />
              <v-btn type="submit" variant="outlined" :loading="busy === 'name'" :disabled="!canSaveName" class="group-name__save">
                {{ $t('chat.group.saveName') }}
              </v-btn>
            </form>
            <div class="d-flex flex-wrap ga-2">
              <v-btn
                variant="outlined"
                prepend-icon="mdi-account-plus-outline"
                :disabled="locked || slots === 0 || Boolean(busy)"
                @click="startAdd"
              >
                {{ $t('chat.group.addMembers') }}
              </v-btn>
              <v-btn
                v-if="unlockable"
                variant="outlined"
                prepend-icon="mdi-lock-open-variant-outline"
                :disabled="Boolean(busy)"
                @click="unlockOpen = true"
              >
                {{ $t('chat.group.unlock') }}
              </v-btn>
            </div>
          </section>
          <p v-else class="text-medium-emphasis mb-2">{{ $t('chat.group.ownerOnlyHelp') }}</p>

          <p v-if="group" class="text-medium-emphasis mb-1">
            {{ $t('chat.group.memberCount', { n: group.memberCount, limit: group.memberLimit }) }}
          </p>
          <v-alert v-if="loadFailed" type="warning" variant="tonal" density="compact" class="mb-2">
            {{ $t('common.loadFailed') }}
            <template #append>
              <v-btn variant="text" size="small" @click="loadMembers(true)">{{ $t('common.retry') }}</v-btn>
            </template>
          </v-alert>
          <v-list :aria-label="$t('chat.members')">
            <v-list-item v-for="m in members" :key="m.did" class="group-member">
              <template #prepend><UserAvatar :profile="m" :size="36" :link="false" class="mr-3" /></template>
              <v-list-item-title>
                <router-link :to="profileRoute(m.handle)" class="group-member__name" @click="open = false">
                  {{ m.displayName || m.handle }}
                </router-link>
              </v-list-item-title>
              <v-list-item-subtitle class="group-member__handle">
                {{ `@${m.handle}` }}
                <span v-if="memberRole(m) === 'owner'" class="group-member__role">{{ $t('chat.group.owner') }}</span>
              </v-list-item-subtitle>
              <template v-if="canRemoveMember(convo, myDid, m, members)" #append>
                <v-btn
                  icon="mdi-account-remove-outline"
                  variant="text"
                  size="small"
                  :disabled="Boolean(busy)"
                  :aria-label="$t('chat.group.remove', { name: m.displayName || m.handle })"
                  @click="removeTarget = m"
                />
              </template>
            </v-list-item>
          </v-list>
          <div v-if="loadingMembers" class="d-flex justify-center pa-2">
            <v-progress-circular indeterminate size="24" :aria-label="$t('common.loading')" />
          </div>
          <div v-else-if="cursor" class="d-flex justify-center">
            <v-btn variant="text" @click="loadMembers(false)">{{ $t('common.loadMore') }}</v-btn>
          </div>
        </template>
      </v-card-text>
      <v-card-actions>
        <template v-if="mode === 'add'">
          <v-btn variant="text" prepend-icon="mdi-arrow-left" @click="mode = 'list'">{{ $t('common.back') }}</v-btn>
          <v-spacer />
          <v-btn color="primary" variant="flat" :loading="busy === 'add'" :disabled="!selected.length || Boolean(busy)" @click="addMembers">
            {{ $t('chat.group.addN', { n: selected.length }) }}
          </v-btn>
        </template>
        <template v-else>
          <v-spacer />
          <v-btn variant="text" @click="open = false">{{ $t('common.close') }}</v-btn>
        </template>
      </v-card-actions>
    </v-card>

    <!-- 戻しにくい操作の確認 -->
    <v-dialog :model-value="Boolean(removeTarget)" max-width="420" @update:model-value="(v: boolean) => !v && (removeTarget = null)">
      <v-card
        :title="$t('chat.group.removeTitle')"
        :text="removeTarget ? $t('chat.group.removeConfirm', { name: removeTarget.displayName || removeTarget.handle }) : ''"
      >
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="removeTarget = null">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="error" variant="flat" :loading="busy === 'remove'" @click="removeMember">{{ $t('chat.group.removeAction') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="unlockOpen" max-width="420">
      <v-card :title="$t('chat.group.unlockTitle')" :text="$t('chat.group.unlockConfirm')">
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="unlockOpen = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :loading="busy === 'unlock'" @click="unlock">{{ $t('chat.group.unlock') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { RichText } from '@atproto/api'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import {
  canManageGroup,
  canRemoveMember,
  canUnlockGroup,
  addMemberBlocker,
  groupErrorKey,
  groupInfo,
  isGroupLocked,
  MAX_GROUP_NAME_GRAPHEMES,
  MEMBERS_PAGE_LIMIT,
  memberRole,
  mergeMembers,
  remainingMemberSlots,
  sortMembers,
  useChatAgent,
  validateGroupName,
} from '@/lib/chat'
import type { ChatMember, ConvoView } from '@/lib/chat'
import { profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { ProfileViewBasic } from '@/types'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ convo: ConvoView }>()
const emit = defineEmits<{ updated: [convo: ConvoView] }>()

const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()

type Busy = 'name' | 'add' | 'remove' | 'unlock' | null

const mode = ref<'list' | 'add'>('list')
const members = ref<ChatMember[]>([])
const cursor = ref<string | undefined>(undefined)
const loadingMembers = ref(false)
const loadFailed = ref(false)
const nameDraft = ref('')
const busy = ref<Busy>(null)
const removeTarget = ref<ChatMember | null>(null)
const unlockOpen = ref(false)
const query = ref('')
const results = ref<ProfileViewBasic[]>([])
const selected = ref<ProfileViewBasic[]>([])
// 開き直したときに、古い読み込みの結果で上書きしないための番号
let loadSeq = 0

const myDid = computed(() => accounts.activeDid)
const group = computed(() => groupInfo(props.convo))
const manageable = computed(() => canManageGroup(props.convo, myDid.value, members.value))
const locked = computed(() => isGroupLocked(props.convo))
const unlockable = computed(() => canUnlockGroup(props.convo, myDid.value, members.value))
const slots = computed(() => remainingMemberSlots(props.convo))
const slotsLeft = computed(() => (slots.value === null ? Infinity : slots.value - selected.value.length))
const lockNotice = computed(() => {
  const g = group.value
  if (!g || g.lockStatus === 'unlocked') return ''
  if (g.lockStatusModerationOverride) return t('chat.group.moderationLocked')
  if (g.lockStatus === 'locked-permanently') return t('chat.group.permanentlyLocked')
  return t('chat.group.lockedNotice')
})

const graphemes = (v: string) => new RichText({ text: v ?? '' }).graphemeLength
function nameRule(v: string) {
  const err = validateGroupName(v ?? '')
  return err === 'required' ? t('common.required') : err === 'tooLong' ? t('common.tooLong') : true
}
const canSaveName = computed(
  () => !busy.value && !locked.value && validateGroupName(nameDraft.value) === null && nameDraft.value.trim() !== (group.value?.name ?? ''),
)

watch(open, (v) => {
  if (!v) return
  mode.value = 'list'
  nameDraft.value = group.value?.name ?? ''
  removeTarget.value = null
  unlockOpen.value = false
  loadMembers(true)
})

/** メンバーの一覧 (chat.bsky.convo.getConvoMembers)。会話の members は一部だけなので、全員はこちらで取る */
async function loadMembers(reset: boolean) {
  if (loadingMembers.value && !reset) return
  const seq = ++loadSeq
  if (reset) {
    members.value = sortMembers(props.convo.members)
    cursor.value = undefined
  }
  loadingMembers.value = true
  loadFailed.value = false
  try {
    const { data } = await useChatAgent().chat.bsky.convo.getConvoMembers({
      convoId: props.convo.id,
      limit: MEMBERS_PAGE_LIMIT,
      cursor: reset ? undefined : cursor.value,
    })
    if (seq !== loadSeq) return
    members.value = sortMembers(reset ? mergeMembers([], data.members) : mergeMembers(members.value, data.members))
    cursor.value = data.cursor
  } catch {
    if (seq === loadSeq) loadFailed.value = true
  } finally {
    if (seq === loadSeq) loadingMembers.value = false
  }
}

/** name: 追加で 1 人だけ選んだときの、その人の名前 (相手ごとの理由をその人の名前で知らせる) */
function showError(e: unknown, name?: string) {
  const key = groupErrorKey(e, name !== undefined)
  if (key) toast.error(t(key, { name: name ?? '' }))
  else catchError(e)
}

async function saveName() {
  if (!canSaveName.value) return
  busy.value = 'name'
  try {
    const { data } = await useChatAgent().chat.bsky.group.editGroup({ convoId: props.convo.id, name: nameDraft.value.trim() })
    emit('updated', data.convo)
    nameDraft.value = groupInfo(data.convo)?.name ?? nameDraft.value.trim()
    toast.success(t('chat.group.renamed'))
  } catch (e) {
    showError(e)
  } finally {
    busy.value = null
  }
}

// ---- 追加 ----
const isMember = (a: { did: string }) => members.value.some((m) => m.did === a.did)
const isSelected = (a: { did: string }) => selected.value.some((m) => m.did === a.did)
/** 選べる候補か (参加済み・ブロックの関係・メッセージを使えないアカウントは選べない) */
const canPick = (a: ProfileViewBasic) => !isMember(a) && !['blocked', 'chatDisabled'].includes(addMemberBlocker(a) ?? '')
function candidateNote(a: ProfileViewBasic): string {
  if (isMember(a)) return t('chat.group.alreadyMember')
  switch (addMemberBlocker(a)) {
    case 'blocked':
      return t('chat.group.cannotAddBlocked')
    case 'chatDisabled':
      return t('chat.group.cannotAddChatDisabled')
    case 'noIncoming':
      return t('chat.group.noIncoming')
    default:
      return ''
  }
}

function startAdd() {
  if (!manageable.value || locked.value) return
  query.value = ''
  results.value = []
  selected.value = []
  mode.value = 'add'
}

function toggle(a: ProfileViewBasic) {
  if (isSelected(a)) selected.value = selected.value.filter((m) => m.did !== a.did)
  else if (canPick(a) && slotsLeft.value > 0) selected.value = [...selected.value, a]
}

watchDebounced(
  query,
  async (q) => {
    const term = (q ?? '').trim()
    if (!term) {
      results.value = []
      return
    }
    try {
      const { data } = await useAgent().searchActorsTypeahead({ q: term, limit: 10 })
      if ((query.value ?? '').trim() !== term) return
      results.value = data.actors.filter((a) => a.did !== myDid.value)
    } catch (e) {
      catchError(e)
    }
  },
  { debounce: 250 },
)

async function addMembers() {
  if (busy.value || !selected.value.length || !manageable.value) return
  busy.value = 'add'
  const picked = [...selected.value]
  try {
    const dids = picked.map((a) => a.did)
    const { data } = await useChatAgent().chat.bsky.group.addMembers({ convoId: props.convo.id, members: dids })
    emit('updated', data.convo)
    // addedMembers が返ればその人数 (0 人なら別の文言)。返らなければ選んだ人数
    const added = Array.isArray(data.addedMembers) ? data.addedMembers : null
    if (added) members.value = sortMembers(mergeMembers(members.value, added))
    else loadMembers(true)
    const n = added ? added.length : dids.length
    if (n === 0) toast.info(t('chat.group.addedNone'))
    else toast.success(t('chat.group.added', { n }))
    selected.value = []
    mode.value = 'list'
  } catch (e) {
    showError(e, picked.length === 1 ? picked[0].displayName || picked[0].handle : undefined)
  } finally {
    busy.value = null
  }
}

// ---- 削除・ロックの解除 (確認のあと) ----
async function removeMember() {
  const target = removeTarget.value
  if (busy.value || !target || !canRemoveMember(props.convo, myDid.value, target, members.value)) return
  busy.value = 'remove'
  try {
    const { data } = await useChatAgent().chat.bsky.group.removeMembers({ convoId: props.convo.id, members: [target.did] })
    emit('updated', data.convo)
    members.value = members.value.filter((m) => m.did !== target.did)
    toast.success(t('chat.group.removed', { name: target.displayName || target.handle }))
    removeTarget.value = null
  } catch (e) {
    showError(e)
  } finally {
    busy.value = null
  }
}

async function unlock() {
  if (busy.value || !unlockable.value) return
  busy.value = 'unlock'
  try {
    const { data } = await useChatAgent().chat.bsky.convo.unlockConvo({ convoId: props.convo.id })
    emit('updated', data.convo)
    toast.success(t('chat.group.unlocked'))
    unlockOpen.value = false
  } catch (e) {
    showError(e)
  } finally {
    busy.value = null
  }
}
</script>

<style scoped>
.group-name {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
}

.group-name__field {
  flex: 1 1 200px;
  min-width: 0;
}

.group-name__save {
  margin-top: 8px;
}

.group-member :deep(.v-list-item__content) {
  min-width: 0;
}

.group-member__name {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  color: inherit;
  text-decoration: none;
}

.group-member__name:hover {
  text-decoration: underline;
}

.group-member__handle {
  overflow-wrap: anywhere;
  white-space: normal;
}

.group-member__role {
  display: inline-block;
  margin-left: 4px;
  padding: 0 6px;
  border: 1px solid var(--dads-key);
  border-radius: 4px;
  color: var(--dads-key);
  font-size: 0.75rem;
  line-height: 1.5;
}
</style>
