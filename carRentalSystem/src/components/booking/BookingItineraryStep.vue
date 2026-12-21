<script setup>
import { computed, onMounted, ref } from 'vue'
import { dailyDate, destinationOptions, highestDestination, destinationLabel } from '../../data/itinerary'
import { formatDate, formatRate } from '../../services/rentals'

const props = defineProps({
  pickupDate: { type: String, required: true },
  vehicle: { type: Object, required: true },
  loading: Boolean,
  error: { type: String, default: '' },
})
const selections = defineModel('selections', { required: true })
const emit = defineEmits(['back', 'next'])
const heading = ref(null)
const validationError = ref('')
const complete = computed(() => selections.value.length > 0 && selections.value.every(day => highestDestination(day)))

onMounted(() => heading.value?.focus())

function setDay(index, value) {
  selections.value = selections.value.map((day, i) => i === index ? [...value] : day)
  validationError.value = ''
}
function applyFirstDay() {
  if (!highestDestination(selections.value[0])) return
  selections.value = selections.value.map(() => [...selections.value[0]])
  validationError.value = ''
}
function estimatedRate(day) {
  const tier = destinationOptions.find(option => option.value === highestDestination(day))
  return tier ? formatRate(props.vehicle.dailyRate + tier.surcharge) : '—'
}
function proceed() {
  if (!complete.value) {
    validationError.value = 'Choose at least one destination category for each rental day.'
    return
  }
  emit('next')
}
</script>

<template>
  <section aria-labelledby="itinerary-heading">
    <h2 id="itinerary-heading" ref="heading" tabindex="-1">Plan your destinations</h2>
    <p class="availability-note">
      Select every destination category you plan to visit each rental day.
      If you visit several places in one day, only the highest applicable rate is charged for that day.
      The return date is not an additional rental day.
    </p>
    <div v-if="selections.length > 1" class="itinerary-copy">
      <v-btn variant="outlined" color="primary" size="small"
        :disabled="loading || !highestDestination(selections[0])" @click="applyFirstDay">
        Copy day 1 to all days
      </v-btn>
    </div>
    <div class="itinerary-days">
      <div v-for="(day, index) in selections" :key="index" class="itinerary-day">
        <div class="itinerary-day-header">
          <div><strong>Day {{ index + 1 }}</strong><small>{{ formatDate(dailyDate(pickupDate, index)) }}</small></div>
          <div class="itinerary-rate"><small>Daily rate before discount</small><strong>{{ estimatedRate(day) }}</strong></div>
        </div>
        <v-select :model-value="day" :items="destinationOptions" multiple chips closable-chips
          :label="'Destinations for day ' + (index + 1)" variant="outlined" hide-details
          :disabled="loading" @update:model-value="setDay(index, $event)" />
        <small v-if="highestDestination(day)" class="itinerary-applied">
          Applied rate: {{ destinationLabel(highestDestination(day)) }}
        </small>
      </div>
    </div>
    <v-alert v-if="error || validationError" type="error" variant="tonal" class="mt-4">{{ error || validationError }}</v-alert>
    <div class="booking-actions">
      <v-btn variant="text" :disabled="loading" @click="emit('back')">Back</v-btn>
      <v-btn color="primary" :loading="loading" :disabled="loading" @click="proceed">Calculate price &amp; continue</v-btn>
    </div>
  </section>
</template>

<style scoped>
.itinerary-copy { display:flex; justify-content:flex-end; margin-bottom:12px; }
.itinerary-days { display:grid; gap:12px; }
.itinerary-day { border:1px solid var(--color-border); border-radius:12px; padding:16px; }
.itinerary-day-header { display:flex; justify-content:space-between; align-items:center; gap:12px; margin-bottom:12px; }
.itinerary-day-header small { display:block; color:var(--color-muted); }
.itinerary-rate { text-align:right; }
.itinerary-rate strong { color:var(--color-primary); }
.itinerary-applied { display:block; color:var(--color-muted); margin-top:8px; overflow-wrap:anywhere; }
@media(max-width:520px){ .itinerary-day-header { align-items:flex-start; } .itinerary-day { padding:12px; } }
</style>
