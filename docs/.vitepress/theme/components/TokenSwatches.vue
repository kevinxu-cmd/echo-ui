<script setup lang="ts">
import tokens from "../../../.generated/tokens.json";
import CopyButton from "./CopyButton.vue";

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
</script>

<template>
  <section v-for="group in tokens.colors" :key="group.group" class="token-swatches">
    <h2 :id="slug(group.group)" tabindex="-1">
      {{ group.group }} <a class="header-anchor" :href="`#${slug(group.group)}`" aria-hidden="true"></a>
    </h2>
    <ul>
      <li v-for="token in group.tokens" :key="token.name">
        <span class="token-swatches__chip" :style="{ '--light': token.light, '--dark': token.dark }" />
        <div class="token-swatches__text">
          <div><code>{{ token.name }}</code> <CopyButton :value="`var(${token.name})`" /></div>
          <div class="token-swatches__values">Light <code>{{ token.light }}</code> Dark <code>{{ token.dark }}</code></div>
          <p v-if="token.note" class="token-swatches__note">{{ token.note }}</p>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.token-swatches ul {
  list-style: none;
  padding: 0;
  display: grid;
  gap: 12px;
}
.token-swatches li {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  margin: 0;
}
.token-swatches__chip {
  flex: none;
  width: 48px;
  height: 48px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--light);
}
.dark .token-swatches__chip {
  background: var(--dark);
}
/* Each wrapped line of a long value keeps the chip's padding and corners. */
.token-swatches code {
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.token-swatches__values,
.token-swatches__note {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
</style>
