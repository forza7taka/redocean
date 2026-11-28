<template>
  <!--
    通知の相手をその場でミュート・ブロックする (#109)。
    メニューの中に置くとメニューを閉じたときに消えるため、ダイアログだけをここに置き、block() / mute() で開く
  -->
  <BlockDialog v-model="choosingBlock" :handle="author.handle" @select="onBlock" />
  <MuteDurationDialog v-if="settings.features.timedMute" v-model="choosingMute" :handle="author.handle" @select="onMute" />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BlockDialog from '@/components/common/BlockDialog.vue'
import MuteDurationDialog from '@/components/common/MuteDurationDialog.vue'
import { blockFor, muteFor } from '@/lib/mutes'
import type { MuteDuration } from '@/lib/mutes'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import type { AnyProfileView } from '@/types'

const props = defineProps<{ author: AnyProfileView }>()
const emit = defineEmits<{ hidden: [did: string] }>()
const { t } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()
const choosingBlock = ref(false)
const choosingMute = ref(false)

async function run(fn: (me: string) => Promise<void>, done: string) {
  const me = accounts.activeDid
  if (!me) return
  try {
    await fn(me)
    toast.success(t(done))
    emit('hidden', props.author.did)
  } catch (e) {
    catchError(e)
  }
}

function onBlock(duration: MuteDuration) {
  return run((me) => blockFor(me, props.author, duration), 'smallProfile.block.done')
}

function onMute(duration: MuteDuration) {
  return run((me) => muteFor(me, props.author, duration), 'moderationPlus.muted')
}

defineExpose({
  /** ブロックの確認 (期間の選択) を開く */
  block: () => (choosingBlock.value = true),
  /** ミュートする (期限付きミュートがオンなら期間を選ぶ) */
  mute: () => (settings.features.timedMute ? (choosingMute.value = true) : onMute('forever')),
})
</script>
