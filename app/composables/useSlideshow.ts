type TransitionType =
  | 'none'
  | 'fade'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'zoom-in'
  | 'zoom-out'
  | 'flip'
  | 'blur'
  | 'rotate'
  | 'glitch'

const subtleTransitions: TransitionType[] = ['fade', 'blur']
const moderateTransitions: TransitionType[] = ['slide-left', 'slide-right', 'slide-up', 'zoom-in']
const intenseTransitions: TransitionType[] = ['zoom-out', 'flip', 'rotate', 'glitch']

export function useSlideshow() {
  const images = ref<string[]>([])
  const currentIndex = ref(-1)
  const previousIndex = ref(-1)
  const transitionName = ref<TransitionType>('fade')
  const transitionDuration = ref(50)
  const transitionsEnabled = ref(true)
  const shuffle = ref(false)

  let lastChangeTime = 0

  function addImages(files: File[]) {
    const urls = files
      .filter(f => f.type.startsWith('image/'))
      .map(f => URL.createObjectURL(f))

    // Preload all images into browser cache
    for (const url of urls) {
      const img = new Image()
      img.src = url
    }

    images.value.push(...urls)
    if (currentIndex.value === -1 && images.value.length > 0) {
      currentIndex.value = 0
    }
  }

  function removeAllImages() {
    images.value.forEach(url => URL.revokeObjectURL(url))
    images.value = []
    currentIndex.value = -1
    previousIndex.value = -1
  }

  function pickTransition(intensity: 'low' | 'medium' | 'high'): TransitionType {
    let pool: TransitionType[]
    switch (intensity) {
      case 'low': pool = subtleTransitions; break
      case 'medium': pool = moderateTransitions; break
      case 'high': pool = intenseTransitions; break
    }
    return pool[Math.floor(Math.random() * pool.length)]!
  }

  function getNextIndex(): number {
    if (images.value.length <= 1) return 0
    if (shuffle.value) {
      let next: number
      do {
        next = Math.floor(Math.random() * images.value.length)
      } while (next === currentIndex.value)
      return next
    }
    return (currentIndex.value + 1) % images.value.length
  }

  function next(intensity: 'low' | 'medium' | 'high' = 'medium') {
    if (images.value.length < 2) return

    const now = performance.now()
    const minInterval = transitionsEnabled.value ? transitionDuration.value : 16
    if (now - lastChangeTime < minInterval) return
    lastChangeTime = now

    previousIndex.value = currentIndex.value
    currentIndex.value = getNextIndex()
    transitionName.value = transitionsEnabled.value ? pickTransition(intensity) : 'none'
  }

  onUnmounted(() => {
    images.value.forEach(url => URL.revokeObjectURL(url))
  })

  return {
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
  }
}
