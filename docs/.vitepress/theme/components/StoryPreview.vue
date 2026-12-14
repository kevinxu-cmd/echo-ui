<script setup lang="ts">
import { computed, ref } from "vue";

import { useStoryFrame } from "./story-frame";

// `story` is the export the harness renders; `name` is its display name, the
// heading above the preview, which also titles the frame for assistive tech.
const props = withDefaults(defineProps<{ file: string; story: string; name?: string; minHeight?: number }>(), { minHeight: 0 });

const host = ref<HTMLElement | null>(null);
const frame = ref<HTMLIFrameElement | null>(null);
const { src, status, message, height: reported } = useStoryFrame(host, frame, () => ({
  file: props.file,
  story: props.story,
}));
const height = computed(() => Math.max(reported.value, props.minHeight, status.value === "ready" ? 0 : 160));
</script>

<template>
  <div ref="host" class="story-preview" :class="`is-${status}`" :style="{ minHeight: `${height}px` }">
    <iframe
      v-if="src && status !== 'error'"
      ref="frame"
      class="story-preview__frame"
      :src="src"
      :title="`${name ?? story} example`"
      :style="{ height: `${height}px` }"
    />
    <div v-if="status === 'idle' || status === 'loading'" class="story-preview__skeleton" aria-hidden="true" />
    <div v-if="status === 'error'" class="story-preview__error" role="status">
      <strong>Preview unavailable</strong>
      <span v-if="message">{{ message }}</span>
    </div>
  </div>
</template>

<style scoped>
.story-preview {
  position: relative;
  margin: 16px 0 8px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  overflow: hidden;
  background: var(--vp-c-bg);
}
.story-preview__frame {
  display: block;
  width: 100%;
  border: 0;
  opacity: 0;
  transition: opacity 0.15s ease;
}
.is-ready .story-preview__frame {
  opacity: 1;
}
.story-preview__skeleton {
  position: absolute;
  inset: 0;
  background: var(--vp-c-bg-soft);
  animation: story-preview-pulse 1.4s ease-in-out infinite;
}
.story-preview__error {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 24px;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
.story-preview__error strong {
  color: var(--vp-c-text-1);
}
@keyframes story-preview-pulse {
  50% {
    opacity: 0.6;
  }
}
@media (prefers-reduced-motion: reduce) {
  .story-preview__skeleton {
    animation: none;
  }
}
</style>
