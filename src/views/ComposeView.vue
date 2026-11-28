<template>
  <div class="page">
    <PageHeader :title="title">
      <template #actions>
        <v-btn color="primary" variant="flat" :loading="sending" :disabled="!canSend" @click="send">
          {{ mode === 'reply' ? $t('compose.reply') : $t('compose.post') }}
        </v-btn>
      </template>
    </PageHeader>

    <div v-if="target" class="compose__target" inert>
      <PostItem :post="target" />
    </div>

    <div class="compose">
      <UserAvatar :profile="accounts.active" :size="42" :link="false" />
      <div class="compose__main">
        <label :for="textareaId" class="sr-only">{{ $t('compose.label') }}</label>
        <v-textarea
          :id="textareaId"
          v-model="text"
          :placeholder="mode === 'reply' ? $t('compose.replyPlaceholder') : $t('compose.placeholder')"
          variant="outlined"
          auto-grow
          rows="5"
          autofocus
          hide-details
          @keydown.ctrl.enter="send"
          @keydown.meta.enter="send"
        />

        <div v-if="images.length" class="compose__images">
          <figure v-for="(img, i) in images" :key="img.url" class="compose__image">
            <img :src="img.url" :alt="img.alt" />
            <v-btn
              icon="mdi-close"
              size="x-small"
              class="compose__image-remove"
              :aria-label="$t('compose.removeImage')"
              @click="removeImage(i)"
            />
            <v-text-field
              v-model="img.alt"
              :label="$t('compose.altText')"
              density="compact"
              variant="outlined"
              hide-details
              maxlength="2000"
              class="mt-1"
            />
          </figure>
        </div>

        <div class="compose__toolbar">
          <v-btn
            icon="mdi-image-plus-outline"
            variant="text"
            :disabled="images.length >= MAX_IMAGES"
            :aria-label="$t('compose.addImage')"
            @click="openFiles()"
          />
          <v-select
            v-model="langs"
            :items="LANGUAGE_OPTIONS"
            item-title="title"
            item-value="value"
            :label="$t('compose.langs')"
            multiple
            chips
            closable-chips
            density="compact"
            variant="outlined"
            hide-details
            class="compose__langs"
            :rules="[(v) => v.length <= 3 || $t('compose.langsMax')]"
          />
          <span class="compose__counter" :class="{ 'text-error': remaining < 0 }" aria-live="polite">
            {{ remaining }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useFileDialog } from '@vueuse/core'
import { RichText } from '@atproto/api'
import PageHeader from '@/components/common/PageHeader.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import PostItem from '@/components/post/PostItem.vue'
import { useAgent } from '@/lib/agent'
import { prepareImage, MAX_IMAGES } from '@/lib/image'
import { LANGUAGE_OPTIONS } from '@/lib/languages'
import { useAccountsStore } from '@/stores/accounts'
import { useSettingsStore } from '@/stores/settings'
import { useCatchError } from '@/common/catchError'
import { useToast } from '@/common/toast'
import { paramString } from '@/lib/uri'
import { recordOf } from '@/lib/post'
import type { PostRecord } from '@/lib/post'
import type { $Typed, AppBskyEmbedImages } from '@atproto/api'
import type { PostView } from '@/types'

// app.bsky.feed.post の text は 300 書記素 (grapheme) まで
const MAX_GRAPHEMES = 300

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const accounts = useAccountsStore()
const settings = useSettingsStore()
const { catchError } = useCatchError()
const toast = useToast()
const textareaId = useId()

const mode = route.name === 'reply' ? 'reply' : route.name === 'quote' ? 'quote' : 'post'
const text = ref('')
interface DraftImage {
  file: File
  url: string
  alt: string
}

const images = ref<DraftImage[]>([])
const langs = ref([...settings.prefsFor(accounts.activeDid).postLangs].filter(Boolean).slice(0, 3))
const target = ref<PostView | null>(null)
const sending = ref(false)

