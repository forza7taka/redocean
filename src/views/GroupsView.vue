<template>
  <div class="page page--narrow">
    <PageHeader :title="$t('spaces.groups.title')">
      <template v-if="settings.features.sharedGroups && accounts.activeDid" #actions>
        <v-btn v-if="smAndUp" variant="text" prepend-icon="mdi-plus" @click="openCreate">{{ $t('spaces.groups.create') }}</v-btn>
        <v-btn v-else variant="text" icon="mdi-plus" :aria-label="$t('spaces.groups.create')" @click="openCreate" />
      </template>
    </PageHeader>

    <SpaceFeatureOff v-if="!settings.features.sharedGroups" feature="sharedGroups" />

    <div v-else class="pa-4">
      <SpaceNotice :error="error" />
      <v-alert type="info" variant="tonal" density="compact" class="mb-3">
        <p class="mb-1">{{ $t('spaces.groups.help') }}</p>
        <p class="mb-1">{{ $t('spaces.common.redoceanOnly') }}</p>
        <p class="mb-0">{{ $t('spaces.common.notEncrypted') }}</p>
      </v-alert>

      <p v-if="loading" class="text-medium-emphasis">{{ $t('common.loading') }}</p>
      <v-alert v-else-if="loadFailed" type="error" variant="tonal" density="compact" class="mb-3">
        {{ $t('common.loadFailed') }}
        <template #append>
          <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
        </template>
      </v-alert>

      <template v-else>
        <section :aria-labelledby="`${uid}-mine`" class="mb-4">
          <h2 :id="`${uid}-mine`" class="section-title">{{ $t('spaces.groups.mine') }}</h2>
          <p v-if="!mine.length" class="text-medium-emphasis">{{ $t('spaces.groups.noneMine') }}</p>
          <v-list v-else class="groups__list" density="comfortable" role="none">
            <v-list-item
              v-for="g in mine"
              :key="g.ref"
              :to="groupRoute(g.ref)"
              :prepend-icon="kindIcon(g.info?.kind)"
              :title="g.info?.name ?? $t('spaces.groups.unnamed')"
              :subtitle="g.info ? $t(`spaces.groups.kind.${g.info.kind}`) : undefined"
            />
          </v-list>
        </section>

        <section :aria-labelledby="`${uid}-joined`">
          <h2 :id="`${uid}-joined`" class="section-title">{{ $t('spaces.groups.joined') }}</h2>
          <p v-if="!joined.length" class="text-medium-emphasis">{{ $t('spaces.groups.noneJoined') }}</p>
          <v-list v-else class="groups__list" density="comfortable" role="none">
            <v-list-item
              v-for="g in joined"
              :key="g.ref"
              :to="groupRoute(g.ref)"
              prepend-icon="mdi-account-group-outline"
              :title="g.label || $t('spaces.groups.unnamed')"
              :subtitle="$t('spaces.groups.owner', { handle: handleOf(g.authority) })"
            />
          </v-list>
        </section>
      </template>
    </div>

    <v-dialog v-model="createOpen" max-width="480" :persistent="creating">
      <v-card :title="$t('spaces.groups.create')">
        <form @submit.prevent="create">
          <v-card-text>
            <v-text-field
              v-model="form.name"
              :label="$t('spaces.groups.name')"
              variant="outlined"
              density="comfortable"
              :counter="MAX_GROUP_NAME_GRAPHEMES"
              persistent-counter
              :counter-value="graphemeCount"
              :error-messages="nameError"
              :disabled="creating"
              autocomplete="off"
            />
            <v-textarea
              v-model="form.description"
              :label="$t('spaces.groups.description')"
              variant="outlined"
              density="comfortable"
              rows="2"
              auto-grow
              :counter="MAX_GROUP_DESCRIPTION_GRAPHEMES"
              persistent-counter
              :counter-value="graphemeCount"
              :error-messages="descriptionError"
              :disabled="creating"
            />
            <v-radio-group v-model="form.kind" :label="$t('spaces.groups.kindLabel')" :disabled="creating" hide-details>
              <v-radio value="board" :label="$t('spaces.groups.kind.board')" />
              <v-radio value="list" :label="$t('spaces.groups.kind.list')" />
            </v-radio-group>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn variant="text" :disabled="creating" @click="createOpen = false">{{ $t('common.cancel') }}</v-btn>
            <v-btn type="submit" color="primary" variant="flat" :loading="creating" :disabled="!form.name.trim() || !!problem">
              {{ $t('spaces.groups.createButton') }}
            </v-btn>
          </v-card-actions>
        </form>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import PageHeader from '@/components/common/PageHeader.vue'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceFeatureOff from '@/components/space/SpaceFeatureOff.vue'
