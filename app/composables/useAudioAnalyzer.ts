export function useAudioAnalyzer() {
  const audioContext = shallowRef<AudioContext | null>(null)
  const analyser = shallowRef<AnalyserNode | null>(null)
  const sourceNode = shallowRef<AudioNode | null>(null)
  const currentStream = shallowRef<MediaStream | null>(null)
  const currentSource = shallowRef<AudioBufferSourceNode | null>(null)
  const isActive = ref(false)

  // Stored decoded audio for replay (BufferSourceNode can only play once)
  const storedAudioBuffer = shallowRef<AudioBuffer | null>(null)
  const canPlay = computed(() => !isActive.value && storedAudioBuffer.value !== null)

  const features = reactive({
    rms: 0,
    energy: 0,
    bassEnergy: 0,
    spectralCentroid: 0,
    spectralFlux: 0,
    zcr: 0
  })

  const featuresVersion = ref(0)
  const frequencyData = shallowRef(new Uint8Array(0))

  let prevSpectrum: Uint8Array<ArrayBuffer> | null = null
  let timeDomainData: Uint8Array<ArrayBuffer> | null = null

  async function initContext() {
    if (!audioContext.value) {
      audioContext.value = new AudioContext()
    }
    if (audioContext.value.state === 'suspended') {
      await audioContext.value.resume()
    }
    analyser.value = audioContext.value.createAnalyser()
    analyser.value.fftSize = 2048
    analyser.value.smoothingTimeConstant = 0.3
    frequencyData.value = new Uint8Array(analyser.value.frequencyBinCount)
    timeDomainData = new Uint8Array(analyser.value.fftSize)
    prevSpectrum = null
    return audioContext.value
  }

  // Compute all audio features directly from AnalyserNode
  function computeFeatures() {
    if (!analyser.value || !timeDomainData) return

    const freqData = frequencyData.value
    analyser.value.getByteFrequencyData(freqData)
    analyser.value.getByteTimeDomainData(timeDomainData)

    // Energy: mean of squared frequency magnitudes (normalized 0–1)
    let energy = 0
    for (let i = 0; i < freqData.length; i++) {
      const v = freqData[i]! / 255
      energy += v * v
    }
    energy /= freqData.length

    // Bass energy: low frequency bins (~20-200Hz, bins 1-9 at 44100Hz/2048 FFT)
    const bassEnd = Math.min(10, freqData.length)
    let bassEnergy = 0
    for (let i = 0; i < bassEnd; i++) {
      const v = freqData[i]! / 255
      bassEnergy += v * v
    }
    bassEnergy /= bassEnd

    // RMS from time-domain waveform (128 = silence)
    let rms = 0
    for (let i = 0; i < timeDomainData.length; i++) {
      const normalized = (timeDomainData[i]! - 128) / 128
      rms += normalized * normalized
    }
    rms = Math.sqrt(rms / timeDomainData.length)

    // Spectral flux: sum of positive frequency-bin differences (onset indicator)
    let flux = 0
    if (prevSpectrum) {
      for (let i = 0; i < freqData.length; i++) {
        const diff = freqData[i]! - prevSpectrum[i]!
        if (diff > 0) flux += diff
      }
      flux /= freqData.length
    }
    if (!prevSpectrum) prevSpectrum = new Uint8Array(freqData.length)
    prevSpectrum.set(freqData)

    // Spectral centroid: brightness of sound
    let weightedSum = 0
    let magnitudeSum = 0
    for (let i = 0; i < freqData.length; i++) {
      weightedSum += i * freqData[i]!
      magnitudeSum += freqData[i]!
    }
    const spectralCentroid = magnitudeSum > 0 ? weightedSum / magnitudeSum : 0

    features.energy = energy
    features.bassEnergy = bassEnergy
    features.rms = rms
    features.spectralFlux = flux
    features.spectralCentroid = spectralCentroid
    featuresVersion.value++

    triggerRef(frequencyData)
  }

  let animFrameId: number | null = null

  function startAnalysisLoop() {
    function loop() {
      computeFeatures()
      animFrameId = requestAnimationFrame(loop)
    }
    if (animFrameId) cancelAnimationFrame(animFrameId)
    loop()
  }

  function stopPlayback() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId)
      animFrameId = null
    }
    currentStream.value?.getTracks().forEach(t => t.stop())
    currentStream.value = null
    try { currentSource.value?.stop() } catch {}
    currentSource.value = null
    sourceNode.value?.disconnect()
    sourceNode.value = null
    analyser.value?.disconnect()
    analyser.value = null
    prevSpectrum = null
    isActive.value = false
  }

  function playFromBuffer(buffer: AudioBuffer) {
    const ctx = audioContext.value!
    analyser.value = ctx.createAnalyser()
    analyser.value.fftSize = 2048
    analyser.value.smoothingTimeConstant = 0.3
    frequencyData.value = new Uint8Array(analyser.value.frequencyBinCount)
    timeDomainData = new Uint8Array(analyser.value.fftSize)
    prevSpectrum = null

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(analyser.value)
    analyser.value.connect(ctx.destination)
    sourceNode.value = source
    currentSource.value = source
    startAnalysisLoop()
    source.start(0)
    isActive.value = true
    source.onended = () => {
      isActive.value = false
    }
  }

  async function connectStream(stream: MediaStream) {
    const ctx = await initContext()
    currentStream.value = stream
    const source = ctx.createMediaStreamSource(stream)
    source.connect(analyser.value!)
    sourceNode.value = source
    startAnalysisLoop()
    isActive.value = true
  }

  async function connectMicrophone() {
    stopPlayback()
    storedAudioBuffer.value = null
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    await connectStream(stream)
  }

  async function connectSystemAudio() {
    stopPlayback()
    storedAudioBuffer.value = null
    const stream = await navigator.mediaDevices.getDisplayMedia({
      audio: true,
      video: true // required by browsers, video track is discarded
    })
    // Discard the video track — we only need audio
    stream.getVideoTracks().forEach(t => t.stop())
    const audioTrack = stream.getAudioTracks()[0]
    if (!audioTrack) {
      throw new Error(
        'No audio track was shared. Tips:\n'
        + '• In Chrome: share a browser TAB (not screen) and check "Also share tab audio"\n'
        + '• On Linux: use the Microphone button instead and select your audio output\'s "Monitor" source in the browser\'s mic picker'
      )
    }
    await connectStream(new MediaStream([audioTrack]))
  }

  async function connectAudioFile(file: File) {
    stopPlayback()
    const ctx = await initContext()
    const arrayBuffer = await file.arrayBuffer()
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer)
    storedAudioBuffer.value = audioBuffer
    playFromBuffer(audioBuffer)
  }

  async function play() {
    if (!storedAudioBuffer.value) return
    stopPlayback()
    if (!audioContext.value) {
      await initContext()
    }
    if (audioContext.value!.state === 'suspended') {
      await audioContext.value!.resume()
    }
    playFromBuffer(storedAudioBuffer.value)
  }

  function stop() {
    stopPlayback()
  }

  onUnmounted(() => {
    stopPlayback()
    audioContext.value?.close()
  })

  return {
    features,
    featuresVersion,
    frequencyData,
    isActive,
    canPlay,
    connectMicrophone,
    connectSystemAudio,
    connectAudioFile,
    play,
    stop
  }
}
