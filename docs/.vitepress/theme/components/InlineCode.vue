<script setup lang="ts">
import { computed } from "vue";

import { isShortCode, NO_BREAK } from "../inline-code.mjs";

const props = defineProps<{ text: string | null }>();

// Backtick spans in JSDoc prose become inline code; nothing else is parsed.
// An unmatched backtick stays a literal character instead of turning the rest
// of the text into code.
const parts = computed(() => {
  const split = (props.text ?? "").split("`");
  if (split.length % 2 === 0) {
    const tail = split.pop();
    split[split.length - 1] += `\`${tail}`;
  }
  return split;
});
</script>

<template>
  <template v-for="(part, i) in parts" :key="i">
    <code v-if="i % 2" :class="{ [NO_BREAK]: isShortCode(part) }">{{ part }}</code>
    <template v-else>{{ part }}</template>
  </template>
</template>
