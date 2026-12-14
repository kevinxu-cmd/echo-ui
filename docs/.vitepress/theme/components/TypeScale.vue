<script setup lang="ts">
import tokens from "../../../.generated/tokens.json";

type Font = { name: string; utility: string; value: string };

const font = (name: string | null) => tokens.fonts.find((f: Font) => f.name === name) ?? null;
const body = font("--font-body");
// A step with no weight of its own inherits the app's regular weight, not the browser's 400.
const regular = tokens.weights.find((w: { name: string }) => w.name === "--font-weight-regular")?.value ?? "normal";
</script>

<template>
  <div class="type-scale">
    <div v-for="step in tokens.typography" :key="step.name" class="type-scale__row">
      <div class="type-scale__meta">
        <code>{{ step.utility }}</code>
        <span>{{ step.size }}<template v-if="step.lineHeight"> / {{ step.lineHeight }}</template></span>
        <span v-if="step.letterSpacing">Tracking {{ step.letterSpacing }}</span>
        <span v-if="font(step.family)">With <code>{{ font(step.family)?.utility }}</code></span>
      </div>
      <p
        class="type-scale__sample"
        :style="{
          fontFamily: (font(step.family) ?? body)?.value ?? 'inherit',
          fontSize: step.size,
          lineHeight: step.lineHeight ?? 'normal',
          letterSpacing: step.letterSpacing ?? 'normal',
          fontWeight: step.fontWeight ?? regular,
        }"
      >
        Every agent stays aligned with its purpose.
      </p>
      <p v-if="step.note" class="type-scale__note">{{ step.note }}</p>
    </div>
  </div>
</template>

<style scoped>
.type-scale__row {
  padding: 16px 0;
  border-bottom: 1px solid var(--vp-c-divider);
}
.type-scale__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.type-scale__sample {
  margin: 8px 0 0;
  color: var(--vp-c-text-1);
  overflow-wrap: anywhere;
}
.type-scale__note {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
</style>
