<template>
  <v-dialog :model-value="modelValue" max-width="520" @update:model-value="$emit('update:modelValue', $event)">
    <v-card :title="list ? $t('lists.edit') : $t('lists.create')">
      <v-card-text>
        <v-form @submit.prevent="save">
          <v-text-field
            v-model="name"
            :label="$t('lists.name')"
            :counter="MAX_LIST_NAME_BYTES"
            :counter-value="(v: string) => utf8Length(v.trim())"
            :rules="[
              (v: string) => !!v.trim() || $t('common.required'),
              (v: string) => utf8Length(v.trim()) <= MAX_LIST_NAME_BYTES || $t('lists.nameTooLong'),
            ]"
            autocomplete="off"
          />
          <v-textarea
            v-model="description"
            :label="$t('lists.description')"
            :counter="MAX_LIST_DESCRIPTION_GRAPHEMES"
            :counter-value="(v: string) => graphemeLength(v.trim())"
            :rules="[() => error !== 'descriptionTooLong' || $t('common.tooLong')]"
            rows="3"
            auto-grow
          />
          <v-radio-group v-if="!list" v-model="purpose" :label="$t('lists.purpose')" hide-details>
            <v-radio :value="CURATE_LIST">
              <template #label>
                <span
                  ><strong>{{ $t('lists.curate') }}</strong
                  ><span class="d-block text-body-small text-medium-emphasis">{{ $t('lists.curateHelp') }}</span></span
                >
              </template>
            </v-radio>
            <v-radio :value="MOD_LIST">
              <template #label>
                <span
                  ><strong>{{ $t('lists.mod') }}</strong
                  ><span class="d-block text-body-small text-medium-emphasis">{{ $t('lists.modHelp') }}</span></span
                >
              </template>
            </v-radio>
          </v-radio-group>
          <p v-else class="text-body-small text-medium-emphasis mb-0">{{ $t('lists.purposeFixed') }}</p>
        </v-form>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn color="primary" variant="flat" :loading="saving" :disabled="error !== null" @click="save">{{ $t('common.save') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  CURATE_LIST,
  MAX_LIST_DESCRIPTION_GRAPHEMES,
  MAX_LIST_NAME_BYTES,
  MOD_LIST,
  createList,
  graphemeLength,
  updateList,
  utf8Length,
  validateListInput,
} from '@/lib/lists'
import type { ListPurpose, ListView } from '@/lib/lists'
import { useAccountsStore } from '@/stores/accounts'
import { useCatchError } from '@/common/catchError'

const props = withDefaults(defineProps<{ modelValue: boolean; list?: ListView | null }>(), { list: null })
const emit = defineEmits<{ 'update:modelValue': [boolean]; saved: [string] }>()

const accounts = useAccountsStore()
const { catchError } = useCatchError()
const name = ref('')
const description = ref('')
const purpose = ref<ListPurpose>(CURATE_LIST)
const saving = ref(false)
const error = computed(() => validateListInput({ name: name.value, description: description.value }))

// 開くたびに対象のリストの内容 (新規なら空) を入れ直す
watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    name.value = props.list?.name ?? ''
    description.value = props.list?.description ?? ''
    purpose.value = props.list?.purpose === MOD_LIST ? MOD_LIST : CURATE_LIST
  },
  { immediate: true },
)

async function save() {
  const myDid = accounts.activeDid
  if (!myDid || error.value || saving.value) return
  saving.value = true
  try {
    const input = { name: name.value, description: description.value }
    let uri: string
    if (props.list) {
      await updateList(myDid, props.list.uri, input)
      uri = props.list.uri
    } else {
      uri = await createList(myDid, { ...input, purpose: purpose.value })
    }
    emit('update:modelValue', false)
    emit('saved', uri)
  } catch (e) {
    catchError(e)
  } finally {
    saving.value = false
  }
}
</script>
