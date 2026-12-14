<script setup lang="ts">
import { computed } from "vue";

import tokens from "../../../.generated/tokens.json";
import CopyButton from "./CopyButton.vue";

type Kind = "spacing" | "strokes" | "layout" | "radius" | "shadows" | "fonts" | "weights" | "tracking" | "motion";
type Row = { name: string; utility: string | null; value: string | null; dark?: string | null; note: string | null };

const props = defineProps<{ kind: Kind }>();
const rows = computed(() => ((tokens as unknown as Record<Kind, Row[]>)[props.kind] ?? []));
const sans = tokens.fonts.find((f: Row) => f.name === "--font-body")?.value;

function sample(row: Row): Record<string, string> | null {
  if (row.value === null) return null;
  switch (props.kind) {
    case "spacing":
      return { width: row.value };
    case "strokes":
      return { borderTopWidth: row.value };
    case "radius":
      return { borderRadius: row.value };
    case "shadows":
      // Dark mode re-inks the shadows; the stylesheet picks the value per theme.
      return { "--light": row.value, "--dark": row.dark ?? row.value };
    case "fonts":
      return { fontFamily: row.value };
    case "weights":
      return { fontWeight: row.value, fontFamily: sans ?? "inherit" };
    case "tracking":
      return { letterSpacing: row.value, fontFamily: sans ?? "inherit" };
    default:
      return null;
  }
}

// A white highlight, such as a bevel's top sheen, is invisible on the page's
// own background, so those samples sit on a mid-tone surface in both themes.
const onTone = (row: Row) => props.kind === "shadows" && /rgba?\(\s*255,\s*255,\s*255/.test(row.value ?? "");

const showsText = computed(() => ["fonts", "weights", "tracking"].includes(props.kind));
const hasSample = computed(() => rows.value.some((row) => sample(row)));
</script>

<template>
  <div class="token-table">
    <table>
      <thead>
        <tr>
          <th>Token</th>
          <th>Value</th>
          <th v-if="hasSample">Sample</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.name">
          <td>
            <div class="token-table__name"><code>{{ row.name }}</code> <CopyButton :value="`var(${row.name})`" /></div>
            <div v-if="row.utility" class="token-table__utility">Class <code>{{ row.utility }}</code></div>
            <p v-if="row.note" class="token-table__note">{{ row.note }}</p>
          </td>
          <td data-label="Value">
            <template v-if="row.dark">
              <div class="token-table__themed is-light"><span class="token-table__theme">Light</span> <code>{{ row.value }}</code></div>
              <div class="token-table__themed is-dark"><span class="token-table__theme">Dark</span> <code>{{ row.dark }}</code></div>
            </template>
            <code v-else-if="row.value !== null">{{ row.value }}</code>
            <span v-else class="token-table__none">-</span>
          </td>
          <td v-if="hasSample" data-label="Sample">
            <span :class="[`token-table__sample is-${kind}`, { 'is-on-tone': onTone(row) }]" :style="sample(row) ?? {}">{{ showsText ? "Aa Bb Cc 123" : "" }}</span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.token-table {
  overflow-x: auto;
}
.token-table table {
  display: table;
  width: 100%;
}
/* Each wrapped line of a long value keeps the chip's padding and corners. */
.token-table code {
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
.token-table__none {
  color: var(--vp-c-text-3);
}
/* A value that differs in dark mode follows the site's theme toggle. */
.token-table__theme {
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.token-table__themed.is-dark,
.dark .token-table__themed.is-light {
  display: none;
}
.dark .token-table__themed.is-dark {
  display: block;
}
/* Names and classes stay on one line, so long values such as shadows wrap
   instead of squeezing the Token column until names break at hyphens. */
.token-table__name,
.token-table__utility {
  white-space: nowrap;
}
.token-table__utility,
.token-table__note {
  margin: 2px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--vp-c-text-2);
}
.token-table__sample.is-spacing {
  display: block;
  height: 12px;
  border-radius: 3px;
  background: var(--vp-c-brand-soft);
}
.token-table__sample.is-strokes {
  display: block;
  width: 64px;
  border-top: 0 solid var(--vp-c-text-1);
}
.token-table__sample.is-radius,
.token-table__sample.is-shadows {
  display: block;
  width: 56px;
  height: 40px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
}
.token-table__sample.is-shadows {
  box-shadow: var(--light);
}
.dark .token-table__sample.is-shadows {
  box-shadow: var(--dark);
}
.token-table__sample.is-shadows.is-on-tone {
  border-color: transparent;
  background: #8e9099;
}
.token-table__sample.is-fonts,
.token-table__sample.is-weights,
.token-table__sample.is-tracking {
  font-size: 18px;
  white-space: nowrap;
}
/* On a phone, the columns would squeeze each value to its longest word and
   push the samples off-screen: each token becomes a block, its cells labeled. */
@media (max-width: 640px) {
  .token-table table,
  .token-table tbody,
  .token-table tr,
  .token-table td {
    display: block;
  }
  .token-table table {
    border-bottom: 1px solid var(--vp-c-divider);
  }
  .token-table thead {
    display: none;
  }
  .token-table tr {
    padding: 10px 0;
  }
  .token-table td {
    border: 0;
    padding: 2px 12px;
  }
  .token-table td[data-label]::before {
    content: attr(data-label);
    display: block;
    font-size: 12px;
    color: var(--vp-c-text-3);
  }
  .token-table__name,
  .token-table__utility {
    white-space: normal;
  }
}
</style>
