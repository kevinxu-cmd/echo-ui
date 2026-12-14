<script setup lang="ts">
import { withBase } from "vitepress";
import { computed, onMounted, ref } from "vue";

import index from "../../../.generated/index.json";
import InlineCode from "./InlineCode.vue";
import StoryThumb from "./StoryThumb.vue";

type Tag = { slug: string; title: string; intro: string | null; count: number };

const ALL = "all";
const tag = ref(ALL);
const query = ref("");

// The tag lives in the URL so a filtered view can be linked; component pages
// link their tag here. Read after mount: the server render lists everything.
onMounted(() => {
  const wanted = new URLSearchParams(window.location.search).get("tag");
  if (wanted && index.tags.some((t: Tag) => t.slug === wanted)) tag.value = wanted;
});

function select(slug: string) {
  tag.value = slug;
  const url = new URL(window.location.href);
  if (slug === ALL) url.searchParams.delete("tag");
  else url.searchParams.set("tag", slug);
  history.replaceState(history.state, "", url);
}

const selected = computed(() => index.tags.find((t: Tag) => t.slug === tag.value) ?? null);
const shown = computed(() => {
  const q = query.value.trim().toLowerCase();
  return index.components.filter(
    (c) => (tag.value === ALL || c.tag.slug === tag.value) && (!q || c.title.toLowerCase().includes(q)),
  );
});

const initials = (title: string) =>
  title
    .split(" ")
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
</script>

<template>
  <div class="component-grid">
    <div class="component-grid__filters">
      <div class="component-grid__tags" role="group" aria-label="Filter by page">
        <button type="button" :aria-pressed="tag === ALL" @click="select(ALL)">
          All <span>{{ index.components.length }}</span>
        </button>
        <button
          v-for="t in index.tags"
          :key="t.slug"
          type="button"
          :aria-pressed="tag === t.slug"
          @click="select(t.slug)"
        >
          {{ t.title }} <span>{{ t.count }}</span>
        </button>
      </div>
      <input
        v-model="query"
        type="search"
        class="component-grid__search"
        placeholder="Filter by name"
        aria-label="Filter components by name"
      />
    </div>

    <p v-if="selected?.intro" class="component-grid__intro">{{ selected.intro }}</p>

    <ul class="component-grid__cards">
      <li v-for="c in shown" :key="c.slug">
        <a :href="withBase(c.link)" class="component-card">
          <div class="component-card__preview">
            <StoryThumb v-if="c.thumbnail" :file="c.thumbnail.file" :story="c.thumbnail.story" />
            <div v-else class="component-card__placeholder" aria-hidden="true">
              <span class="component-card__initials">{{ initials(c.title) }}</span>
              <span class="component-card__note">No preview yet</span>
            </div>
          </div>
          <div class="component-card__body">
            <div class="component-card__head">
              <span class="component-card__title">{{ c.title }}</span>
              <span class="component-card__tag">{{ c.tag.title }}</span>
            </div>
            <p v-if="c.summary" class="component-card__summary"><InlineCode :text="c.summary" /></p>
            <span v-if="c.examples" class="component-card__count">
              {{ c.examples }} {{ c.examples === 1 ? "example" : "examples" }}
            </span>
          </div>
        </a>
      </li>
    </ul>
    <p v-if="!shown.length" class="component-grid__empty">No components match.</p>
  </div>
</template>

<style scoped>
.component-grid__filters {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin: 24px 0 0;
}
.component-grid__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.component-grid__tags button {
  padding: 4px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  color: var(--vp-c-text-2);
}
.component-grid__tags button span {
  margin-left: 2px;
  color: var(--vp-c-text-3);
  font-weight: 400;
}
.component-grid__tags button:hover {
  color: var(--vp-c-text-1);
}
.component-grid__tags button[aria-pressed="true"] {
  border-color: transparent;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
}
.component-grid__search {
  width: 220px;
  max-width: 100%;
  padding: 6px 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  font-size: 14px;
}
/* On a phone the cards span the column, so the filter does too. */
@media (max-width: 640px) {
  .component-grid__search {
    width: 100%;
  }
}
.component-grid__intro {
  margin: 16px 0 0;
  color: var(--vp-c-text-2);
}
.component-grid__cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 16px;
  margin: 20px 0 0;
  padding: 0;
  list-style: none;
}
.component-grid__cards li {
  margin: 0;
}
.component-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  transition: border-color 0.15s ease;
}
.component-card:hover {
  border-color: var(--vp-c-brand-1);
}
.component-card__preview {
  height: 160px;
  border-bottom: 1px solid var(--vp-c-divider);
}
.component-card__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 100%;
  background: var(--vp-c-bg-soft);
}
.component-card__initials {
  font-size: 28px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--vp-c-text-3);
}
.component-card__note {
  font-size: 12px;
  color: var(--vp-c-text-3);
}
.component-card__body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 14px;
}
/* Baseline, so a title that wraps keeps the tag beside its first line. */
.component-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.component-card__title {
  font-size: 15px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}
.component-card__tag {
  flex: none;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--vp-c-default-soft);
  font-size: 12px;
  line-height: 20px;
  color: var(--vp-c-text-2);
}
.component-card__summary {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.component-card__count {
  font-size: 12px;
  color: var(--vp-c-text-3);
}
.component-grid__empty {
  color: var(--vp-c-text-2);
}
</style>
