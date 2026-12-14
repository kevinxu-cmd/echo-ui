<script setup lang="ts">
import { ref } from "vue";

const open = ref(false);
</script>

<template>
  <div class="story-code">
    <button type="button" class="story-code__toggle" :aria-expanded="open" @click="open = !open">
      {{ open ? "Hide code" : "Show code" }}
    </button>
    <div v-show="open" class="story-code__body"><slot /></div>
  </div>
</template>

<style scoped>
.story-code {
  margin: 0 0 24px;
}
.story-code__toggle {
  font-size: 13px;
  font-weight: 500;
  color: var(--vp-c-brand-1);
}
.story-code__toggle:hover {
  color: var(--vp-c-brand-2);
}
.story-code__body :deep(div[class*="language-"]) {
  margin-top: 8px;
}
</style>
