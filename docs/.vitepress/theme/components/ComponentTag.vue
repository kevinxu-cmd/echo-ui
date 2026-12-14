<script setup lang="ts">
import { withBase } from "vitepress";

defineProps<{ tag: { slug: string; title: string } }>();
</script>

<template>
  <a class="component-tag" :href="withBase(`/components/?tag=${tag.slug}`)">{{ tag.title }}</a>
</template>

<style scoped>
.component-tag {
  display: inline-block;
  margin-top: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
  font-size: 13px;
  font-weight: 500;
  line-height: 22px;
  text-decoration: none;
}
.component-tag:hover {
  color: var(--vp-c-text-1);
}
</style>
