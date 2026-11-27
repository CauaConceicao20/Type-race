let audioContext: AudioContext | null = null
let masterGain: GainNode | null = null
let sequenceTimer: number | null = null

export function unlockGameAudio() {
  if (typeof window === 'undefined') return
  const AudioContextConstructor = window.AudioContext
  if (!AudioContextConstructor) return

  if (!audioContext) {
    audioContext = new AudioContextConstructor()
    masterGain = audioContext.createGain()
    masterGain.gain.value = 0.42
    masterGain.connect(audioContext.destination)
  }
  void audioContext.resume().catch(() => undefined)
}

export function startGameMusic() {
  unlockGameAudio()
  if (!audioContext || !masterGain) return () => undefined

  if (sequenceTimer !== null) window.clearInterval(sequenceTimer)
  const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 880, 783.99, 587.33, 698.46, 880, 1174.66, 1046.5, 880, 783.99, 659.25]
  const bassline = [130.81, 130.81, 196, 196, 146.83, 146.83, 220, 196]
  let step = 1
  const playNote = (frequency: number, duration: number, type: OscillatorType, volume: number) => {
    if (!audioContext || !masterGain || frequency === 0) return
    const oscillator = audioContext.createOscillator()
    const gain = audioContext.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime)
    gain.gain.setValueAtTime(0.0001, audioContext.currentTime)
    gain.gain.exponentialRampToValueAtTime(volume, audioContext.currentTime + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + duration)
    oscillator.connect(gain)
    gain.connect(masterGain)
    oscillator.start()
    oscillator.stop(audioContext.currentTime + duration + 0.02)
  }

  playNote(melody[0], 0.1, 'square', 0.15)
  playNote(65, 0.13, 'sine', 0.24)
  sequenceTimer = window.setInterval(() => {
    const frequency = melody[step % melody.length]
    playNote(frequency, 0.1, 'square', 0.15)
    if (step % 2 === 0) playNote(frequency * 2, 0.055, 'triangle', 0.045)
    if (step % 4 === 0) {
      playNote(65, 0.13, 'sine', 0.24)
      playNote(bassline[(step / 4) % bassline.length], 0.16, 'triangle', 0.14)
    }
    if (step % 4 === 2) playNote(196, 0.075, 'triangle', 0.12)
    if (step % 2 === 1) playNote(2100, 0.025, 'square', 0.027)
    step += 1
  }, 110)

  return () => {
    if (sequenceTimer !== null) window.clearInterval(sequenceTimer)
    sequenceTimer = null
  }
}
