import { ref } from 'vue'
import { agentFor } from '@/lib/agent'
import { fetchProfilesByDid } from '@/lib/spaceContent'
import { useAccountsStore } from '@/stores/accounts'
import type { ProfileViewDetailed } from '@/types'

/**
 * スペースの画面で、作者・メンバーのアイコンと名前を読む (getProfiles を 25 件ずつ)。
 * 読んでいる間にアカウントを切り替えたら、結果を使わない。
 */
export function useSpaceProfiles() {
  const accounts = useAccountsStore()
  const profiles = ref(new Map<string, ProfileViewDetailed>())

  async function load(dids: string[]) {
    const did = accounts.activeDid
    if (!did) return
    const missing = [...new Set(dids)].filter((d) => !profiles.value.has(d))
    if (!missing.length) return
    const agent = await agentFor(did)
    const map = await fetchProfilesByDid(async (actors) => (await agent.app.bsky.actor.getProfiles({ actors })).data.profiles, missing)
    if (accounts.activeDid !== did) return
    const next = new Map(profiles.value)
    for (const [k, v] of map) next.set(k, v)
    profiles.value = next
  }

  function reset() {
    profiles.value = new Map()
  }

  const handleOf = (did: string) => profiles.value.get(did)?.handle ?? did

  return { profiles, load, reset, handleOf }
}
