<script setup lang="ts">
import { defaultText } from "../prop-default.mjs";
import { LONG_WORD, pieces } from "../wrap-points.mjs";
import InlineCode from "./InlineCode.vue";

type Row = { name: string; type: string; required: boolean; defaultValue: string | null; description: string | null };

defineProps<{ rows: Row[] }>();
</script>

<template>
  <p v-if="!rows.length" class="props-table__empty">No props of its own.</p>
  <details v-else class="props-table" open>
    <summary>{{ rows.length }} {{ rows.length === 1 ? "prop" : "props" }}</summary>
    <div class="props-table__scroll">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Type</th>
            <th>Default</th>
            <th>Description</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name">
            <td class="props-table__name" :class="{ 'is-long': row.name.length > LONG_WORD }">
              <code
                ><template v-for="(piece, i) in pieces(row.name, 'name')" :key="i"
                  ><wbr v-if="piece.wrap" />{{ piece.text }}</template
                ></code
              >
              <span v-if="row.required" class="props-table__required">Required</span>
            </td>
            <td class="props-table__type-cell" data-label="Type">
              <code class="props-table__type"
                ><template v-for="(piece, i) in pieces(row.type, 'type')" :key="i"
                  ><wbr v-if="piece.wrap" />{{ piece.text }}</template
                ></code
              >
            </td>
            <td data-label="Default" :class="{ 'is-empty': row.defaultValue === null }">
              <code v-if="row.defaultValue !== null">{{ defaultText(row.defaultValue) }}</code>
              <span v-else class="props-table__none">-</span>
            </td>
            <td data-label="Description" :class="{ 'is-empty': !row.description }"><InlineCode :text="row.description" /></td>
          </tr>
        </tbody>
      </table>
    </div>
  </details>
</template>

<style scoped>
.props-table {
  margin: 16px 0 24px;
}
/* The section heading above names the table; the toggle only states the count. */
.props-table summary {
  cursor: pointer;
  font-size: 14px;
  color: var(--vp-c-text-2);
}
.props-table summary:hover {
  color: var(--vp-c-text-1);
}
.props-table__scroll {
  overflow-x: auto;
}
.props-table table {
  display: table;
  width: 100%;
  margin: 12px 0 0;
}
/* A name stays on one line; a long one may wrap at its <wbr>s (above), but
   never mid-word. */
.props-table__name {
  white-space: nowrap;
}
.props-table__name.is-long {
  white-space: normal;
}
.props-table__name code {
  overflow-wrap: normal;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
/* Wrap between union members, never inside a word. overflow-wrap (unlike
   word-break: break-word) keeps the column's minimum width at its longest
   word, so the table's auto layout cannot squeeze `string` into `strin g`. */
.props-table__type {
  white-space: pre-wrap;
  overflow-wrap: break-word;
  /* Each wrapped line of a long type keeps the chip's padding and corners. */
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}
/* Room for a short union such as `string | null` on one line. */
.props-table__type-cell {
  min-width: 160px;
}
.props-table__required {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--vp-c-text-3);
}
.props-table__none,
.props-table__empty {
  color: var(--vp-c-text-3);
}
/* On a phone, four columns leave the descriptions behind a sideways scroll:
   each prop becomes a block, its cells labeled, empty ones left out. */
@media (max-width: 640px) {
  .props-table table,
  .props-table tbody,
  .props-table tr,
  .props-table td {
    display: block;
  }
  .props-table table {
    border-bottom: 1px solid var(--vp-c-divider);
  }
  .props-table thead,
  .props-table td.is-empty {
    display: none;
  }
  .props-table tr {
    padding: 10px 0;
  }
  .props-table td {
    border: 0;
    padding: 2px 12px;
    min-width: 0;
  }
  .props-table td[data-label]::before {
    content: attr(data-label);
    display: block;
    font-size: 12px;
    color: var(--vp-c-text-3);
  }
  /* Beside the name, so it does not read as another column label. */
  .props-table__required {
    display: inline;
    margin: 0 0 0 8px;
  }
}
</style>
