<script setup>
import { computed } from 'vue'
import { defaultVehicleFilters } from '../../data/vehicleFilters'

const props = defineProps({
  vehicles: { type: Array, required: true },
  count: { type: Number, required: true },
  days: { type: Number, default: 0 },
})
const filters = defineModel({ required: true })
const types = computed(() => [...new Set(props.vehicles.map(vehicle => vehicle.type).filter(Boolean))].sort())
const active = computed(() => filters.value.search || filters.value.type ||
  String(filters.value.budget ?? '') !== '' || filters.value.basis !== 'daily' || filters.value.sort !== 'name')
function update(key, value) {
  filters.value = { ...filters.value, [key]: value }
}
</script>

<template>
  <div class="vehicle-filter-panel" role="group" aria-label="Filter and sort vehicles">
    <div class="filter-grid">
      <label class="filter-field">
        <span>Search vehicles</span>
        <input :value="filters.search" type="search" placeholder="Vehicle name or daily rate" @input="update('search', $event.target.value)" />
      </label>
      <label class="filter-field">
        <span>Vehicle type</span>
        <select :value="filters.type" @change="update('type', $event.target.value)">
          <option value="">All types</option>
          <option v-for="type in types" :key="type" :value="type">{{ type }}</option>
        </select>
      </label>
      <label v-if="days > 0" class="filter-field">
        <span>Budget basis</span>
        <select :value="filters.basis" @change="update('basis', $event.target.value)">
          <option value="daily">Daily base rate</option>
          <option value="total">Total for {{ days }} {{ days === 1 ? 'day' : 'days' }}</option>
        </select>
      </label>
      <label class="filter-field">
        <span>{{ days > 0 && filters.basis === 'total' ? 'Max total budget (₱)' : 'Max daily budget (₱)' }}</span>
        <input :value="filters.budget" type="number" min="0" step="0.01" inputmode="decimal" placeholder="Any budget" @input="update('budget', $event.target.value)" />
      </label>
      <label class="filter-field">
        <span>Sort by</span>
        <select :value="filters.sort" @change="update('sort', $event.target.value)">
          <option value="name">Name (A–Z)</option>
          <option value="rate-asc">Price: low to high</option>
          <option value="rate-desc">Price: high to low</option>
        </select>
      </label>
    </div>
    <p class="filter-hint">
      {{ days > 0 && filters.basis === 'total'
        ? 'Estimated city-drive total includes eligible discounts and one carwash fee. Other destinations may increase the price.'
        : 'Budget uses the city-drive base daily rate, before discounts, carwash and destination charges.' }}
    </p>
  </div>
  <div class="filter-results">
    <p role="status" aria-live="polite">{{ count }} of {{ vehicles.length }} vehicles</p>
    <button v-if="active" type="button" class="clear-filters" @click="filters = defaultVehicleFilters()">Clear filters</button>
  </div>
</template>

<style scoped>
.vehicle-filter-panel {
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
  min-width: 0;
}
.filter-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 12px; align-items: end; }
.filter-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.filter-field > span { font-size: 0.82rem; font-weight: 700; color: var(--color-text); }
.filter-field > input, .filter-field > select {
  box-sizing: border-box; width: 100%; min-width: 0; min-height: 44px; padding: 10px 12px;
  border: 1px solid #c4c2c2; border-radius: 9px; color: var(--color-text);
  background: var(--color-surface); font: inherit; font-size: 0.9rem;
}
.filter-field > select { appearance: auto; }
.filter-field > input:focus-visible, .filter-field > select:focus-visible, .clear-filters:focus-visible {
  outline: 2px solid var(--color-primary); outline-offset: 2px;
}
.filter-hint { margin: 10px 0 0; font-size: 0.82rem; color: var(--color-muted); line-height: 1.5; }
.filter-results { min-height: 46px; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; color: var(--color-muted); font-size: 0.84rem; }
.filter-results p { margin: 0; }
.clear-filters { min-height: 40px; padding: 4px 8px; color: var(--color-primary); font-weight: 700; text-decoration: underline; }
@media (max-width: 520px) {
  .filter-grid { grid-template-columns: 1fr; }
  .filter-field > input, .filter-field > select { font-size: 1rem; }
}
</style>
