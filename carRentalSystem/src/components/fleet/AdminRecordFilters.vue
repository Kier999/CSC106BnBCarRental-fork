<script setup>
defineProps({
  placeholder: { type: String, required: true },
  statuses: { type: Array, required: true },
  statusLabel: { type: String, default: 'Status' },
  count: { type: Number, required: true },
  total: { type: Number, required: true },
})
const search = defineModel('search', { required: true })
const status = defineModel('status', { required: true })
</script>

<template>
  <div class="admin-record-filter" role="group" aria-label="Filter records">
    <label>
      <span>Search records</span>
      <input v-model="search" type="search" :placeholder="placeholder" />
    </label>
    <label>
      <span>{{ statusLabel }}</span>
      <select v-model="status">
        <option value="">All {{ statusLabel.toLowerCase() === 'listing' ? 'listings' : 'statuses' }}</option>
        <option v-for="option in statuses" :key="option" :value="option">{{ option }}</option>
      </select>
    </label>
    <v-btn v-if="search || status" color="primary" variant="outlined" @click="search = ''; status = ''">Clear</v-btn>
    <p role="status" aria-live="polite">{{ count }} of {{ total }} records</p>
  </div>
</template>

<style scoped>
.admin-record-filter {
  display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto;
  align-items: end; gap: 10px 14px; margin: 0 0 18px; padding: 14px;
  border: 1px solid var(--color-border); border-radius: 12px; min-width: 0;
}
.admin-record-filter label { display: flex; flex-direction: column; min-width: 0; gap: 6px; font-size: 0.85rem; font-weight: 700; }
.admin-record-filter input, .admin-record-filter select {
  min-height: 44px; min-width: 0; width: 100%; box-sizing: border-box; padding: 10px;
  border: 1px solid #c4c2c2; border-radius: 8px; background: var(--color-surface); color: var(--color-text);
  font: inherit; font-weight: 400;
}
.admin-record-filter select { appearance: auto; }
.admin-record-filter input:focus-visible, .admin-record-filter select:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.admin-record-filter p { grid-column: 1 / -1; margin: 0; color: var(--color-muted); font-size: 0.83rem; }
@media (max-width: 640px) {
  .admin-record-filter { grid-template-columns: 1fr; }
  .admin-record-filter input, .admin-record-filter select { font-size: 1rem; }
}
</style>
