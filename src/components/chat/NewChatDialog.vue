<template>
  <v-dialog v-model="open" max-width="480" scrollable>
    <v-card :title="group ? $t('chat.newGroup') : $t('chat.new')">
      <v-card-text>
        <v-text-field
          v-if="group"
          v-model="name"
          :label="$t('chat.groupName')"
          :counter="MAX_GROUP_NAME_GRAPHEMES"
          :rules="[(v) => !!v.trim() || $t('common.required'), (v) => graphemes(v) <= MAX_GROUP_NAME_GRAPHEMES || $t('common.tooLong')]"
          class="mb-2"
        />
        <div v-if="group && selected.length" class="d-flex flex-wrap ga-1 mb-2">
          <v-chip v-for="m in selected" :key="m.did" closable :aria-label="m.handle" @click:close="toggle(m)">
            {{ m.displayName || m.handle }}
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
        <v-alert v-if="message" type="warning" variant="tonal" class="mt-3">{{ message }}</v-alert>
        <v-list class="mt-2" lines="two">
          <v-list-item
            v-for="a in results"
            :key="a.did"
            :title="a.displayName || a.handle"
            :subtitle="`@${a.handle}`"
            :disabled="busy"
            :active="isSelected(a)"
            @click="group ? toggle(a) : startDirect(a)"
          >
            <template #prepend>
              <UserAvatar :profile="a" :size="40" :link="false" class="mr-3" />
            </template>
            <template v-if="group" #append>
              <v-icon :icon="isSelected(a) ? 'mdi-checkbox-marked' : 'mdi-checkbox-blank-outline'" />
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="open = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn v-if="group" color="primary" variant="flat" :loading="busy" :disabled="!canCreateGroup" @click="createGroup">
          {{ $t('chat.create') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { watchDebounced } from '@vueuse/core'
import { RichText } from '@atproto/api'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAgent } from '@/lib/agent'
import { MAX_GROUP_NAME_GRAPHEMES, useChatAgent } from '@/lib/chat'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import type { ProfileViewBasic } from '@/types'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{ group?: boolean }>()

const router = useRouter()
const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()

const query = ref('')
const name = ref('')
const results = ref<ProfileViewBasic[]>([])
const selected = ref<ProfileViewBasic[]>([])
const busy = ref(false)
const message = ref('')

const graphemes = (v: string) => new RichText({ text: v ?? '' }).graphemeLength
const isSelected = (a: ProfileViewBasic) => selected.value.some((m) => m.did === a.did)
const canCreateGroup = computed(
  () => !busy.value && selected.value.length > 0 && name.value.trim().length > 0 && graphemes(name.value) <= MAX_GROUP_NAME_GRAPHEMES,
)

watch(open, (v) => {
  if (v) {
    query.value = ''
    name.value = ''
    results.value = []
    selected.value = []
    message.value = ''
  }
})

// 入力に合わせてユーザーを検索する (app.bsky.actor.searchActorsTypeahead)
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
      results.value = data.actors.filter((a) => a.did !== accounts.activeDid)
    } catch (e) {
      catchError(e)
    }
  },
  { debounce: 250 },
)

function toggle(a: ProfileViewBasic) {
  selected.value = isSelected(a) ? selected.value.filter((m) => m.did !== a.did) : [...selected.value, a]
}

/** 1 対 1 の会話を開く (相手の受信設定でメッセージできない場合は知らせる) */
async function startDirect(a: ProfileViewBasic) {
  busy.value = true
  message.value = ''
  try {
    const chat = useChatAgent()
    const { data } = await chat.chat.bsky.convo.getConvoAvailability({ members: [a.did] })
    if (!data.canChat) {
      message.value = t('chat.cannotMessage', { handle: a.handle })
      return
    }
    const convo = data.convo ?? (await chat.chat.bsky.convo.getConvoForMembers({ members: [a.did] })).data.convo
    open.value = false
    router.push({ name: 'chatConvo', params: { convoId: convo.id } })
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}

async function createGroup() {
  if (!props.group || !canCreateGroup.value) return
  busy.value = true
  try {
    const { data } = await useChatAgent().chat.bsky.group.createGroup({
      name: name.value.trim(),
      members: selected.value.map((m) => m.did),
    })
    open.value = false
    router.push({ name: 'chatConvo', params: { convoId: data.convo.id } })
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = false
  }
}
</script>