import { useAgent } from '@/lib/agent'
import {
  GroupCleanedUpError,
  MAX_GROUP_DESCRIPTION_BYTES,
  MAX_GROUP_DESCRIPTION_GRAPHEMES,
  MAX_GROUP_NAME_BYTES,
  MAX_GROUP_NAME_GRAPHEMES,
  createGroup,
  groupInfoProblem,
  listOwnGroups,
  loadGroupInfo,
} from '@/lib/group'
import { graphemeCount, textLength } from '@/lib/spaceContent'
import type { GroupInfo, GroupKind } from '@/lib/group'
import { GROUP_SPACE_TYPE } from '@/lib/space'
import { listJoined } from '@/lib/spaceShare'
import type { JoinedSpace } from '@/lib/spaceShare'
import { createLoadGuard, newTid } from '@/lib/spaceContent'
import { useSpaceProfiles } from '@/lib/useSpaceProfiles'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'

/** グループの一覧 (#221): 自分のもの・参加したもの、グループを作る */
const { t } = useI18n()
const { smAndUp } = useDisplay()
const router = useRouter()
const uid = useId()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const toast = useToast()
const { catchError } = useCatchError()
const { load: loadProfiles, reset: resetProfiles, handleOf } = useSpaceProfiles()

const mine = ref<{ ref: string; info: GroupInfo | null }[]>([])
const joined = ref<JoinedSpace[]>([])
const loading = ref(false)
const loadFailed = ref(false)
const error = ref<unknown>(null)
const guard = createLoadGuard()

const createOpen = ref(false)
const creating = ref(false)
const form = reactive({ name: '', description: '', kind: 'board' as GroupKind })
/** 作成ごとの skey (送り直しても 2 つ作らない) */
let createSkey = ''
const problem = computed(() => (form.name ? groupInfoProblem(form) : null))
// 文字数 (書記素) とカウンターをそろえ、バイトの上限で長すぎるときはバイトで出す (#226)
const nameError = computed(() => {
  if (problem.value === 'nameEmpty') return t('spaces.groups.problem.nameEmpty')
  if (problem.value !== 'nameTooLong') return undefined
  return textLength(form.name, MAX_GROUP_NAME_GRAPHEMES, MAX_GROUP_NAME_BYTES).over === 'bytes'
    ? t('spaces.common.textTooManyBytes', { n: MAX_GROUP_NAME_BYTES })
    : t('spaces.groups.problem.nameTooLong')
})
const descriptionError = computed(() => {
  if (!form.description) return undefined
  const over = textLength(form.description, MAX_GROUP_DESCRIPTION_GRAPHEMES, MAX_GROUP_DESCRIPTION_BYTES).over
  if (over === 'bytes') return t('spaces.common.textTooManyBytes', { n: MAX_GROUP_DESCRIPTION_BYTES })
  return over ? t('spaces.groups.problem.descriptionTooLong') : undefined
})

const groupRoute = (ref: string) => ({ name: 'group', query: { ref } })
const kindIcon = (kind?: GroupKind) => (kind === 'list' ? 'mdi-format-list-bulleted' : 'mdi-forum-outline')

async function load() {
  const did = accounts.activeDid
  const token = guard.begin(did)
  if (!did || !settings.features.sharedGroups) return
  loading.value = true
  loadFailed.value = false
  try {
    const agent = useAgent()
    const [own, all] = await Promise.all([listOwnGroups(agent, did), listJoined(agent, did)])
    if (!guard.isCurrent(token, accounts.activeDid)) return
    const infos = await Promise.all(own.map((r) => loadGroupInfo(agent, did, r).catch(() => null)))
    if (!guard.isCurrent(token, accounts.activeDid)) return
    mine.value = own.map((r, i) => ({ ref: r.ref, info: infos[i] ?? null }))
    joined.value = all.filter((j) => j.type === GROUP_SPACE_TYPE)
    error.value = null
    void loadProfiles(joined.value.map((j) => j.authority))
  } catch (e) {
    if (!guard.isCurrent(token, accounts.activeDid)) return
    loadFailed.value = true
    error.value = e
  } finally {
    if (guard.isCurrent(token, accounts.activeDid)) loading.value = false
  }
}

watch(
  () => [accounts.activeDid, settings.features.sharedGroups],
  () => {
    guard.invalidate()
    mine.value = []
    joined.value = []
    loading.value = false
    createOpen.value = false
    resetProfiles()
    void load()
  },
  { immediate: true },
)
let activatedOnce = false
onActivated(() => {
  if (activatedOnce) void load()
  activatedOnce = true
})

function openCreate() {
  form.name = ''
  form.description = ''
  form.kind = 'board'
  createSkey = newTid()
  createOpen.value = true
}

async function create() {
  const did = accounts.activeDid
  if (!did || creating.value || groupInfoProblem(form)) return
  creating.value = true
  const info: GroupInfo = { name: form.name, kind: form.kind, ...(form.description.trim() ? { description: form.description } : {}) }
  try {
    const ref = await createGroup(useAgent(), did, createSkey, info)
    error.value = null
    createOpen.value = false
    if (accounts.activeDid !== did) return
    toast.success(t('spaces.groups.created'))
    void router.push(groupRoute(ref.ref))
  } catch (e) {
    if (e instanceof GroupCleanedUpError) createSkey = newTid()
    error.value = e
    catchError(e)
  } finally {
    creating.value = false
  }
}
</script>

<style scoped>
.groups__list {
  padding: 0;
}
</style>
