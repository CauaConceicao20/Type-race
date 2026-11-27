import { useEffect, useRef, useState, type CSSProperties, type ChangeEvent, type CompositionEvent } from 'react'
import { createPlayerIdentity, grpcErrorMessage, joinGame, sendCharacter, watchGame, type GameSession } from './services/gameService'
import { startGameMusic, unlockGameAudio } from './services/gameMusic'
import type { GamePhase, Match } from './types'
import type { ClientReadableStream } from 'grpc-web'
import type { GameUpdate } from './generated/game_pb'
import './App.css'

function Brand() {
  return <a className="brand" href="#home" aria-label="TypeRace início"><span className="brand-mark">T<span>R</span></span><span>type<span className="brand-light">race</span></span></a>
}

function Icon({ name }: { name: 'arrow' | 'bolt' | 'users' | 'keyboard' | 'trophy' | 'clock' | 'close' | 'check' }) {
  const paths: Record<typeof name, string> = {
    arrow: 'M5 12h14M13 6l6 6-6 6', bolt: 'm13 2-3 8h7l-6 12 1-9H5l8-11Z',
    users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m16 0v-2a4 4 0 0 0-3-3.87M14 3.13a4 4 0 0 1 0 7.75M10 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    keyboard: 'M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M10 14h.01M14 14h4',
    trophy: 'M8 21h8m-4-4v4m-6-17h12v5a6 6 0 0 1-12 0V4Zm0 2H3v2a5 5 0 0 0 5 5m8-7h5v2a5 5 0 0 1-5 5',
    clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', close: 'm18 6-12 12M6 6l12 12', check: 'm5 12 4 4L19 6',
  }
  return <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function App() {
  const [phase, setPhase] = useState<GamePhase>('home')
  const [match, setMatch] = useState<Match | null>(null)
  const [typed, setTyped] = useState('')
  const [mistake, setMistake] = useState(false)
  const [musicOn, setMusicOn] = useState(true)
  const [connectionError, setConnectionError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const mistakeTimer = useRef<number | null>(null)
  const typedRef = useRef('')
  const composingRef = useRef(false)
  const keystrokeTimes = useRef<number[]>([])
  const lastKeystrokeAt = useRef(0)
  const liveSpeed = useRef(24)
  const sessionRef = useRef<GameSession | null>(null)
  const streamRef = useRef<ClientReadableStream<GameUpdate> | null>(null)
  const sendQueue = useRef<Promise<void>>(Promise.resolve())
  const requestGeneration = useRef(0)
  const startedAtRef = useRef<number | null>(null)
  const finishedRef = useRef(false)
  const localProgress = match ? Math.min(100, Math.round((typed.length / match.phrase.length) * 100)) : 0

  useEffect(() => {
    if (phase !== 'racing' || !match) return
    inputRef.current?.focus()
  }, [phase, match?.id])

  useEffect(() => {
    if (phase !== 'racing' || !musicOn) return
    return startGameMusic()
  }, [phase, musicOn, match?.id])

  useEffect(() => {
    if (phase === 'racing' && match?.winnerId) setPhase('finished')
  }, [match?.winnerId, phase])

  useEffect(() => () => {
    requestGeneration.current += 1
    streamRef.current?.cancel()
  }, [])

  function closeSession() {
    requestGeneration.current += 1
    streamRef.current?.cancel()
    streamRef.current = null
    sessionRef.current = null
  }

  function leaveToHome() {
    closeSession()
    setConnectionError('')
    setMatch(null)
    setTyped('')
    typedRef.current = ''
    setPhase('home')
  }

  function applyGameUpdate(update: GameUpdate, session: GameSession) {
    if (update.getGameId() !== session.gameId) return
    const player1Id = update.getPlayer1Id()
    const player2Id = update.getPlayer2Id()
    const selfIsFirst = player1Id === session.playerId
    const selfId = session.playerId
    const opponentId = selfIsFirst ? player2Id : player1Id
    const selfName = selfIsFirst ? update.getPlayer1Name() : update.getPlayer2Name()
    const opponentName = selfIsFirst ? update.getPlayer2Name() : update.getPlayer1Name()
    const selfProgress = selfIsFirst ? update.getPlayer1Progress() : update.getPlayer2Progress()
    const opponentProgress = selfIsFirst ? update.getPlayer2Progress() : update.getPlayer1Progress()

    setMatch((current) => {
      if (!current || current.id !== session.gameId) return current
      const startedAt = current.startedAt ?? (update.getGameStarted() ? Date.now() : null)
      if (startedAt && !startedAtRef.current) startedAtRef.current = startedAt
      const elapsedMinutes = Math.max(1 / 60, (Date.now() - (startedAt ?? Date.now())) / 60000)
      const selfCharacters = Math.round((selfProgress / 100) * current.phrase.length)
      const opponentCharacters = Math.round((opponentProgress / 100) * current.phrase.length)
      const selfWpm = Math.round(selfCharacters / 5 / elapsedMinutes)
      const opponentWpm = Math.round(opponentCharacters / 5 / elapsedMinutes)
      const selfPlayer = {
        ...current.players[0], id: selfId, name: selfName || current.players[0].name,
        tag: `@${(selfName || current.players[0].name).toLowerCase().replaceAll(' ', '')}`,
        progress: selfProgress, wpm: selfWpm, speed: Math.max(24, selfWpm), isYou: true,
      }
      const opponentPlayer = {
        ...current.players[1], id: opponentId || 'opponent',
        name: opponentName || 'Aguardando jogador',
        tag: opponentName ? `@${opponentName.toLowerCase().replaceAll(' ', '')}` : '@aguardando',
        progress: opponentProgress, wpm: opponentWpm, speed: Math.max(24, opponentWpm), isYou: false,
      }
      return {
        ...current,
        startedAt,
        players: [selfPlayer, opponentPlayer],
        winnerId: update.getFinished() ? (update.getWinnerId() || null) : null,
      }
    })

    if (update.getGameStarted() && !update.getFinished()) setPhase('racing')
    if (update.getFinished()) {
      finishedRef.current = true
      setPhase('finished')
    }
    if (!update.getGameStarted() && !update.getFinished()) setPhase('waiting')
  }

  function failConnection(error: Error, generation: number) {
    if (generation !== requestGeneration.current) return
    finishedRef.current = true
    setConnectionError(grpcErrorMessage(error))
    setPhase('finished')
  }

  async function startSearch() {
    unlockGameAudio()
    closeSession()
    setConnectionError('')
    typedRef.current = ''
    composingRef.current = false
    keystrokeTimes.current = []
    lastKeystrokeAt.current = 0
    liveSpeed.current = 24
    startedAtRef.current = null
    finishedRef.current = false
    sendQueue.current = Promise.resolve()
    setTyped('')
    setMistake(false)
    setPhase('searching')
    const generation = ++requestGeneration.current
    const identity = createPlayerIdentity()
    try {
      const session = await joinGame(identity.playerId, identity.playerName)
      if (generation !== requestGeneration.current) {
        const abandonedStream = watchGame(session, { onUpdate: () => undefined, onError: () => undefined, onEnd: () => undefined })
        abandonedStream.cancel()
        return
      }
      sessionRef.current = session
      const initialUpdate = {
        id: session.gameId,
        phrase: session.phrase,
        startedAt: session.started ? Date.now() : null,
        winnerId: null,
        players: [
          { id: session.playerId, name: session.playerName, tag: `@${session.playerName.toLowerCase().replaceAll(' ', '')}`, progress: 0, wpm: 0, speed: 24, isYou: true },
          { id: '', name: 'Aguardando jogador', tag: '@aguardando', progress: 0, wpm: 0, speed: 24, isYou: false },
        ] as Match['players'],
      } satisfies Match
      setMatch(initialUpdate)
      setPhase(session.started ? 'racing' : 'waiting')
      streamRef.current = watchGame(session, {
        onUpdate: (update) => applyGameUpdate(update, session),
        onError: (error) => failConnection(error, generation),
        onEnd: () => undefined,
      })
    } catch (error) {
      if (generation !== requestGeneration.current) return
      setConnectionError(grpcErrorMessage(error as Error))
      setPhase('searching')
    }
  }

  function processTypingInput(input: HTMLInputElement, composedText = '') {
    const session = sessionRef.current
    if (!match || !session || phase !== 'racing') return
    const incoming = (input.value || composedText).normalize('NFC')
    input.value = ''
    const characters = Array.from(incoming)
    if (characters.some((character) => character.length !== 1)) {
      setMistake(true)
      if (mistakeTimer.current !== null) window.clearTimeout(mistakeTimer.current)
      mistakeTimer.current = window.setTimeout(() => setMistake(false), 260)
    }
    for (const character of characters) {
      if (character.length !== 1) continue
      const generation = requestGeneration.current
      sendQueue.current = sendQueue.current.then(async () => {
        if (generation !== requestGeneration.current || sessionRef.current !== session || finishedRef.current) return
        try {
          const response = await sendCharacter(session, character)
          if (generation !== requestGeneration.current) return
          if (!response.getCorrect()) {
            setMistake(true)
            if (mistakeTimer.current !== null) window.clearTimeout(mistakeTimer.current)
            mistakeTimer.current = window.setTimeout(() => setMistake(false), 260)
            return
          }
          setMistake(false)
          const nextTyped = typedRef.current + character
          typedRef.current = nextTyped
          setTyped(nextTyped)
          const now = Date.now()
          const recentTimes = [...keystrokeTimes.current.filter((time) => now - time < 2200), now]
          keystrokeTimes.current = recentTimes
          const gaps = recentTimes.slice(1).map((time, index) => time - recentTimes[index])
          const averageGap = gaps.length ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : 500
          const targetSpeed = Math.max(24, Math.min(190, Math.round(12000 / Math.max(70, averageGap))))
          liveSpeed.current = targetSpeed
          lastKeystrokeAt.current = now
          const elapsedMinutes = Math.max(1 / 60, (now - (startedAtRef.current ?? now)) / 60000)
          const wpm = Math.round(nextTyped.length / 5 / elapsedMinutes)
          setMatch((current) => current ? {
            ...current,
            players: [{ ...current.players[0], progress: response.getProgress(), wpm, speed: targetSpeed }, current.players[1]],
          } : current)
        } catch (error) {
          if (!finishedRef.current) failConnection(error as Error, generation)
        }
      })
    }
  }

  function onTypingChange(event: ChangeEvent<HTMLInputElement>) {
    if (composingRef.current) return
    if ('isComposing' in event.nativeEvent && event.nativeEvent.isComposing) return
    processTypingInput(event.currentTarget)
  }

  function onCompositionStart() {
    composingRef.current = true
  }

  function onCompositionEnd(event: CompositionEvent<HTMLInputElement>) {
    composingRef.current = false
    processTypingInput(event.currentTarget, event.data)
  }

  const rivalProgress = match?.players[1].progress ?? 0
  const won = match?.winnerId === match?.players[0].id

  return <main className="app-shell">
    <header className="topbar"><Brand /><nav className="nav-links"><a href="#como-funciona">Como funciona</a><a href="#sobre">Sobre</a></nav><div className="topbar-right"><span className="online-dot" /> <span>{connectionError ? 'Conexão interrompida' : phase === 'home' ? 'Pronto para conectar' : 'Conectado à corrida'}</span></div></header>

    {phase === 'home' && <>
      <section className="hero" id="home">
        <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-line" /> JOGO DE DIGITAÇÃO MULTIPLAYER</div><h1>Seus dedos.<br />Sua <span>velocidade.</span></h1><p className="hero-description">Uma corrida, duas teclas de distância.<br />Digite mais rápido. Chegue primeiro.</p><button className="primary-button" onClick={startSearch}>Encontrar partida <Icon name="arrow" /></button><div className="queue-note"><span className="avatar-stack"><i>Y</i><i>N</i></span><span>Encare um jogador <strong>1 × 1</strong></span><span className="note-divider" /><span>Grátis para jogar</span></div></div>
        <div className="race-art" aria-label="Ilustração de dois jogadores disputando uma corrida"><div className="art-glow" /><div className="art-topline"><span><i className="live-dot" /> AO VIVO AGORA</span><span>ROUND 01 / 01</span></div><div className="track-labels"><span>PLAYER 01</span><span>PLAYER 02</span></div><div className="race-track track-one"><div className="track-fill fill-one" /><span className="runner runner-one">⌁</span><span className="finish-flag">▥</span></div><div className="race-track track-two"><div className="track-fill fill-two" /><span className="runner runner-two">⌁</span><span className="finish-flag">▥</span></div><div className="versus">VS</div><div className="art-bottom"><span><b>68</b> WPM</span><span className="art-timer"><Icon name="clock" /> 00:24</span><span>TYPE TO WIN <Icon name="arrow" /></span></div><div className="floating-key key-1">W</div><div className="floating-key key-2">⌘</div><div className="floating-key key-3">↵</div></div>
      </section>
      <section className="feature-strip" id="como-funciona"><div className="feature-intro"><span className="section-kicker">SIMPLES ASSIM</span><h2>Uma corrida.<br /><span>Zero distrações.</span></h2></div><div className="feature"><div className="feature-icon"><Icon name="users" /></div><div><b>Encontre um rival</b><p>Entre na fila e prepare os dedos.</p></div></div><div className="feature"><div className="feature-icon"><Icon name="keyboard" /></div><div><b>Digite a frase</b><p>Precisão e velocidade contam.</p></div></div><div className="feature"><div className="feature-icon"><Icon name="trophy" /></div><div><b>Chegue primeiro</b><p>Complete o texto para vencer.</p></div></div></section>
      <footer className="footer" id="sobre"><Brand /><span>Feito para quem não perde o ritmo.</span><span>© 2026 TYPERACE</span></footer>
    </>}

    {phase === 'searching' && <section className="state-screen"><div className="state-card search-card"><div className="search-radar"><span /><span /><span /><div><Icon name="bolt" /></div></div><span className="section-kicker">MATCHMAKING</span><h1>{connectionError ? 'Não foi possível conectar.' : <>Encontrando<br /><span>seu próximo rival.</span></>}</h1><p>{connectionError || 'Procurando jogadores com velocidade parecida...'}</p><div className="search-status"><i className="live-dot" /> {connectionError ? 'VERIFIQUE BACKEND E ENVOY' : <>BUSCANDO JOGADORES <span className="loading-dots">•••</span></>}</div><button className="text-button" onClick={leaveToHome}><Icon name="close" /> {connectionError ? 'Voltar ao início' : 'Cancelar busca'}</button></div></section>}

    {phase === 'waiting' && <section className="state-screen"><div className="state-card waiting-card"><div className="match-id">SALA DE CORRIDA <b>{match?.id.slice(0, 8)}</b></div><span className="section-kicker">PARTIDA ENCONTRADA</span><h1>Quase lá.<br /><span>Segura o ritmo.</span></h1><p>Quando seu adversário entrar, a corrida começa automaticamente.</p><div className="players-lobby"><div className="lobby-player"><div className="player-avatar you-avatar">{match?.players[0].name.slice(-1)}<span className="avatar-online" /></div><b>{match?.players[0].name}</b><span className="player-handle">{match?.players[0].tag}</span><span className="connected-label"><Icon name="check" /> CONECTADO</span></div><div className="lobby-vs">VS</div><div className="lobby-player"><div className="player-avatar rival-avatar"><span className="pulse-ring" />?</div><b>Aguardando adversário</b><span className="player-handle">Outro jogador entra na mesma fila</span><span className="connected-label waiting-label"><span className="loading-dots">•••</span> ENTRANDO</span></div></div><div className="waiting-message"><span className="spinner" /> Aguardando outro jogador...</div><button className="text-button" onClick={leaveToHome}><Icon name="close" /> Sair da sala</button></div></section>}

    {(phase === 'racing' || phase === 'finished') && match && (
      <section className="game-screen">
        <div className="game-heading">
          <div><span className="section-kicker">CORRIDA AO VIVO</span><h1>{phase === 'finished' ? 'Linha de chegada.' : 'Mantenha o ritmo.'}</h1></div>
          <div className="game-heading-actions"><button className="sound-toggle" onClick={() => setMusicOn((enabled) => !enabled)} aria-pressed={musicOn}><span className="music-glyph">♫</span>{musicOn ? 'SOM LIGADO' : 'SOM DESLIGADO'}</button><div className="match-badge"><i className={phase === 'finished' ? 'finished-dot' : 'live-dot'} /> {phase === 'finished' ? 'FINALIZADA' : 'EM ANDAMENTO'} <span>{match.id.slice(0, 8)}</span></div></div>
        </div>
        <div className="race-scene" style={{ '--race-speed': `${Math.max(1.05, 4.5 - ((match.players[0].speed + match.players[1].speed) / 110))}s` } as CSSProperties}>
          <div className="scene-sky">
            <span className="scene-sun" />
            <div className="cloud-scroll" aria-hidden="true"><span className="cloud-bank"><i className="cloud cloud-a" /><i className="cloud cloud-b" /><i className="cloud cloud-c" /></span><span className="cloud-bank"><i className="cloud cloud-a" /><i className="cloud cloud-b" /><i className="cloud cloud-c" /></span></div>
            <div className="forest-scroll" aria-hidden="true"><span className="forest-row"><i /><i /><i /><i /><i /><i /><i /></span><span className="forest-row"><i /><i /><i /><i /><i /><i /><i /></span></div>
            <i className="mountain mountain-back" /><i className="mountain mountain-front" />
            <span className="track-flag flag-left"><i /></span><span className="track-flag flag-right"><i /></span>
            <span className="scene-sign">TYPE<span>RACE</span><small>RACE TRACK</small></span>
            <span className="tree tree-one" /><span className="tree tree-two" /><span className="tree tree-three" />
          </div>
          <div className="race-players">
            <PlayerLane name={match.players[0].name} tag={match.players[0].tag} progress={localProgress} wpm={match.players[0].wpm} speed={match.players[0].speed} self />
            <PlayerLane name={match.players[1].name} tag={match.players[1].tag} progress={rivalProgress} wpm={match.players[1].wpm} speed={match.players[1].speed} />
          </div>
          <div className="scene-foreground"><span className="trackside-marker marker-a" /><span className="trackside-marker marker-b" /><span className="trackside-marker marker-c" /><span className="trackside-marker marker-d" /></div>
          <div className="scene-caption"><span><i className="live-dot" /> CIRCUITO VERDE</span><span>VOLTA 01 <b>/</b> 01</span></div>
        </div>
        <div className={`typing-panel ${phase === 'finished' ? 'typing-disabled' : ''}`} onClick={() => inputRef.current?.focus()}>
          <div className="typing-header"><span><Icon name="keyboard" /> DIGITE A FRASE ABAIXO</span><span className="accuracy"><Icon name="bolt" /> PRECISÃO <b>{typed.length ? `${Math.round(([...typed].filter((char, i) => char === match.phrase[i]).length / typed.length) * 100)}%` : '—'}</b></span></div>
          <div className="phrase" aria-label={match.phrase}>{[...match.phrase].map((char, index) => <span key={index} className={index < typed.length ? 'char-correct' : index === typed.length && mistake ? 'char-wrong' : index === typed.length && phase === 'racing' ? 'char-next' : ''}>{char}</span>)}</div>
          <input ref={inputRef} className="typing-input" defaultValue="" onChange={onTypingChange} onCompositionStart={onCompositionStart} onCompositionEnd={onCompositionEnd} onKeyDown={(event) => { if (event.key === 'Dead' || event.key === 'Process') composingRef.current = true }} disabled={phase === 'finished'} aria-label="Digite a frase da corrida" autoComplete="off" autoCapitalize="off" spellCheck={false} />
          <div className="typing-footer"><span><i className="key-indicator" /> Seu cursor está pronto — pode digitar</span><span>{typed.length} <b>/</b> {match.phrase.length} caracteres</span></div>
        </div>
        <div className="game-tip"><Icon name="bolt" /> DICA DE CORRIDA <span>Errar faz parte. Mantenha o ritmo e siga em frente.</span></div>
      {phase === 'finished' && <div className="result-overlay"><div className="result-card"><div className="result-trophy"><Icon name="trophy" /></div><span className="section-kicker">CORRIDA FINALIZADA</span><h2>{connectionError ? 'Conexão encerrada' : won ? 'Você venceu!' : match.winnerId ? 'Quase lá!' : 'Corrida encerrada'}</h2><p>{connectionError || (won ? 'Seus dedos foram mais rápidos desta vez.' : match.winnerId ? `${match.players[1].name} cruzou a linha primeiro. Tente mais uma!` : 'A corrida foi encerrada pelo servidor.')}</p><div className="result-stats"><div><span>VOCÊ</span><b>{localProgress}%</b></div><div><span>ADVERSÁRIO</span><b>{rivalProgress}%</b></div></div><button className="primary-button" onClick={startSearch}>Jogar novamente <Icon name="arrow" /></button><button className="text-button" onClick={leaveToHome}>Voltar ao início</button></div></div>}</section>)}
  </main>
}

function PlayerLane({ name, tag, progress, wpm, speed, self = false }: { name: string; tag: string; progress: number; wpm: number; speed: number; self?: boolean }) {
  return <article className={`player-lane ${self ? 'self-lane' : ''}`}><div className="lane-top"><div className={`mini-avatar ${self ? 'you-avatar' : 'rival-avatar'}`}>{name.slice(-1).toUpperCase()}</div><div className="lane-identity"><b>{name} {self && <span>VOCÊ</span>}</b><small>{tag}</small></div><div className="lane-metrics"><b>{wpm || '—'}<small> WPM</small></b><span>{progress}%</span></div></div><div className={`car-track ${self ? 'self-track' : 'rival-track'}`} style={{ '--speed-time': `${Math.max(0.22, 2.5 - speed / 75)}s` } as CSSProperties}><div className="track-shoulder" /><div className="track-asphalt"><span className="road-texture" /><span className="start-line">START</span><span className="lane-dash" /><span className="lane-dash" /><span className="lane-dash" /><span className="lane-dash" /><span className="lane-dash" /><span className="finish-line"><i /><i /><i /><i /><i /><i /><i /><i /></span><div className="race-car" style={{ left: `clamp(34px, calc(${progress}% - 63px), calc(100% - 84px))` }}><CarGraphic /></div></div><div className="track-shoulder" /></div></article>
}

function CarGraphic() {
  return <svg className="car-graphic" viewBox="0 0 120 64" role="img" aria-label="Carro de corrida">
    <ellipse cx="61" cy="53" rx="48" ry="7" fill="#10130e" opacity=".55" />
    <path d="M8 40h7l5-18h9l4-9h43l8 9h18l8 13v13H8z" fill="currentColor" stroke="#20241a" strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M33 15h17v15H25l3-10Zm21 0h19l10 15H54z" fill="#c9e0dd" stroke="#313a32" strokeWidth="2" />
    <path d="M36 17h11v10H31zm19 0h16l7 10H55z" fill="#718d91" opacity=".75" />
    <path d="M18 37h82v4H18z" fill="#f1f0dd" opacity=".88" />
    <path d="M43 34h31l-5 8H39z" fill="#192019" opacity=".8" />
    <path d="M8 24h11v4H8zm95 3h8l3 7h-8z" fill="#fff7bd" />
    <path d="M6 17h20v4H6zm1 4v7" fill="none" stroke="#20241a" strokeWidth="3" strokeLinecap="round" />
    <path d="M2 42h11v5H2zm101 0h13v5h-13z" fill="#262924" />
    <g className="car-wheel"><circle cx="28" cy="46" r="8" fill="#121410" stroke="#96998a" strokeWidth="2" /><circle cx="28" cy="46" r="3" fill="#c5c8b9" /><path d="M28 39v14m-7-7h14" stroke="#73786c" strokeWidth="1" /></g>
    <g className="car-wheel"><circle cx="88" cy="46" r="8" fill="#121410" stroke="#96998a" strokeWidth="2" /><circle cx="88" cy="46" r="3" fill="#c5c8b9" /><path d="M88 39v14m-7-7h14" stroke="#73786c" strokeWidth="1" /></g>
    <path d="M47 34h13v8H47z" fill="#f3f1dc" /><text x="49" y="40" fill="#20241a" fontSize="7" fontFamily="monospace" fontWeight="700">07</text>
  </svg>
}

export default App
