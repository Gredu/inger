export interface BeatEvent {
  timestamp: number
  intensity: 'low' | 'medium' | 'high'
  type: 'beat' | 'drop'
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0
  const sorted = [...arr].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

export function useBeatDetector() {
  // Separate histories for each feature
  const fluxHistory: number[] = []
  const bassHistory: number[] = []

  const lastBeatTime = ref(0)
  const bpm = ref(0)
  const beatIntervals: number[] = []
  const sensitivity = ref(1.5)
  const cooldownMs = ref(0)

  const callbacks: Array<(event: BeatEvent) => void> = []

  function onBeat(cb: (event: BeatEvent) => void) {
    callbacks.push(cb)
    return () => {
      const idx = callbacks.indexOf(cb)
      if (idx >= 0) callbacks.splice(idx, 1)
    }
  }

  function detectBeat(energy: number, spectralFlux: number, _rms: number, bassEnergy: number) {
    const now = performance.now()

    fluxHistory.push(spectralFlux)
    bassHistory.push(bassEnergy)
    if (fluxHistory.length > 30) fluxHistory.shift()
    if (bassHistory.length > 30) bassHistory.shift()

    // Need enough history for stable median
    if (fluxHistory.length < 5) return

    // Cooldown check
    if (cooldownMs.value > 0 && now - lastBeatTime.value < cooldownMs.value) return

    // Median-based adaptive thresholds
    const fluxMedian = median(fluxHistory)
    const bassMedian = median(bassHistory)

    // Skip if audio is essentially silent
    if (fluxMedian < 0.01 && bassMedian < 1e-6) return

    const fluxThreshold = fluxMedian * sensitivity.value
    const bassThreshold = bassMedian * sensitivity.value

    // Spectral flux onset: detects when new sounds start (any instrument)
    const fluxBeat = spectralFlux > fluxThreshold && fluxMedian > 0.01

    // Bass onset: detects kick drums and bass-heavy beats
    const bassBeat = bassEnergy > bassThreshold && bassMedian > 1e-6

    if (fluxBeat || bassBeat) {
      const timeSinceLastBeat = now - lastBeatTime.value
      lastBeatTime.value = now

      // BPM tracking
      if (timeSinceLastBeat > 200 && timeSinceLastBeat < 2000) {
        beatIntervals.push(timeSinceLastBeat)
        if (beatIntervals.length > 20) beatIntervals.shift()
        if (beatIntervals.length >= 4) {
          const avgInterval = beatIntervals.reduce((a, b) => a + b, 0) / beatIntervals.length
          bpm.value = Math.round(60000 / avgInterval)
        }
      }

      // Intensity based on how far above threshold
      const fluxRatio = fluxMedian > 0 ? spectralFlux / fluxMedian : 0
      const bassRatio = bassMedian > 0 ? bassEnergy / bassMedian : 0
      const peakRatio = Math.max(fluxRatio, bassRatio)

      let intensity: BeatEvent['intensity'] = 'low'
      if (peakRatio > 3) intensity = 'high'
      else if (peakRatio > 2) intensity = 'medium'

      // Drop: both flux AND bass are very high simultaneously
      let type: BeatEvent['type'] = 'beat'
      if (fluxRatio > 3 && bassRatio > 3) type = 'drop'

      const event: BeatEvent = { timestamp: now, intensity, type }
      callbacks.forEach(cb => cb(event))
    }
  }

  return {
    detectBeat,
    bpm,
    sensitivity,
    cooldownMs,
    onBeat
  }
}
