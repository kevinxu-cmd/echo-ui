<script setup lang="ts">
import { computed, ref } from "vue";

import data from "../../../.generated/icons.json";

const query = ref("");
const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return data.icons;
  return data.icons.filter(
    (icon: { name: string; aliases: string[] }) =>
      icon.name.toLowerCase().includes(q) || icon.aliases.some((a) => a.toLowerCase().includes(q)),
  );
});

// Long names wrap between their words ("ArrowDownWide" / "Narrow"), not mid-word.
const words = (name: string) => name.split(/(?=[A-Z])/);
</script>

<template>
  <div class="icon-grid">
    <input v-model="query" type="search" class="icon-grid__filter" placeholder="Filter icons" aria-label="Filter icons" />
    <p class="icon-grid__count">{{ shown.length }} of {{ data.icons.length }} icons</p>
    <ul>
      <li v-for="icon in shown" :key="icon.name" :title="icon.aliases.length ? `Also imported as ${icon.aliases.join(', ')}` : undefined">
        <span class="icon-grid__glyph" v-html="icon.svg" />
        <code><template v-for="(word, i) in words(icon.name)" :key="i"><wbr v-if="i" />{{ word }}</template></code>
        <span class="icon-grid__uses">{{ icon.count }} {{ icon.count === 1 ? "use" : "uses" }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.icon-grid__filter {
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  font-size: 14px;
}
.icon-grid__count {
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.icon-grid ul {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(132px, 1fr));
  gap: 8px;
}
.icon-grid li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 16px 8px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  text-align: center;
}
.icon-grid__glyph :deep(svg) {
  width: 24px;
  height: 24px;
  color: var(--vp-c-text-1);
}
.icon-grid li code {
  font-size: 12px;
  overflow-wrap: anywhere;
}
.icon-grid__uses {
  font-size: 12px;
  color: var(--vp-c-text-3);
}
</style>
