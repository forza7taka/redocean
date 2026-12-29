<template>
  <v-menu v-model="open" location="bottom start" :close-on-content-click="false">
    <template #activator="{ props: menuProps }">
      <button v-bind="menuProps" type="button" class="hashtag-menu__tag" :aria-label="$t('hashtag.menu', { tag: tagText(tag) })">
        {{ text }}
      </button>
    </template>
    <v-list density="compact">
      <v-list-item prepend-icon="mdi-magnify" :title="$t('hashtag.search')" @click="searchTag" />
      <v-list-item v-if="accounts.isLoggedIn" prepend-icon="mdi-pencil" :title="$t('hashtag.post')" @click="postWithTag" />
      <v-list-item prepend-icon="mdi-content-copy" :title="$t('hashtag.copy')" @click="copyTag" />
    </v-list>
  </v-menu>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useClipboard } from '@vueuse/core'
import { useRouter } from 'vue-router'
import { COMPOSE_TAG_STATE, tagText } from '@/lib/hashtag'
import { useAccountsStore } from '@/stores/accounts'
import { useToast } from '@/common/toast'

/**
 * 本文のハッシュタグのメニュー (#249)。
 * 「このタグの投稿を検索」「このタグで投稿」(投稿画面を本文に #タグ を入れた状態で開く)「タグをコピー」。
 * tag は normalizeTag で確かめた値 (先頭の # なし) を渡す。
 * 「このタグで投稿」は、外部のリンクから本文を入れられないよう、クエリではなく履歴の state でタグを渡す (COMPOSE_TAG_STATE)。
 */
const props = defineProps<{ tag: string; text: string }>()
const accounts = useAccountsStore()
const router = useRouter()
const { t } = useI18n()
const toast = useToast()
const { copy } = useClipboard({ legacy: true })
const open = ref(false)

/**
 * 押してすぐ閉じると、二重押しの 2 回目が下にある投稿 (いいね・投稿者のリンクなど) に届く。
 * 画面の移動が済むまで (コピーは少し待ってから) 開いたままにして、2 回目をメニューで受け止める
 */
const CLOSE_DELAY_MS = 300
const closeLater = () => window.setTimeout(() => (open.value = false), CLOSE_DELAY_MS)

// 一覧の項目をリンク (role=link) にすると、一覧 (role=list) の子として axe の違反になるため、押したときに移る (投稿メニューと同じ)
async function searchTag() {
  await router.push({ name: 'search', query: { q: tagText(props.tag) } }).catch(() => undefined)
  closeLater()
}

async function postWithTag() {
  await router.push({ name: 'post', state: { [COMPOSE_TAG_STATE]: props.tag } }).catch(() => undefined)
  closeLater()
}

async function copyTag() {
  await copy(tagText(props.tag))
  toast.success(t('common.copied'))
  closeLater()
}
</script>

<style scoped>
.hashtag-menu__tag {
  /* 本文中のリンクと同じ見た目のボタン */
  display: inline;
  padding: 0;
  margin: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--dads-link);
  text-align: inherit;
  white-space: inherit;
  overflow-wrap: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}

.hashtag-menu__tag:hover {
  color: var(--dads-link-hover);
  text-decoration-thickness: 3px;
}
</style>
