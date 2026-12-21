<script setup>
import { nextTick, onMounted, ref } from 'vue'

defineProps({
  loading: Boolean,
  serverError: { type: String, default: '' },
})

const pickupDate = defineModel('pickupDate', { required: true })
const returnDate = defineModel('returnDate', { required: true })
const heading = ref(null)
const pickupInput = ref(null)
const returnInput = ref(null)
const errors = ref({ pickup: '', return: '' })
const emit = defineEmits(['next'])

const dateParts = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts(new Date())
const part = (type) => dateParts.find((item) => item.type === type).value
const minimumDate = `${part('year')}-${part('month')}-${part('day')}`

onMounted(() => heading.value?.focus())

function clearError(field) {
  errors.value[field] = ''
}

async function continueToVehicles() {
  errors.value = {
    pickup: !pickupDate.value
      ? 'Select a pickup date.'
      : pickupDate.value < minimumDate
        ? 'Choose today or a later date.'
        : '',
    return: !returnDate.value
      ? 'Select a return date.'
      : pickupDate.value && returnDate.value <= pickupDate.value
        ? 'Return date must be after pickup date.'
        : '',
  }

  const firstError = errors.value.pickup ? pickupInput : returnInput
  if (errors.value.pickup || errors.value.return) {
    await nextTick()
    firstError.value?.focus()
    return
  }

  emit('next')
}
</script>

<template>
  <form class="booking-form" novalidate @submit.prevent="continueToVehicles">
    <h2 ref="heading" tabindex="-1">Rental dates</h2>
    <v-text-field
      ref="pickupInput"
      v-model="pickupDate"
      :error-messages="errors.pickup"
      :min="minimumDate"
      :disabled="loading"
      aria-required="true"
      label="Pickup date"
      type="date"
      variant="outlined"
      @update:model-value="clearError('pickup')"
    />
    <v-text-field
      ref="returnInput"
      v-model="returnDate"
      :error-messages="errors.return"
      :min="pickupDate || minimumDate"
      :disabled="loading"
      aria-required="true"
      label="Return date"
      type="date"
      variant="outlined"
      @update:model-value="clearError('return')"
    />
    <v-alert v-if="serverError" type="error" variant="tonal" class="booking-field-full">
      {{ serverError }}
    </v-alert>
    <div class="booking-actions">
      <v-btn variant="outlined" color="primary" to="/" :disabled="loading">
        Back to home
      </v-btn>
      <v-btn color="primary" size="large" type="submit" :loading="loading" :disabled="loading">
        Find available vehicles
      </v-btn>
    </div>
  </form>
</template>
