<template>
  <section class="profile-links" aria-labelledby="profile-links-title">
    <h2 id="profile-links-title" class="profile-links__title">{{ $t('profileLinks.title') }}</h2>
    <p class="text-body-small text-medium-emphasis mb-2">{{ $t('profileLinks.help', { max: MAX_LINKS }) }}</p>
    <v-alert v-if="error" type="warning" variant="tonal" density="compact" class="mb-2">{{ $t('profileLinks.loadFailed') }}</v-alert>
    <div v-else-if="!loaded" class="text-body-small text-medium-emphasis py-2">{{ $t('common.loading') }}</div>
    <template v-else>
      <p v-if="!modelValue.length" class="text-body-medium text-medium-emphasis py-2 mb-0">{{ $t('profileLinks.empty') }}</p>
      <ol v-else class="profile-links__list">
        <li v-for="(link, i) in modelValue" :key="link.key" class="profile-links__item">
          <div class="profile-links__text">
            <span class="profile-links__label">{{ linkLabel(link) }}</span>
            <span class="profile-links__url text-body-small text-medium-emphasis">{{ link.url }}</span>
          </div>
          <div class="profile-links__actions">
            <v-btn
              icon="mdi-arrow-up"
              variant="text"
              size="small"
              :disabled="i === 0"
              :aria-label="$t('profileLinks.moveUp', { name: linkLabel(link) })"
              @click="move(i, -1)"
            />
            <v-btn
              icon="mdi-arrow-down"
              variant="text"
              size="small"
              :disabled="i === modelValue.length - 1"
              :aria-label="$t('profileLinks.moveDown', { name: linkLabel(link) })"
              @click="move(i, 1)"
            />
            <v-btn
              icon="mdi-pencil-outline"
              variant="text"
              size="small"
              :aria-label="$t('profileLinks.editLink', { name: linkLabel(link) })"
              @click="openEdit(i)"
            />
            <v-btn
              icon="mdi-delete-outline"
              variant="text"
              size="small"
              :aria-label="$t('profileLinks.remove', { name: linkLabel(link) })"
              @click="remove(i)"
            />
          </div>
        </li>
      </ol>
      <v-btn prepend-icon="mdi-plus" variant="outlined" class="mt-2" :disabled="modelValue.length >= MAX_LINKS" @click="openAdd">
        {{ $t('profileLinks.add') }}
      </v-btn>
      <p v-if="modelValue.length >= MAX_LINKS" class="text-body-small text-medium-emphasis mt-2 mb-0">
        {{ $t('profileLinks.full', { max: MAX_LINKS }) }}
      </p>
      <p class="text-body-small text-medium-emphasis mt-2 mb-0">{{ $t('profileLinks.saveHint') }}</p>
    </template>

    <v-dialog v-model="dialog" max-width="480">
      <v-card :title="editing === null ? $t('profileLinks.add') : $t('profileLinks.editTitle')">
        <v-card-text>
          <v-form @submit.prevent="apply">
            <v-text-field
              v-model="urlInput"
              :label="$t('profileLinks.url')"
              :hint="$t('profileLinks.urlHint')"
              persistent-hint
              type="url"
              inputmode="url"
              autocomplete="url"
              variant="outlined"
              :error-messages="urlTouched && urlError ? $t(`profileLinks.urlErrors.${urlError}`) : undefined"
              class="mb-2"
              @blur="urlTouched = true"
            />
            <v-text-field
              v-model="titleInput"
              :label="$t('profileLinks.linkTitle')"
              :hint="$t('profileLinks.linkTitleHint')"
              persistent-hint
              autocomplete="off"
              variant="outlined"
              :counter="MAX_TITLE_GRAPHEMES"
              :counter-value="(v: string) => graphemes(v.trim())"
              :error-messages="titleError ? $t('common.tooLong') : undefined"
            />
          </v-form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialog = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn color="primary" variant="flat" :disabled="urlError !== null || titleError !== null" @click="apply">
            {{ editing === null ? $t('profileLinks.addButton') : $t('common.ok') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RichText } from '@atproto/api'
import {
  MAX_LINKS,
  MAX_TITLE_GRAPHEMES,
  linkLabel,
  moveLink,
  newLinkKey,
  normalizeLinkUrl,
  validateLinkTitle,
  validateLinkUrl,
} from '@/lib/profileLinks'
import type { EditableLink } from '@/lib/profileLinks'

const props = defineProps<{ modelValue: EditableLink[]; loaded: boolean; error: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [EditableLink[]] }>()

const graphemes = (v: string) => new RichText({ text: v }).graphemeLength

const dialog = ref(false)
/** 編集中のリンクの位置 (null は追加) */
const editing = ref<number | null>(null)
const urlInput = ref('')
const titleInput = ref('')
const urlTouched = ref(false)

const normalizedUrl = computed(() => normalizeLinkUrl(urlInput.value))
const urlError = computed(() => validateLinkUrl(normalizedUrl.value))
const titleError = computed(() => validateLinkTitle(titleInput.value))

function openAdd() {
  editing.value = null
  urlInput.value = ''
  titleInput.value = ''
  urlTouched.value = false
  dialog.value = true
}

function openEdit(index: number) {
  const link = props.modelValue[index]
  if (!link) return
  editing.value = index
  urlInput.value = link.url
  titleInput.value = link.title
  urlTouched.value = true
  dialog.value = true
}

function apply() {
  urlTouched.value = true
  if (urlError.value || titleError.value) return
  const url = normalizedUrl.value
  const title = titleInput.value.trim()
  const list = [...props.modelValue]
  if (editing.value === null) {
    if (list.length >= MAX_LINKS) return
    list.push({ key: newLinkKey(), url, title })
  } else {
    const current = list[editing.value]
    if (current) list[editing.value] = { ...current, url, title }
  }
  emit('update:modelValue', list)
  dialog.value = false
}

function move(index: number, delta: -1 | 1) {
  emit('update:modelValue', moveLink(props.modelValue, index, delta))
}

function remove(index: number) {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
}
</script>

<style scoped>
.profile-links {
  margin-top: 16px;
}

.profile-links__title {
  font-size: var(--font-size-18, 1.125rem);
  font-weight: 700;
  margin: 0 0 4px;
}

.profile-links__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.profile-links__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 8px 0;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.profile-links__text {
  flex: 1 1 140px;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.profile-links__label,
.profile-links__url {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-links__label {
  font-weight: 700;
}

.profile-links__actions {
  display: flex;
  flex: 0 0 auto;
  margin-left: auto;
}
</style>