const title = computed(() => t(`compose.title.${mode}`))
const graphemes = computed(() => new RichText({ text: text.value }).graphemeLength)
const remaining = computed(() => MAX_GRAPHEMES - graphemes.value)
// lexicon 上 langs は最大 3 件。超えていると PDS に拒否されるため送信させない
const canSend = computed(
  () =>
    !sending.value &&
    remaining.value >= 0 &&
    langs.value.length <= 3 &&
    (text.value.trim().length > 0 || images.value.length > 0) &&
    (mode === 'post' || Boolean(target.value)),
)

const { open, onChange } = useFileDialog({ accept: 'image/*', multiple: true, reset: true })
onChange((files) => {
  for (const file of Array.from(files ?? [])) {
    if (images.value.length >= MAX_IMAGES) break
    if (!file.type.startsWith('image/')) continue
    images.value.push({ file, url: URL.createObjectURL(file), alt: '' })
  }
})
const openFiles = () => open()

function removeImage(index: number) {
  URL.revokeObjectURL(images.value[index].url)
  images.value.splice(index, 1)
}

// 画面を離れたらプレビュー用の Object URL を解放する
onBeforeUnmount(() => images.value.forEach((img) => URL.revokeObjectURL(img.url)))

onMounted(async () => {
  if (mode === 'post') return
  try {
    const { data } = await useAgent().getPosts({ uris: [paramString(route.params.uri)] })
    target.value = data.posts[0] ?? null
    if (!target.value) toast.error(t('thread.notFound'))
  } catch (e) {
    catchError(e)
  }
})

async function uploadImages() {
  const agent = useAgent()
  const result = []
  for (const img of images.value) {
    const { blob, aspectRatio } = await prepareImage(img.file)
    const { data } = await agent.uploadBlob(blob, { encoding: blob.type })
    result.push({ image: data.blob, alt: img.alt ?? '', aspectRatio })
  }
  return result
}

async function send() {
  if (!canSend.value) return
  sending.value = true
  try {
    const agent = useAgent()
    const rt = new RichText({ text: text.value.trim() })
    // メンションのハンドルを DID に解決し、URL・ハッシュタグと合わせて facets を生成する
    await rt.detectFacets(agent)

    const parentPost = target.value
    const record: Partial<PostRecord> & Pick<PostRecord, 'text'> = {
      text: rt.text,
      facets: rt.facets,
      langs: langs.value.length ? langs.value : undefined,
    }

    const media: $Typed<AppBskyEmbedImages.Main> | null = images.value.length
      ? { $type: 'app.bsky.embed.images', images: await uploadImages() }
      : null

    if (mode === 'reply' && parentPost) {
      const parent = { uri: parentPost.uri, cid: parentPost.cid }
      // root は親投稿の reply.root (親がスレッドの起点ならば親自身)
      const root = recordOf(parentPost)?.reply?.root ?? parent
      record.reply = { root: { uri: root.uri, cid: root.cid }, parent }
    }

    if (mode === 'quote' && parentPost) {
      const quoted = { uri: parentPost.uri, cid: parentPost.cid }
      record.embed = media
        ? { $type: 'app.bsky.embed.recordWithMedia' as const, record: { $type: 'app.bsky.embed.record' as const, record: quoted }, media }
        : { $type: 'app.bsky.embed.record' as const, record: quoted }
    } else if (media) {
      record.embed = media
    }

    await agent.post(record)
    images.value.forEach((img) => URL.revokeObjectURL(img.url))
    toast.success(t('compose.sent'))
    if (window.history.state?.back) router.back()
    else router.push({ name: 'home' })
  } catch (e) {
    catchError(e)
  } finally {
    sending.value = false
  }
}
</script>

<style scoped>
.compose__target {
  opacity: 0.9;
  pointer-events: none;
}

.compose {
  display: flex;
  gap: 12px;
  padding: 16px;
}

.compose__main {
  flex: 1;
  min-width: 0;
}

.compose__images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.compose__image {
  position: relative;
  margin: 0;
}

.compose__image img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
  display: block;
}

.compose__image-remove {
  position: absolute;
  top: 4px;
  right: 4px;
}

.compose__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.compose__langs {
  flex: 1 1 180px;
  min-width: 0;
}

.compose__counter {
  min-width: 3ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
