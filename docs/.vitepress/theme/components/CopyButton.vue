<script setup lang="ts">
import { ref } from "vue";

const props = defineProps<{ value: string; label?: string }>();
const copied = ref(false);

async function copy() {
  await navigator.clipboard.writeText(props.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}
</script>

<template>
  <button type="button" class="copy-button" :aria-label="label ?? `Copy ${value}`" @click="copy">
    {{ copied ? "Copied" : "Copy" }}
  </button>
</template>

<style scoped>
.copy-button {
  font-size: 12px;
  color: var(--vp-c-text-3);
}
.copy-button:hover {
  color: var(--vp-c-brand-1);
}
</style>
