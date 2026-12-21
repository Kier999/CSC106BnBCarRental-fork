<script setup>
import { computed, onMounted, ref } from 'vue'
import { formatRate } from '../../services/rentals'
import VehiclePhoto from '../fleet/VehiclePhoto.vue'

const props = defineProps({
  vehicles: {
    type: Array,
    required: true,
  },
})

const selectedVehicleId = defineModel('selectedVehicleId', { required: true })
const emit = defineEmits(['back', 'next'])
const heading = ref(null)
const selectedVehicle = computed(() =>
  props.vehicles.find((vehicle) => vehicle.id === selectedVehicleId.value),
)

onMounted(() => heading.value?.focus())

function continueToDestinations() {
  if (!selectedVehicle.value) return

  emit('next')
}

function selectVehicle(vehicleId) {
  selectedVehicleId.value = vehicleId
}
</script>

<template>
  <section aria-labelledby="vehicles-heading">
    <h2 id="vehicles-heading" ref="heading" tabindex="-1">Choose a vehicle</h2>
    <p class="availability-note">Demo vehicles available for your selected rental dates. Rates shown are city-drive starting prices. Select destinations in the next step for the full rental price.</p>

    <div class="vehicle-step-actions">
      <v-btn color="primary" variant="outlined" @click="emit('back')">Back to dates</v-btn>
      <v-btn color="primary" :disabled="!selectedVehicle" @click="continueToDestinations">
        Continue
      </v-btn>
    </div>
    <p v-if="vehicles.length" class="selected-vehicle-note" aria-live="polite">
      {{ selectedVehicle ? 'Selected: ' + selectedVehicle.name : 'Select a vehicle to continue.' }}
    </p>
    <div
      v-if="vehicles.length"
      class="vehicle-options"
      aria-label="Available vehicles"
      role="group"
    >
      <div v-for="vehicle in vehicles" :key="vehicle.id" class="vehicle-choice">
        <button
          :aria-pressed="selectedVehicleId === vehicle.id"
          :class="{ 'vehicle-option-selected': selectedVehicleId === vehicle.id }"
          class="vehicle-option"
          type="button"
          @click="selectVehicle(vehicle.id)"
        >
          <VehiclePhoto :name="vehicle.name" compact />
          <span class="option-info">
            <strong>{{ vehicle.name }}</strong>
            <small>{{ vehicle.type }}</small>
            <small v-if="vehicle.description">{{ vehicle.description }}</small>
          </span>
          <strong>{{ formatRate(vehicle.dailyRate) }} / day</strong>
        </button>
        <v-btn
          v-if="selectedVehicleId === vehicle.id"
          class="vehicle-continue"
          color="primary"
          block
          @click="continueToDestinations"
        >
          Continue with {{ vehicle.name }}
        </v-btn>
      </div>
    </div>
    <p v-else class="availability-note" role="status">
      No vehicles are available for those dates. Choose a different date range.
    </p>
  </section>
</template>

<style scoped>
.vehicle-step-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0 0 10px;
}
.vehicle-step-actions > .v-btn { flex: 1 1 120px; min-width: 0; }
.selected-vehicle-note {
  color: var(--color-muted);
  font-size: 0.9rem;
  margin: 0 0 14px;
  overflow-wrap: anywhere;
}
.vehicle-choice { min-width: 0; }
.vehicle-continue { margin-top: 8px; height: auto; padding-block: 10px; white-space: normal; }
.vehicle-continue :deep(.v-btn__content) { min-width: 0; white-space: normal; text-align: center; }
.option-info { flex: 1; }
@media (max-width: 520px) {
  .vehicle-option { flex-wrap: wrap; gap: 10px; }
  .vehicle-option > strong { width: 100%; max-width: none; text-align: right; }
}
</style>
