<template>
  <div class="page">
    <PageHeader :title="info?.name ?? $t('spaces.groups.title')" />

    <SpaceFeatureOff v-if="!settings.features.sharedGroups" feature="sharedGroups" />

    <v-alert v-else-if="!space" type="error" variant="tonal" class="ma-4">{{ $t('spaces.groups.invalid') }}</v-alert>

    <template v-else>
      <div class="pa-4 pb-0">
        <SpaceNotice :error="error" />
        <p v-if="info?.description" class="group__description">{{ info.description }}</p>
        <p class="text-body-small text-medium-emphasis">
          {{ info ? $t(`spaces.groups.kind.${info.kind}`) : '' }}
          <template v-if="!isOwner"> · {{ $t('spaces.groups.owner', { handle: handleOf(space.authority) }) }}</template>
        </p>
        <v-alert type="info" variant="tonal" density="compact" class="mb-3">
          <p class="mb-1">{{ $t('spaces.common.redoceanOnly') }}</p>
          <p class="mb-0">{{ $t('spaces.common.notEncrypted') }}</p>
        </v-alert>

        <v-alert v-if="revoked" type="warning" variant="tonal" class="mb-3" role="status">
          <p class="mb-2">{{ $t('spaces.groups.revoked') }}</p>
          <v-btn v-if="isJoined" size="small" variant="outlined" :loading="leaving" @click="leave">{{ $t('spaces.common.forget') }}</v-btn>
        </v-alert>
        <v-alert v-if="failed > 0" type="warning" variant="tonal" density="compact" class="mb-2" role="status">
          {{ $t('spaces.common.failed', { n: failed }) }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
          </template>
        </v-alert>
        <!-- 書いた人が多すぎて、一部の人の分を読んでいない (#226) -->
        <v-alert v-if="truncated" type="info" variant="tonal" density="compact" class="mb-2" role="status">
          {{ $t('spaces.common.writersOmitted', { max: MAX_WRITERS }) }}
        </v-alert>
        <v-alert v-if="loadFailed" type="error" variant="tonal" density="compact" class="mb-2">
          {{ $t('common.loadFailed') }}
          <template #append>
            <v-btn size="small" variant="text" @click="load">{{ $t('common.retry') }}</v-btn>
          </template>
        </v-alert>
        <p v-if="loading && !info" class="text-medium-emphasis">{{ $t('common.loading') }}</p>
        <!-- 作るのが途中で失敗した・形式が正しくないグループ (いじわるテストの指摘)。持ち主には下に削除を出す -->
        <v-alert
          v-if="!loading && !loadFailed && !revoked && !redirecting && !info"
          type="warning"
          variant="tonal"
          density="compact"
          class="mb-2"
        >
          {{ $t('spaces.groups.infoMissing') }}
        </v-alert>
      </div>

      <template v-if="info && !revoked">
        <!-- 掲示板 -->
        <template v-if="info.kind === 'board'">
          <section class="px-4" :aria-labelledby="`${uid}-write`">
            <h2 :id="`${uid}-write`" class="sr-only">{{ $t('spaces.groups.writeLabel') }}</h2>
            <SpaceComposer
              ref="composer"
              :label="$t('spaces.groups.writeLabel')"
              :button-label="$t('spaces.groups.write')"
              :busy="writing"
              @submit="write"
            />
          </section>
          <section class="mt-3" :aria-labelledby="`${uid}-notes`">
            <h2 :id="`${uid}-notes`" class="section-title px-4">{{ $t('spaces.groups.kind.board') }}</h2>
            <p v-if="!loading && !notes.length" class="px-4 text-medium-emphasis">{{ $t('spaces.groups.boardEmpty') }}</p>
            <SpaceTextItem
              v-for="n in notes"
              :key="`${n.author}/${n.rkey}`"
              :author="n.author"
              :profile="profiles.get(n.author)"
              :text="n.text"
              :created-at="n.createdAt"
              :deletable="n.author === accounts.activeDid"
              :deleting="deleting === n.rkey"
              :delete-label="$t('spaces.groups.deleteNote')"
              @delete="askDeleteNote(n)"
            />
          </section>
        </template>

        <!-- 共同のリスト -->
        <template v-else>
          <section class="px-4" :aria-labelledby="`${uid}-add`">
            <h2 :id="`${uid}-add`" class="sr-only">{{ $t('spaces.groups.addAccount') }}</h2>
            <form class="group__add" @submit.prevent="addAccount">
              <v-text-field
                v-model="addHandle"
                :label="$t('spaces.groups.addAccountLabel')"
                :placeholder="$t('spaces.members.handlePlaceholder')"
                :error-messages="addError ?? undefined"
                density="compact"
                variant="outlined"
                maxlength="253"
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                hide-details="auto"
                :disabled="adding"
                @update:model-value="addError = null"
              />
              <v-text-field
                v-model="addNote"
                :label="$t('spaces.groups.noteLabel')"
                density="compact"
                variant="outlined"
                :counter="MAX_LIST_NOTE_GRAPHEMES"
                persistent-counter
                :counter-value="graphemeCount"
                :error-messages="noteError"
                autocomplete="off"
                hide-details="auto"
                :disabled="adding"
              />
              <v-btn type="submit" variant="outlined" :loading="adding" :disabled="!addHandle.trim() || adding || noteTooLong">
                {{ $t('spaces.groups.addAccount') }}
              </v-btn>
            </form>
          </section>
          <section class="mt-3" :aria-labelledby="`${uid}-list`">
            <h2 :id="`${uid}-list`" class="section-title px-4">{{ $t('spaces.groups.kind.list') }}</h2>
            <p v-if="!loading && !entries.length" class="px-4 text-medium-emphasis">{{ $t('spaces.groups.listEmpty') }}</p>
            <ul class="group__entries">
              <li v-for="e in entries" :key="e.subject" class="group__entry">
                <UserAvatar :profile="profiles.get(e.subject) ?? null" :size="40" />
                <div class="group__entry-body">
                  <router-link :to="profileRoute(profiles.get(e.subject)?.handle ?? e.subject)" class="group__entry-name">
                    <span class="d-block text-truncate font-weight-bold">{{ nameOf(e.subject) }}</span>
                    <span class="d-block text-truncate text-body-small text-medium-emphasis">{{ handleText(e.subject) }}</span>
                  </router-link>
                  <p class="text-body-small text-medium-emphasis mb-0">
                    {{ $t('spaces.groups.addedBy', { names: e.addedBy.map(handleText).join(', ') }) }}
                  </p>
                  <p v-for="(n, i) in e.notes" :key="i" class="group__entry-note text-body-small mb-0">
                    {{ handleText(n.author) }}: {{ n.note }}
                  </p>
                </div>
                <v-btn
                  v-if="e.myRkeys.length"
                  icon="mdi-close"
                  size="small"
                  variant="text"
                  :loading="removingSubject === e.subject"
                  :aria-label="$t('spaces.groups.removeMine', { handle: handleOf(e.subject) })"
                  @click="removeAccount(e)"
                />
              </li>
            </ul>
          </section>
        </template>
      </template>

      <!-- 持ち主: メンバーと削除。メンバー: 抜ける -->
      <div class="pa-4">
        <template v-if="isOwner">
          <SpaceMembers
            :space-ref="space.ref"
            :write="true"
            :title="$t('spaces.groups.members')"
            :help="$t('spaces.groups.membersHelp')"
            :dm-message="(url: string) => $t('spaces.members.dmTextGroup', { name: info?.name ?? '', url })"
            @error="error = $event"
          />
          <v-btn
            class="mt-4"
            color="error"
            variant="outlined"
            prepend-icon="mdi-delete-outline"
            :loading="deletingGroup"
            @click="deleteOpen = true"
          >
            {{ $t('spaces.groups.deleteGroup') }}
          </v-btn>
        </template>
        <template v-else-if="!isOwner && isJoined && !revoked">
          <p class="text-body-small text-medium-emphasis">{{ $t('spaces.groups.leaveNote') }}</p>
          <v-btn variant="outlined" prepend-icon="mdi-exit-run" :loading="leaving" @click="leaveOpen = true">{{
            $t('spaces.groups.leave')
          }}</v-btn>
        </template>
      </div>
    </template>

    <SpaceConfirmDialog
      v-model="noteDeleteOpen"
      :title="$t('spaces.groups.deleteNote')"
      :text="$t('spaces.groups.deleteNoteConfirm')"
      :confirm-label="$t('spaces.common.delete')"
      @confirm="deleteNoteConfirmed"
    />
    <SpaceConfirmDialog
      v-model="deleteOpen"
      :title="$t('spaces.groups.deleteGroup')"
      :text="$t('spaces.groups.deleteGroupConfirm')"
      :confirm-label="$t('spaces.common.delete')"
      @confirm="deleteGroup"
    />
    <SpaceConfirmDialog
      v-model="leaveOpen"
      :title="$t('spaces.groups.leave')"
      :text="$t('spaces.groups.leaveNote')"
      :confirm-label="$t('spaces.common.leave')"
      @confirm="leave"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onUnmounted, ref as vueRef, useId, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import SpaceNotice from '@/components/space/SpaceNotice.vue'
import SpaceFeatureOff from '@/components/space/SpaceFeatureOff.vue'
import SpaceComposer from '@/components/space/SpaceComposer.vue'
import SpaceTextItem from '@/components/space/SpaceTextItem.vue'
import SpaceConfirmDialog from '@/components/space/SpaceConfirmDialog.vue'
import SpaceMembers from '@/components/space/SpaceMembers.vue'
import { useAgent } from '@/lib/agent'
import {
  MAX_LIST_NOTE_BYTES,
  MAX_LIST_NOTE_GRAPHEMES,
  addListItem,
  deleteNote,
  listItemRkey,
  listNoteTooLong,
  loadBoard,
  loadGroupInfo,
  loadList,
  mergeListItems,
  removeListItem,
  writeNote,
} from '@/lib/group'
import type { GroupInfo, GroupListItem, GroupNote, MergedListEntry } from '@/lib/group'
import { GROUP_SPACE_TYPE } from '@/lib/space'
import { MAX_WRITERS, deleteSharedSpace, isAccessRevoked, leaveSpace, listJoined, parseSharedRef } from '@/lib/spaceShare'
import { createLoadGuard, graphemeCount, newTid, textLength } from '@/lib/spaceContent'
import { useSpaceProfiles } from '@/lib/useSpaceProfiles'
import { paramString, profileRoute } from '@/lib/uri'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { ProfileViewDetailed } from '@/types'

/** グループ (#221): 掲示板か共同のリスト。参照はクエリから 1 回だけ読む (KeepAlive) */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const uid = useId()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const toast = useToast()
const { catchError } = useCatchError()
const { profiles, load: loadProfiles, reset: resetProfiles, handleOf } = useSpaceProfiles()
const composer = useTemplateRef<InstanceType<typeof SpaceComposer>>('composer')

const parsed = parseSharedRef(paramString(route.query.ref))
const space = parsed && parsed.type === GROUP_SPACE_TYPE ? parsed : null

const info = vueRef<GroupInfo | null>(null)
const notes = vueRef<GroupNote[]>([])
/** 全員の分のリストの項目 (まとめる前)。足す・外すときはここを変えてまとめ直す */
const items = vueRef<GroupListItem[]>([])
const failed = vueRef(0)
/** 書いた人が多すぎて、一部の人の分を読んでいない */
const truncated = vueRef(false)
const loading = vueRef(false)
const loadFailed = vueRef(false)
/** 参加していないので参加の画面へ回しているところ (その間「読み込めません」を出さない) */
const redirecting = vueRef(false)
const revoked = vueRef(false)
const isJoined = vueRef(false)
const error = vueRef<unknown>(null)
const writing = vueRef(false)
const deleting = vueRef<string | null>(null)
const noteDeleteOpen = vueRef(false)
const noteTarget = vueRef<GroupNote | null>(null)
const addHandle = vueRef('')
const addNote = vueRef('')
const addError = vueRef<string | null>(null)
const adding = vueRef(false)
const removingSubject = vueRef<string | null>(null)
const deleteOpen = vueRef(false)
const deletingGroup = vueRef(false)
const leaveOpen = vueRef(false)
const leaving = vueRef(false)
const guard = createLoadGuard()
/** 読み込み中のものを打ち切る (アカウントの切り替え・画面を離れた・読み直したとき。#226) */
let controller: AbortController | null = null
function abortLoad() {
  controller?.abort()
  controller = null
}
// メモは保存・取り込みと同じく書記素 (とバイト) で数える。maxlength は UTF-16 で数えるので使わない (#226)
const noteTooLong = computed(() => !!addNote.value.trim() && listNoteTooLong(addNote.value))
const noteError = computed(() => {
  if (!noteTooLong.value) return undefined
  return textLength(addNote.value, MAX_LIST_NOTE_GRAPHEMES, MAX_LIST_NOTE_BYTES).over === 'bytes'
    ? t('spaces.common.textTooManyBytes', { n: MAX_LIST_NOTE_BYTES })
    : t('spaces.common.textTooLong', { n: MAX_LIST_NOTE_GRAPHEMES })
})

const isOwner = computed(() => !!space && space.authority === accounts.activeDid)
const entries = computed<MergedListEntry[]>(() => mergeListItems(items.value, accounts.activeDid ?? ''))

const handleText = (did: string) => {
  const h = profiles.value.get(did)?.handle
  return h ? `@${h}` : did
}
const nameOf = (did: string) => profiles.value.get(did)?.displayName || profiles.value.get(did)?.handle || did

async function load() {
  const did = accounts.activeDid
  const token = guard.begin(did)
  // 前の読み込みは打ち切る (結果は guard でも捨てるが、問い合わせ自体を止める)
  abortLoad()
  if (!did || !space || !settings.features.sharedGroups) return
  const { signal } = (controller = new AbortController())
  loading.value = true
  loadFailed.value = false
  const agent = useAgent()
  try {
    // 参加の記録を読めなかったとき (一時的な通信の失敗など) は、参加の画面へ回さずに失敗として出す (再レビューの指摘)
    const joinedList = space.authority === did ? [] : await listJoined(agent, did, signal)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    isJoined.value = joinedList.some((j) => j.ref === space.ref)
    // 持ち主でも参加済みでもないグループは読みに行かない (レビューの指摘: 読むと、持ち主の PDS に
    // delegation token = 自分の DID が伝わる)。リンクを開いただけで伝わらないよう、参加の画面で確かめてもらう
    if (space.authority !== did && !isJoined.value) {
      redirecting.value = true
      void router.replace({ name: 'spaceJoin', query: { ref: space.ref } })
      return
    }
    const groupInfo = await loadGroupInfo(agent, did, space, signal)
    if (!guard.isCurrent(token, accounts.activeDid)) return
    info.value = groupInfo
    revoked.value = false
    if (groupInfo?.kind === 'board') {
      const board = await loadBoard(agent, did, space, signal)
      if (!guard.isCurrent(token, accounts.activeDid)) return
      notes.value = board.notes
      failed.value = board.failed
      truncated.value = board.truncated
      void loadProfiles([space.authority, ...board.notes.map((n) => n.author)])
    } else if (groupInfo?.kind === 'list') {
      const list = await loadList(agent, did, space, signal)
      if (!guard.isCurrent(token, accounts.activeDid)) return
      items.value = list.items
      failed.value = list.failed
      truncated.value = list.truncated
      void loadProfiles([space.authority, ...list.entries.flatMap((e) => [e.subject, ...e.addedBy])])
    } else {
      void loadProfiles([space.authority])
    }
    error.value = null
  } catch (e) {
    // 打ち切った読み込みは、エラーとして出さない
    if (signal.aborted || !guard.isCurrent(token, accounts.activeDid)) return
    if (isAccessRevoked(e)) revoked.value = true
    else loadFailed.value = true
    error.value = e
    void loadProfiles([space.authority])
  } finally {
    if (guard.isCurrent(token, accounts.activeDid)) loading.value = false
  }
}

watch(
  () => [accounts.activeDid, settings.features.sharedGroups],
  () => {
    guard.invalidate()
    info.value = null
    notes.value = []
    items.value = []
    failed.value = 0
    truncated.value = false
    revoked.value = false
    loading.value = false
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
// 画面を離れたら、読み込みを打ち切る (戻ってきたら読み直す)
onDeactivated(() => {
  abortLoad()
  guard.invalidate()
  loading.value = false
})
onUnmounted(abortLoad)

/**
 * 失敗した送信の rkey (応答が失われて失敗に見えただけのとき、同じ本文を送り直しても 1 件になるように使い回す。
 * putRecord は同じ rkey なら上書きになる。レビューの指摘)
 */
let failedNote: { did: string; text: string; rkey: string } | null = null

async function write(text: string) {
  const did = accounts.activeDid
  if (!did || !space || writing.value) return
  writing.value = true
  const rkey = failedNote && failedNote.did === did && failedNote.text === text ? failedNote.rkey : newTid()
  try {
    const note = await writeNote(useAgent(), did, space, rkey, text)
    failedNote = null
    error.value = null
    if (accounts.activeDid !== did) return
    composer.value?.clear()
    notes.value = [note, ...notes.value.filter((n) => !(n.author === did && n.rkey === rkey))]
    void loadProfiles([did])
    toast.success(t('spaces.groups.written'))
  } catch (e) {
    failedNote = { did, text, rkey }
    error.value = e
    catchError(e)
  } finally {
    writing.value = false
  }
}

function askDeleteNote(n: GroupNote) {
  noteTarget.value = n
  noteDeleteOpen.value = true
}

async function deleteNoteConfirmed() {
  const n = noteTarget.value
  const did = accounts.activeDid
  if (!n || !did || !space || n.author !== did || deleting.value) return
  deleting.value = n.rkey
  try {
    await deleteNote(useAgent(), did, space, n.rkey)
    if (accounts.activeDid !== did) return
    notes.value = notes.value.filter((x) => !(x.author === did && x.rkey === n.rkey))
    toast.success(t('spaces.common.deleted'))
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    deleting.value = null
  }
}

async function addAccount() {
  const did = accounts.activeDid
  const handle = addHandle.value.trim().replace(/^@/, '')
  if (!did || !space || !handle || adding.value) return
  adding.value = true
  const agent = useAgent()
  try {
    let profile: ProfileViewDetailed
    try {
      profile = (await agent.app.bsky.actor.getProfile({ actor: handle })).data
    } catch {
      addError.value = t('spaces.members.notFound')
      return
    }
    if (items.value.some((i) => i.author === did && i.subject === profile.did)) {
      addError.value = t('spaces.groups.alreadyAdded')
      return
    }
    const rkey = listItemRkey(profile.did, newTid)
    const item = await addListItem(agent, did, space, rkey, profile.did, addNote.value)
    error.value = null
    if (accounts.activeDid !== did) return
    items.value = [...items.value.filter((i) => !(i.author === did && i.rkey === rkey)), item]
    profiles.value = new Map(profiles.value).set(profile.did, profile)
    addHandle.value = ''
    addNote.value = ''
    toast.success(t('spaces.groups.addedAccount', { handle: profile.handle }))
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    adding.value = false
  }
}

async function removeAccount(e: MergedListEntry) {
  const did = accounts.activeDid
  if (!did || !space || removingSubject.value || !e.myRkeys.length) return
  removingSubject.value = e.subject
  const agent = useAgent()
  try {
    for (const rkey of e.myRkeys) await removeListItem(agent, did, space, rkey)
    if (accounts.activeDid !== did) return
    items.value = items.value.filter((i) => !(i.author === did && i.subject === e.subject))
    toast.success(t('spaces.groups.removedAccount', { handle: handleOf(e.subject) }))
  } catch (err) {
    error.value = err
    catchError(err)
  } finally {
    removingSubject.value = null
  }
}

async function deleteGroup() {
  const did = accounts.activeDid
  if (!did || !space || space.authority !== did || deletingGroup.value) return
  deletingGroup.value = true
  try {
    await deleteSharedSpace(useAgent(), space.ref)
    toast.success(t('spaces.groups.deleted'))
    if (accounts.activeDid === did) void router.replace({ name: 'groups' })
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    deletingGroup.value = false
  }
}

async function leave() {
  const did = accounts.activeDid
  if (!did || !space || leaving.value) return
  leaving.value = true
  try {
    await leaveSpace(useAgent(), did, space.ref)
    toast.success(t('spaces.common.forgotten'))
    if (accounts.activeDid === did) void router.replace({ name: 'groups' })
  } catch (e) {
    error.value = e
    catchError(e)
  } finally {
    leaving.value = false
  }
}
</script>

<style scoped>
.group__description {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0 0 8px;
}

.group__add {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group__add .v-btn {
  align-self: flex-end;
}

.group__entries {
  list-style: none;
  padding: 0;
  margin: 0;
}

.group__entry {
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.group__entry-body {
  flex: 1;
  min-width: 0;
}

.group__entry-name {
  display: block;
  color: inherit;
  text-decoration: none;
}

.group__entry-note {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
