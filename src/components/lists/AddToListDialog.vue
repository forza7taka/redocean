<template>
  <v-dialog :model-value="modelValue" max-width="480" scrollable @update:model-value="$emit('update:modelValue', $event)">
    <v-card :title="$t('lists.addToListTitle', { handle: profile.handle })">
      <v-card-text class="px-2">
        <div v-if="loading" class="d-flex justify-center pa-4">
          <v-progress-circular indeterminate :aria-label="$t('common.loading')" />
        </div>
        <v-alert v-else-if="error" type="error" variant="tonal">{{ error }}</v-alert>
        <p v-else-if="lists.length === 0" class="pa-2 mb-0">{{ $t('lists.noOwnLists') }}</p>
        <v-list v-else density="compact" role="none">
          <v-list-item v-for="item in lists" :key="item.list.uri" role="none">
            <v-checkbox
              :model-value="Boolean(item.listItem)"
              :disabled="busy === item.list.uri"
              hide-details
              density="compact"
              @update:model-value="toggle(item)"
            >
              <template #label>
                <span class="add-to-list__label">
                  <span class="add-to-list__name">{{ item.list.name }}</span>
                  <span class="text-body-small text-medium-emphasis">{{
                    item.list.purpose === MOD_LIST ? $t('lists.mod') : $t('lists.curate')
                  }}</span>
                </span>
              </template>
            </v-checkbox>
          </v-list-item>
        </v-list>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" prepend-icon="mdi-format-list-bulleted" :to="{ name: 'lists' }">{{ $t('lists.manageLists') }}</v-btn>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppBskyGraphGetListsWithMembership } from '@atproto/api'
import { useAgent } from '@/lib/agent'
import { MOD_LIST, addToList, removeFromList } from '@/lib/lists'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { asError } from '@/types'
import type { AnyProfileView } from '@/types'

type Item = AppBskyGraphGetListsWithMembership.ListWithMembership

const props = defineProps<{ modelValue: boolean; profile: AnyProfileView }>()
defineEmits<{ 'update:modelValue': [boolean] }>()

const { t } = useI18n()
const accounts = useAccountsStore()
const { catchError } = useCatchError()
const toast = useToast()
const lists = ref<Item[]>([])
const loading = ref(false)
const error = ref('')
const busy = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const items: Item[] = []
    let cursor: string | undefined
    // 自分のリスト (ユーザーリストとモデレーションリスト) と、この相手が入っているかどうか
    do {
      const { data } = await useAgent().app.bsky.graph.getListsWithMembership({
        actor: props.profile.did,
        purposes: ['curatelist', 'modlist'],
        cursor,
        limit: 100,
      })
      items.push(...data.listsWithMembership)
      cursor = data.cursor
    } while (cursor && items.length < 500)
    lists.value = items
  } catch (e) {
    error.value = asError(e).message ?? String(e)
  } finally {
    loading.value = false
  }
}

async function toggle(item: Item) {
  const myDid = accounts.activeDid
  if (!myDid || busy.value) return
  busy.value = item.list.uri
  try {
    if (item.listItem) {
      await removeFromList(myDid, item.listItem.uri)
      item.listItem = undefined
      toast.success(t('lists.removed', { list: item.list.name }))
    } else {
      const uri = await addToList(myDid, item.list.uri, props.profile.did)
      item.listItem = { uri, subject: props.profile as Item['list']['creator'] }
      toast.success(t('lists.added', { list: item.list.name }))
    }
  } catch (e) {
    catchError(e)
  } finally {
    busy.value = null
  }
}

watch(
  () => props.modelValue,
  (open) => open && load(),
  { immediate: true },
)
</script>

<style scoped>
.add-to-list__label {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.add-to-list__name {
  overflow-wrap: anywhere;
}
</style>
