import { useToast } from '@/common/toast'
import { useRequestPost } from './requestPost.js'

export function useMute(store) {
  async function mute(did) {
    try {
      const request = useRequestPost(store)
      await request.post("app.bsky.graph.muteActor", {
        actor: did
      })
      store.getMutes.push(did);
    } catch (e) {
      const toast = useToast()
      toast.error(e)
    }
  }

  async function unMute(did) {
    try {
      const request = useRequestPost(store)
      await request.post("app.bsky.graph.unMuteActor", {
        actor: did
      })
      store.removeMute(did);
    } catch (e) {
      const toast = useToast()
      toast.error(e)
    }
  }
  return { mute, unMute }
}