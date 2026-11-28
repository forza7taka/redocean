import { moderatePost, moderateProfile } from '@atproto/api'
import type { ModerationCause, ModerationDecision, ModerationUI } from '@atproto/api'
import { useBskyStore } from '@/stores/bsky'
import type { AnyProfileView, ChatProfileView, PostView } from '@/types'

export type ModerationContext =
  'contentList' | 'contentView' | 'contentMedia' | 'avatar' | 'banner' | 'profileList' | 'profileView' | 'displayName'

/** ModerationUI と同じ形の、判定なし (何も隠さない) の値 */
export type ModerationUILike = Pick<
  ModerationUI,
  'filter' | 'blur' | 'alert' | 'inform' | 'noOverride' | 'filters' | 'blurs' | 'alerts' | 'informs'
>

const EMPTY_UI: ModerationUILike = {
  filter: false,
  blur: false,
  alert: false,
  inform: false,
  noOverride: false,
  filters: [],
  blurs: [],
  alerts: [],
  informs: [],
}

function safe<T>(fn: () => T): T | null {
  try {
    return fn()
  } catch {
    return null
  }
}

/** 投稿のモデレーション判定 (公式クライアントと同じロジック) */
export function postModeration(post: PostView | null | undefined): ModerationDecision | null {
  const opts = useBskyStore().moderationOpts
  if (!opts || !post) return null
  return safe(() => moderatePost(post, opts))
}

export function profileModeration(profile: AnyProfileView | ChatProfileView | null | undefined): ModerationDecision | null {
  const opts = useBskyStore().moderationOpts
  if (!opts || !profile) return null
  return safe(() => moderateProfile(profile, opts))
}

export function uiOf(decision: ModerationDecision | null, context: ModerationContext): ModerationUILike {
  return decision ? decision.ui(context) : EMPTY_UI
}

export const BUILTIN_LABEL_KEYS: Record<string, string> = {
  '!hide': 'moderation.labels.hide',
  '!warn': 'moderation.labels.warn',
  porn: 'moderation.labels.porn',
  sexual: 'moderation.labels.sexual',
  nudity: 'moderation.labels.nudity',
  'graphic-media': 'moderation.labels.graphicMedia',
  gore: 'moderation.labels.graphicMedia',
}

type Translate = (key: string) => string

/** モデレーション理由を表示用の文字列にする */
export function describeCause(cause: ModerationCause, t: Translate, locale: string): string {
  switch (cause.type) {
    case 'label': {
      const def = cause.labelDef
      const strings =
        def?.locales?.find((l) => l.lang === locale) ??
        def?.locales?.find((l) => l.lang?.startsWith(locale.slice(0, 2))) ??
        def?.locales?.[0]
      if (strings?.name) return strings.name
      const key = BUILTIN_LABEL_KEYS[cause.label.val]
      return key ? t(key) : cause.label.val
    }
    case 'mute-word':
      return t('moderation.causes.muteWord')
    case 'muted':
      return t('moderation.causes.muted')
    case 'blocking':
      return t('moderation.causes.blocking')
    case 'blocked-by':
      return t('moderation.causes.blockedBy')
    case 'block-other':
      return t('moderation.causes.blockOther')
    case 'hidden':
      return t('moderation.causes.hidden')
    default:
      return t('moderation.causes.other')
  }
}

/** alerts / informs をラベル名の一覧 (重複なし) にする */
export function causeLabels(ui: ModerationUILike, t: Translate, locale: string): string[] {
  return [...new Set([...ui.alerts, ...ui.informs].map((c) => describeCause(c, t, locale)))]
}
