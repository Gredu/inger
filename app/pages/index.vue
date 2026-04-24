<script setup lang="ts">
const {
  features,
  featuresVersion,
  frequencyData,
  isActive,
  canPlay,
  connectMicrophone,
  connectSystemAudio,
  connectAudioFile,
  play: playAudio,
  stop: stopAudio
} = useAudioAnalyzer()

const {
  detectBeat,
  bpm,
  sensitivity,
  cooldownMs,
  onBeat
} = useBeatDetector()

const {
  images,
  currentIndex,
  previousIndex,
  transitionName,
  transitionDuration,
  transitionsEnabled,
  shuffle,
  addImages,
  removeAllImages,
  next
} = useSlideshow()

const slideshowRef = ref<HTMLElement>()
const audioInput = ref<HTMLInputElement>()
const imageInput = ref<HTMLInputElement>()
const canvasRef = ref<HTMLCanvasElement>()
const audioFileName = ref('')
const isFullscreen = ref(false)

// Wire beat detection into the analysis loop — only process when
// Meyda has produced new features to avoid flooding history with duplicates
let analysisRaf: number | null = null
let lastProcessedVersion = 0

function analysisLoop() {
  if (isActive.value && featuresVersion.value !== lastProcessedVersion) {
    lastProcessedVersion = featuresVersion.value
    detectBeat(features.energy, features.spectralFlux, features.rms, features.bassEnergy)
  }
  analysisRaf = requestAnimationFrame(analysisLoop)
}

// Wire beats to image changes
onBeat((event) => {
  next(event.intensity)
})

// Audio handlers
async function handleMicConnect() {
  try {
    await connectMicrophone()
  } catch (e) {
    console.error('Microphone access denied:', e)
  }
}

async function handleSystemAudio() {
  try {
    await connectSystemAudio()
  } catch (e) {
    console.error('System audio capture failed:', e)
  }
}

async function handleAudioFile(event: Event) {
  const files = (event.target as HTMLInputElement).files
  if (!files?.length) return
  audioFileName.value = files[0]!.name
  await connectAudioFile(files[0]!)
}

function handleImageFiles(event: Event) {
  const files = (event.target as HTMLInputElement).files
  if (!files?.length) return
  addImages(Array.from(files))
}

// Fullscreen
async function toggleFullscreen() {
  if (!document.fullscreenElement) {
    await slideshowRef.value?.requestFullscreen()
    isFullscreen.value = true
  } else {
    await document.exitFullscreen()
    isFullscreen.value = false
  }
}

function handleFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
}

// Frequency visualizer
function drawVisualizer() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = canvas
  ctx.clearRect(0, 0, width, height)

  const data = frequencyData.value
  if (!data.length) return

  const barCount = 64
  const step = Math.floor(data.length / barCount)
  const barWidth = width / barCount

  for (let i = 0; i < barCount; i++) {
    const value = (data[i * step] ?? 0) / 255
    const barHeight = value * height
    ctx.fillStyle = `hsl(${150 + value * 80}, 70%, ${40 + value * 30}%)`
    ctx.fillRect(i * barWidth, height - barHeight, barWidth - 1, barHeight)
  }
}

// Keyboard shortcuts
function handleKeydown(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
  switch (e.key) {
    case 'f':
    case 'F':
      e.preventDefault()
      toggleFullscreen()
      break
    case ' ':
      e.preventDefault()
      if (isActive.value) stopAudio()
      break
    case 'ArrowRight':
      next('medium')
      break
  }
}

// Animation loops
let vizRaf: number | null = null

function vizLoop() {
  drawVisualizer()
  vizRaf = requestAnimationFrame(vizLoop)
}

onMounted(() => {
  analysisRaf = requestAnimationFrame(analysisLoop)
  vizRaf = requestAnimationFrame(vizLoop)
  window.addEventListener('keydown', handleKeydown)
  document.addEventListener('fullscreenchange', handleFullscreenChange)
})

onUnmounted(() => {
  if (analysisRaf) cancelAnimationFrame(analysisRaf)
  if (vizRaf) cancelAnimationFrame(vizRaf)
  window.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
})
</script>

