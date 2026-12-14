<script setup lang="ts">
import { ref } from "vue";

import { useStoryFrame } from "./story-frame";

const props = defineProps<{ file: string; story: string }>();

const host = ref<HTMLElement | null>(null);
const frame = ref<HTMLIFrameElement | null>(null);
const { src, status } = useStoryFrame(host, frame, () => ({ file: props.file, story: props.story, mode: "thumb" }));
</script>

<template>
  <div ref="host" class="story-thumb" :class="`is-${status}`">
    <iframe v-if="src && status !== 'error'" ref="frame" :src="src" tabindex="-1" aria-hidden="true" title="" />
    <span v-if="status === 'error'" class="story-thumb__error">Preview unavailable</span>
  </div>
</template>

<style scoped>
.story-thumb {
  position: relative;
  height: 100%;
  background: var(--vp-c-bg-soft);
}
.story-thumb iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.story-thumb.is-ready iframe {
  opacity: 1;
}
.story-thumb__error {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 12px;
  color: var(--vp-c-text-3);
}
</style>
