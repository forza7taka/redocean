<template>
  <v-app color="red-lighten-4">
    <Header />
    <v-main>
      <router-view v-slot="{ Component, route: r }">
        <keep-alive :max="10" :include="cachedViews">
          <component :is="Component" :key="r.fullPath" />
        </keep-alive>
      </router-view>
      <v-btn v-if="store.getAccessJwt && visiblePost" to="/post" class="floating-button" fab dark :color="color"
        icon>
        <v-icon>mdi-plus</v-icon>
      </v-btn>
    </v-main>
    <Footer v-if="visibleFooter" />
    <v-snackbar-queue v-model="toastQueue" location="top right" />
  </v-app>
</template>

<script setup>
import Header from '@/components/HeaderView.vue'
import Footer from '@/components/FooterView.vue'
import { ref, watch, onBeforeMount } from 'vue'
import { useMainStore as useStore } from '@/stores/main'
import { useRoute } from "vue-router"
import { toastQueue } from '@/common/toast'
import Parse from "parse"
import { useParseSettings } from '@/common/parseSettings'

const store = useStore()
const route = useRoute()
const visiblePost = ref(false)
const visibleFooter = ref(false)
const color = ref(null)
const parseSettings = useParseSettings()
// 戻る操作で一覧のスクロール位置・取得済みデータを保つためにキャッシュする画面
const cachedViews = ['HomeView', 'TimeLineView', 'ProfileView', 'NotificationView', 'CustomFeedView', 'FollowersView', 'FollowsView', 'LikesView', 'SuggestionsView']

onBeforeMount(async () => {
  if (!import.meta.env.VITE_PARSE_APP_ID) {
    return
  }
  Parse.initialize(import.meta.env.VITE_PARSE_APP_ID, import.meta.env.VITE_PARSE_JAVASCRIPT_KEY);
  Parse.serverURL = import.meta.env.VITE_PARSE_SERVER_URI
  await parseSettings.download()

})

watch(() => store.getColor, () => {
  color.value = store.getColor || 'pink-lighten-2'
})

onBeforeMount(async () => {
  color.value = store.getColor || 'pink-lighten-2'
})

watch(() => route.path, (newPath) => {
  if (newPath !== '') {
    visibleFooter.value = true
  }
  if (newPath.startsWith('/timeline')) {
    visiblePost.value = true
    return
  }
  if (newPath.startsWith('/thread')) {
    visiblePost.value = true
    return
  }
  if (newPath.startsWith('/popular')) {
    visiblePost.value = true
    return
  }
  if (newPath.startsWith('/home')) {
    visiblePost.value = true
    return
  }
  if (newPath.startsWith('/customFeed')) {
    if (newPath.startsWith('/customFeedList')) {
      visiblePost.value = false
      return
    }
    if (newPath.startsWith('/customFeedSort')) {
      visiblePost.value = false
      return
    }
    visiblePost.value = true
    return
  }
  if (newPath.startsWith('/profile')) {
    if (newPath.startsWith('/profileEdit')) {
      visiblePost.value = false
      return
    }
    visiblePost.value = true
    return
  }
  visiblePost.value = false
})


</script>
<style>
.displayArea {
  margin: 5px;
  min-width: 375px;
  max-width: 600px;
}

.v-toolbar {
  background-color: white
}

.floating-button {
  position: fixed;
  bottom: 50px;
  left: v-bind('store.getHanded ? `auto` : `20px`');
  right: v-bind('store.getHanded ? `20px` : `auto`');
  z-index: 9999;
}

.link {
  color: inherit;
  text-decoration: none;
}
</style>