<template>
  <div class="py-8">
    <div class="max-w-5xl mx-auto px-4 space-y-6">
      <!-- Title + Status -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-3xl font-bold">Inger</h1>
          <p class="text-sm text-muted mt-1">Beat-reactive music slideshow</p>
        </div>
        <div class="flex items-center gap-3">
          <UBadge v-if="isActive" color="success" variant="subtle">Live</UBadge>
          <UBadge v-else color="neutral" variant="subtle">Stopped</UBadge>
          <span v-if="bpm > 0" class="font-mono text-sm text-muted">{{ bpm }} BPM</span>
          <span class="text-sm text-muted">{{ images.length }} images</span>
        </div>
      </div>

      <!-- Slideshow Preview -->
      <div
        ref="slideshowRef"
        class="relative aspect-video bg-black rounded-xl overflow-hidden ring-1 ring-gray-200 dark:ring-gray-800 cursor-pointer"
        @dblclick="toggleFullscreen"
      >
        <SlideshowDisplay
          :images="images"
          :current-index="currentIndex"
          :previous-index="previousIndex"
          :transition-name="transitionName"
          :transition-duration="transitionDuration"
        />

        <!-- Fullscreen overlay -->
        <template v-if="isFullscreen">
          <div class="absolute top-4 left-4 z-50 flex items-center gap-2">
            <UBadge v-if="bpm > 0" color="success">{{ bpm }} BPM</UBadge>
            <UBadge v-if="isActive" color="success" variant="subtle">Live</UBadge>
          </div>
          <div class="absolute bottom-4 right-4 z-50 text-white/20 text-xs">
            Esc to exit fullscreen
          </div>
        </template>
      </div>

      <!-- Visualizer + Fullscreen button -->
      <div class="flex items-center gap-4">
        <canvas
          ref="canvasRef"
          :width="600"
          :height="50"
          class="flex-1 h-12 rounded-lg bg-black/10 dark:bg-white/5"
        />
        <UButton icon="i-lucide-maximize" variant="outline" size="sm" @click="toggleFullscreen">
          Fullscreen
        </UButton>
      </div>

      <!-- Debug: audio analysis status -->
      <div v-if="isActive" class="text-xs font-mono text-muted flex flex-wrap gap-x-4 gap-y-1 p-2 rounded bg-black/5 dark:bg-white/5">
        <span>energy: {{ features.energy.toFixed(6) }}</span>
        <span>bass: {{ features.bassEnergy.toFixed(6) }}</span>
        <span>flux: {{ features.spectralFlux.toFixed(4) }}</span>
        <span>rms: {{ features.rms.toFixed(6) }}</span>
        <span>samples: {{ featuresVersion }}</span>
      </div>

      <!-- Controls Grid -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <!-- Audio Source -->
        <div class="space-y-3">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-muted">Audio Source</h3>
          <div class="flex flex-wrap gap-2">
            <UButton icon="i-lucide-mic" size="sm" @click="handleMicConnect">
              Microphone
            </UButton>
            <UButton icon="i-lucide-monitor-speaker" size="sm" @click="handleSystemAudio">
              System Audio
            </UButton>
            <UButton icon="i-lucide-music" size="sm" variant="soft" @click="audioInput?.click()">
              {{ audioFileName || 'Load Audio' }}
            </UButton>
            <input
              ref="audioInput"
              type="file"
              accept="audio/*"
              class="hidden"
              @change="handleAudioFile"
            />
          </div>
          <div class="flex gap-2">
            <UButton
              v-if="isActive"
              icon="i-lucide-square"
              color="error"
              variant="soft"
              size="xs"
              @click="stopAudio"
            >
              Stop
            </UButton>
            <UButton
              v-if="canPlay"
              icon="i-lucide-play"
              color="success"
              variant="soft"
              size="xs"
              @click="playAudio"
            >
              Play
            </UButton>
          </div>
        </div>

        <!-- Images -->
        <div class="space-y-3">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-muted">Images</h3>
          <div class="flex flex-wrap gap-2">
            <UButton icon="i-lucide-image-plus" size="sm" @click="imageInput?.click()">
              Load Images
            </UButton>
            <input
              ref="imageInput"
              type="file"
              accept="image/*"
              multiple
              class="hidden"
              @change="handleImageFiles"
            />
            <UButton icon="i-lucide-skip-forward" size="sm" variant="soft" @click="next('medium')">
              Next
            </UButton>
          </div>
          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="shuffle" type="checkbox" class="accent-green-500" />
            <span class="text-sm text-muted">Shuffle order</span>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input v-model="transitionsEnabled" type="checkbox" class="accent-green-500" />
            <span class="text-sm text-muted">Transitions</span>
          </label>
          <UButton
            v-if="images.length > 0"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            size="xs"
            @click="removeAllImages"
          >
            Clear all
          </UButton>
        </div>

        <!-- Settings -->
        <div class="space-y-3">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-muted">Settings</h3>
          <div class="space-y-2">
            <div>
              <label class="text-xs text-muted block mb-1">Detection threshold: {{ sensitivity.toFixed(1) }} (lower = more triggers)</label>
              <input
                v-model.number="sensitivity"
                type="range"
                min="0.8"
                max="10"
                step="0.1"
                class="w-full accent-green-500"
              />
            </div>
            <div>
              <label class="text-xs text-muted block mb-1">Cooldown: {{ cooldownMs === 0 ? 'off' : `${cooldownMs}ms` }}</label>
              <input
                v-model.number="cooldownMs"
                type="range"
                min="0"
                max="1000"
                step="50"
                class="w-full accent-green-500"
              />
            </div>
            <div>
              <label class="text-xs text-muted block mb-1">Transition duration: {{ transitionDuration }}ms</label>
              <input
                v-model.number="transitionDuration"
                type="range"
                min="50"
                max="1500"
                step="50"
                class="w-full accent-green-500"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Keyboard shortcuts -->
      <div class="text-xs text-muted flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-gray-200 dark:border-gray-800">
        <span><kbd class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono">F</kbd> fullscreen</span>
        <span><kbd class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono">&rarr;</kbd> next image</span>
        <span><kbd class="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs font-mono">Space</kbd> stop audio</span>
        <span>Double-click preview for fullscreen</span>
      </div>
    </div>
  </div>
</template>
