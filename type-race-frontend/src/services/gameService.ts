import { GameServiceClient } from '../generated/GameServiceClientPb'
import {
  JoinGameRequest,
  SendProgressRequest,
  WatchGameRequest,
  type GameUpdate,
} from '../generated/game_pb'

const defaultGrpcWebUrl = typeof window === 'undefined'
  ? 'http://localhost:8080'
  : `${window.location.protocol}//${window.location.hostname}:8080`

const client = new GameServiceClient(
  import.meta.env.VITE_GRPC_WEB_URL || defaultGrpcWebUrl,
  null,
  { format: 'text' },
)

export interface GameSession {
  playerId: string
  playerName: string
  gameId: string
  phrase: string
  started: boolean
}

export async function joinGame(playerId: string, playerName: string): Promise<GameSession> {
  const request = new JoinGameRequest()
  request.setPlayerId(playerId)
  request.setPlayerName(playerName)
  const response = await client.joinGame(request)
  return {
    playerId: response.getPlayerId(),
    playerName: response.getPlayerName(),
    gameId: response.getGameId(),
    phrase: response.getTextToType(),
    started: response.getGameStarted(),
  }
}

export function watchGame(
  session: GameSession,
  handlers: {
    onUpdate: (update: GameUpdate) => void
    onError: (error: Error) => void
    onEnd: () => void
  },
) {
  const request = new WatchGameRequest()
  request.setPlayerId(session.playerId)
  request.setGameId(session.gameId)
  const stream = client.watchGame(request)
  stream.on('data', handlers.onUpdate)
  stream.on('error', (error) => handlers.onError(error))
  stream.on('end', handlers.onEnd)
  return stream
}

export async function sendCharacter(session: GameSession, character: string) {
  const request = new SendProgressRequest()
  request.setPlayerId(session.playerId)
  request.setGameId(session.gameId)
  request.setTypedCharacter(character)
  return client.sendProgress(request)
}

export function createPlayerIdentity() {
  const playerId = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `player-${Date.now()}-${Math.random().toString(16).slice(2)}`
  const shortId = playerId.replaceAll('-', '').slice(0, 4).toUpperCase()
  return { playerId, playerName: `Piloto ${shortId}` }
}

export function grpcErrorMessage(error: Error) {
  const grpcError = error as Error & { code?: number; message: string }
  const details = grpcError.message.replace(/^\d+\s+/, '')
  if (details.includes('DEADLINE_EXCEEDED') || details.includes('expirou')) {
    return 'A sala expirou enquanto aguardava outro jogador. Tente novamente.'
  }
  if (details.includes('UNAVAILABLE') || details.includes('Failed to fetch')) {
    return 'Não foi possível conectar ao servidor da corrida. Confira se backend e Envoy estão ativos.'
  }
  return details || 'Ocorreu um erro na comunicação com a partida.'
}

export type { GameUpdate }
