<script setup lang="ts">
const props = defineProps<{
  images: string[]
  currentIndex: number
  previousIndex: number
  transitionName: string
  transitionDuration: number
}>()

const durationVar = computed(() => `${props.transitionDuration}ms`)
</script>

<template>
  <div class="absolute inset-0 bg-black">
    <img
      v-for="(src, i) in images"
      :key="src"
      :src="src"
      class="slide-image"
      :class="{
        'z-10': i === currentIndex,
        'z-0': i === previousIndex && i !== currentIndex,
        [`enter-${transitionName}`]: i === currentIndex && transitionName !== 'none',
        'invisible': i !== currentIndex && (i !== previousIndex || transitionName === 'none')
      }"
      decoding="async"
      draggable="false"
    />

    <!-- Empty state -->
    <div
      v-if="images.length === 0"
      class="absolute inset-0 flex items-center justify-center text-white/30 text-2xl"
    >
      Load images to begin
    </div>
  </div>
</template>

<style scoped>
.slide-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  --duration: v-bind(durationVar);
}

/* === Transition Animations === */
.enter-fade { animation: fadeIn var(--duration) ease forwards; }
.enter-slide-left { animation: slideLeft var(--duration) ease forwards; }
.enter-slide-right { animation: slideRight var(--duration) ease forwards; }
.enter-slide-up { animation: slideUp var(--duration) ease forwards; }
.enter-zoom-in { animation: zoomIn var(--duration) ease forwards; }
.enter-zoom-out { animation: zoomOut var(--duration) ease forwards; }
.enter-flip { animation: flipX var(--duration) ease forwards; }
.enter-blur { animation: blurIn var(--duration) ease forwards; }
.enter-rotate { animation: rotateIn var(--duration) ease forwards; }
.enter-glitch { animation: glitch calc(var(--duration) * 0.5) steps(4) forwards; }

/* === Keyframes === */
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes slideLeft {
  from { transform: translateX(100%); }
  to { transform: translateX(0); }
}
@keyframes slideRight {
  from { transform: translateX(-100%); }
  to { transform: translateX(0); }
}
@keyframes slideUp {
  from { transform: translateY(100%); }
  to { transform: translateY(0); }
}
@keyframes zoomIn {
  from { transform: scale(0.3); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes zoomOut {
  from { transform: scale(1.8); opacity: 0; }
  to { transform: scale(1); opacity: 1; }
}
@keyframes flipX {
  from { transform: perspective(800px) rotateY(90deg); opacity: 0; }
  to { transform: perspective(800px) rotateY(0); opacity: 1; }
}
@keyframes blurIn {
  from { filter: blur(30px); opacity: 0; }
  to { filter: blur(0); opacity: 1; }
}
@keyframes rotateIn {
  from { transform: rotate(90deg) scale(0.5); opacity: 0; }
  to { transform: rotate(0) scale(1); opacity: 1; }
}
@keyframes glitch {
  0% { opacity: 0; transform: translate(-5px, 5px); filter: hue-rotate(90deg); }
  25% { opacity: 1; transform: translate(5px, -5px); filter: hue-rotate(180deg); }
  50% { opacity: 0.8; transform: translate(-3px, -3px); filter: hue-rotate(270deg); }
  75% { opacity: 0.9; transform: translate(3px, 3px); filter: hue-rotate(360deg); }
  100% { opacity: 1; transform: translate(0, 0); filter: hue-rotate(0deg); }
}
</style>
