import type { WarmupActionRunner } from '../types'
import { acceptFriendsAction } from './accept-friends'
import { addFriendsAction } from './add-friends'
import { commentAction } from './comment'
import { followPagesAction } from './follow-pages'
import { likeAction } from './like'
import { marketplaceAction } from './marketplace'
import { reactAction } from './react'
import { scrollAction } from './scroll'
import { shareAction } from './share'
import { storiesAction } from './stories'
import { visitAction } from './visit'

/** Mapa chave da ação -> executor. */
export const WARMUP_ACTION_RUNNERS: Record<string, WarmupActionRunner> = {
  scroll: scrollAction,
  like: likeAction,
  react: reactAction,
  stories: storiesAction,
  visit: visitAction,
  accept_friends: acceptFriendsAction,
  follow_pages: followPagesAction,
  marketplace: marketplaceAction,
  comment: commentAction,
  add_friends: addFriendsAction,
  share: shareAction,
}
