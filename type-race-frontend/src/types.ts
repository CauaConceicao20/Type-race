export type GamePhase = 'home' | 'searching' | 'waiting' | 'racing' | 'finished'

export interface Player {
  id: string
  name: string
  tag: string
  progress: number
  wpm: number
  speed: number
  isYou: boolean
}

export interface Match {
  id: string
  phrase: string
  players: [Player, Player]
  startedAt: number | null
  winnerId: string | null
}
