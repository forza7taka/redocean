<template>
  <!-- 別のアカウントでいいね・リポスト (#177)。表示中のアカウントは切り替えない -->
  <v-dialog :model-value="modelValue" max-width="480" scrollable @update:model-value="emit('update:modelValue', $event)">
    <v-card :title="$t('multiAccount.act.title')">
      <v-card-text>
        <p class="text-body-small mb-3">{{ $t('multiAccount.act.note', { handle: accounts.active?.handle ?? '' }) }}</p>
        <p v-if="!shown.length" class="text-medium-emphasis">{{ $t('multiAccount.act.none') }}</p>
        <ul class="other-accounts" :aria-label="$t('multiAccount.act.title')">
          <li v-for="a in shown" :key="a.did" class="other-account">
            <div class="other-account__who">
              <v-avatar size="36" color="surface-variant" :style="ring(a.did)">
                <v-img v-if="a.avatar" :src="a.avatar" alt="" cover />
                <v-icon v-else icon="mdi-account" />
              </v-avatar>
              <div class="other-account__name">
                <strong class="text-truncate d-block">{{ a.displayName || a.handle }}</strong>
                <span class="text-body-small text-medium-emphasis text-truncate d-block">@{{ a.handle }}</span>
              </div>
            </div>
            <!-- 開いている間にログアウト・失効・削除したアカウントも、消さずに理由を示す (誤って別のアカウントを押さないように) -->
            <p v-if="isOut(a.did)" class="other-account__status text-body-small text-error" role="alert">
              {{ $t('multiAccount.compose.notSignedIn', { handle: a.handle }) }}
            </p>
            <div v-else-if="rows[a.did]?.status === 'loading'" class="other-account__status" role="status">
              <v-progress-circular indeterminate size="18" width="2" :aria-label="$t('common.loading')" />
            </div>
            <p v-else-if="rows[a.did]?.status === 'notFound'" class="other-account__status text-body-small text-medium-emphasis">
              {{ $t('multiAccount.act.unavailable') }}
            </p>
            <div v-else-if="rows[a.did]?.status === 'error'" class="other-account__status">
              <span class="text-body-small text-error" role="alert">{{ $t('multiAccount.act.loadFailed') }}</span>
              <v-btn size="small" variant="text" :aria-label="$t('multiAccount.act.retry', { handle: a.handle })" @click="load(a.did)">
                {{ $t('common.retry') }}
              </v-btn>
            </div>
            <div v-else-if="rows[a.did]?.state" class="other-account__actions">
              <v-btn
                size="small"
                variant="outlined"
                :prepend-icon="rows[a.did]!.state!.like ? 'mdi-heart' : 'mdi-heart-outline'"
                :color="rows[a.did]!.state!.like ? 'error' : undefined"
                :loading="busy[`${a.did} like`]"
                :aria-label="$t('multiAccount.act.likeAs', { handle: a.handle })"
                :aria-pressed="Boolean(rows[a.did]!.state!.like)"
                @click="act(a.did, a.handle, 'like')"
              >
                {{ $t('post.like') }}
              </v-btn>
              <v-btn
                size="small"
                variant="outlined"
                prepend-icon="mdi-repeat"
                :color="rows[a.did]!.state!.repost ? 'success' : undefined"
                :loading="busy[`${a.did} repost`]"
                :aria-label="$t('multiAccount.act.repostAs', { handle: a.handle })"
                :aria-pressed="Boolean(rows[a.did]!.state!.repost)"
                @click="act(a.did, a.handle, 'repost')"
              >
                {{ $t('post.repost') }}
              </v-btn>
            </div>
          </li>
        </ul>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn variant="text" @click="emit('update:modelValue', false)">{{ $t('common.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { agentFor, NotSignedInError } from '@/lib/agent'
import { otherSignedInAccounts } from '@/lib/multiAccount'
import { adjustCount, createActionGuard, loadPostState, recentStates, toggleAs } from '@/lib/otherAccountActions'
import type { AccountPostState, OtherAction } from '@/lib/otherAccountActions'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { Account, PostView } from '@/types'

const props = defineProps<{ modelValue: boolean; post: PostView }>()
const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>()

const { t } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()

interface Row {
  status: 'loading' | 'ready' | 'notFound' | 'error'
  state?: AccountPostState
}
const rows = reactive<Record<string, Row>>({})
const busy = reactive<Record<string, boolean>>({})
const guard = createActionGuard()

/** 操作できるアカウント (表示中以外のログイン中のアカウント。ログアウト・削除したらすぐ消える) */
const others = computed(() => otherSignedInAccounts(accounts.accounts, accounts.activeDid))
/** 開いたときに並べたアカウント (開いている間に減っても、行は残して理由を示す) */
const shown = ref<Pick<Account, 'did' | 'handle' | 'displayName' | 'avatar'>[]>([])
const isOut = (did: string) => !others.value.some((a) => a.did === did)

function ring(did: string) {
  const color = settings.prefsFor(did).color
  return color ? { outline: `2px solid ${color}`, outlineOffset: '2px' } : null
}

let loadSeq = 0
const latest: Record<string, number> = {}

/** そのアカウントで投稿を取り直し、いいね・リポスト済みかを調べる */
async function load(did: string) {
  const seq = ++loadSeq
  latest[did] = seq
  rows[did] = { status: 'loading' }
  try {
    // 少し前に操作した結果があれば、AppView の反映待ちの値より優先する (開き直したときの二重作成を防ぐ)
    const state = recentStates.prefer(did, props.post.uri, await loadPostState(await agentFor(did), props.post.uri))
    if (latest[did] !== seq) return
    rows[did] = state.found ? { status: 'ready', state } : { status: 'notFound' }
  } catch {
    if (latest[did] !== seq) return
    // ログインしていない (失効など) ときは、行の表示を isOut が優先する
    rows[did] = { status: 'error' }
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    shown.value = others.value.map(({ did, handle, displayName, avatar }) => ({ did, handle, displayName, avatar }))
    for (const a of shown.value) load(a.did)
  },
  { immediate: true },
)

const DONE: Record<OtherAction, [string, string]> = {
  like: ['multiAccount.act.likedAs', 'multiAccount.act.unlikedAs'],
  repost: ['multiAccount.act.repostedAs', 'multiAccount.act.unrepostedAs'],
}

async function act(did: string, handle: string, action: OtherAction) {
  const row = rows[did]
  if (!row?.state || row.status !== 'ready' || isOut(did)) return
  const key = `${did} ${action}`
  // 二重押し: 処理中なら何もしない
  if (guard.has(key)) return
  busy[key] = true
  try {
    await guard.run(key, async () => {
      const before = rows[did]?.state
      if (!before) return
      const undoing = Boolean(before[action])
      const next = await toggleAs(await agentFor(did), props.post, before, action)
      recentStates.remember(did, props.post.uri, next)
      // 途中でアカウントが削除・ログアウトされていたら、結果を画面に戻さない
      if (isOut(did)) return
      rows[did] = { status: 'ready', state: next }
      adjustCount(props.post, action, undoing ? -1 : 1)
      toast.success(t(DONE[action][undoing ? 1 : 0], { handle }))
    })
  } catch (e) {
    // ログインしていないときは行に示す (トーストは出さない)
    if (!(e instanceof NotSignedInError)) catchError(e)
  } finally {
    busy[key] = false
  }
}
</script>

<style scoped>
.other-accounts {
  list-style: none;
  margin: 0;
  padding: 0;
}

.other-account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid rgb(var(--v-border-color), var(--v-border-opacity));
}

.other-account__who {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 160px;
  min-width: 0;
}

.other-account__name {
  min-width: 0;
}

.other-account__status,
.other-account__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
}
</style>
