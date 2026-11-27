import type { Match } from '../types'

const backendPhrase = 'O desenvolvimento de software exige prática e dedicação.'

export function createMockMatch(): Match {
  return {
    id: `TR-${Math.floor(1000 + Math.random() * 9000)}`,
    phrase: backendPhrase,
    players: [
      { id: 'you', name: 'Você', tag: '@speedster', progress: 0, wpm: 0, speed: 24, isYou: true },
      { id: 'rival', name: 'NovaByte', tag: '@novabyte', progress: 0, wpm: 0, speed: 25, isYou: false },
    ],
    startedAt: null,
    winnerId: null,
  }
}

// Simula matchmaking, entrada do adversário e progresso. Substituir por gRPC-Web.
export const mockDelays = { opponentArrival: 2600, opponentTick: 230 }
