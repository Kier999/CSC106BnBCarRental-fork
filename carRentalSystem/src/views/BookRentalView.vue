<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import BookingDateStep from '../components/booking/BookingDateStep.vue'
import BookingVehicleStep from '../components/booking/BookingVehicleStep.vue'
import BookingItineraryStep from '../components/booking/BookingItineraryStep.vue'
import { highestDestination } from '../data/itinerary'
import BookingRenterStep from '../components/booking/BookingRenterStep.vue'
import BookingReviewStep from '../components/booking/BookingReviewStep.vue'
import { findAvailableVehicles, calculateQuote, requestBooking, formatDate } from '../services/rentals'
import { readSavedBooking, saveBookingCredentials } from '../services/bookingCredentials'
import { prepareAutomaticBookingCopy } from '../services/bookingClipboard'

const route = useRoute()
const preferredVehicleId = computed(() =>
  typeof route.query.vehicle === 'string' ? route.query.vehicle : '',
)

const stepLabels = ['Rental dates', 'Vehicles', 'Destinations', 'Renter details', 'Review']
const activeStep = ref(1)
const pickupDate = ref('')
const returnDate = ref('')
const selectedVehicleId = ref('')
const renter = ref({ name: '', email: '', phone: '' })
const credentials = ref(null)
const savedBooking = ref(readSavedBooking())
const credentialsSaved = ref(false)
const automaticCopyStatus = ref('')
const selections = ref([])
const quote = ref(null)
const quoting = ref(false)
const quoteError = ref('')
const availableVehicles = ref([])
const loading = ref(false)
const submitting = ref(false)
const availabilityError = ref('')
const bookingError = ref('')
const preferenceNotice = ref('')

const selectedVehicle = computed(() =>
  availableVehicles.value.find((vehicle) => vehicle.id === selectedVehicleId.value),
)

const rentalDays = computed(() => {
  if (!pickupDate.value || !returnDate.value) return 0
  const days = (Date.parse(returnDate.value + 'T00:00:00Z') -
    Date.parse(pickupDate.value + 'T00:00:00Z')) / 86400000
  return Number.isInteger(days) && days > 0 ? days : 0
})
const destinationCodes = computed(() => selections.value.map(highestDestination))

function openItinerary() {
  if (!selectedVehicle.value || !rentalDays.value) return
  if (selections.value.length !== rentalDays.value) {
    selections.value = Array.from({ length: rentalDays.value }, () => [])
  }
  activeStep.value = 3
}

async function calculateItinerary() {
  if (quoting.value || !selectedVehicle.value || destinationCodes.value.some(code => !code)) return
  quoting.value = true
  quoteError.value = ''
  quote.value = null
  try {
    quote.value = await calculateQuote(selectedVehicleId.value, pickupDate.value, returnDate.value, destinationCodes.value)
    activeStep.value = 4
  } catch (error) {
    quoteError.value = error.message || 'Unable to calculate the rental price.'
  } finally {
    quoting.value = false
  }
}

const reviewSections = computed(() => [
  {
    title: 'Rental dates',
    items: [
      { label: 'Pickup', value: formatDate(pickupDate.value) },
      { label: 'Return', value: formatDate(returnDate.value) },
    ],
  },
  {
    title: 'Vehicle',
    items: [
      {
        label: 'Selected vehicle',
        value: selectedVehicle.value?.name ?? '—',
      },
      { label: 'Type', value: selectedVehicle.value?.type ?? '—' },
      { label: 'Rental length', value: `${rentalDays.value} day${rentalDays.value === 1 ? '' : 's'}` },
    ],
  },
  {
    title: 'Renter information',
    items: [
      { label: 'Name', value: renter.value.name },
      { label: 'Email', value: renter.value.email },
      { label: 'Phone', value: renter.value.phone },
    ],
  },
])

watch([pickupDate, returnDate], () => {
  selectedVehicleId.value = ''
  availableVehicles.value = []
  availabilityError.value = ''
  preferenceNotice.value = ''
  selections.value = []
  quote.value = null
})
watch([selectedVehicleId, selections], () => { quote.value = null; quoteError.value = '' }, { deep: true })

async function checkAvailability() {
  if (loading.value) return
  availabilityError.value = ''
  if (!rentalDays.value || rentalDays.value > 365) {
    availabilityError.value = 'Choose a rental of 1–365 days online. Contact BnB for a longer rental.'
    return
  }
  loading.value = true
  selectedVehicleId.value = ''
  preferenceNotice.value = ''
  const pickup = pickupDate.value
  const returnOn = returnDate.value
  try {
    const results = await findAvailableVehicles(pickup, returnOn)
    if (pickup !== pickupDate.value || returnOn !== returnDate.value) return
    availableVehicles.value = results
    if (preferredVehicleId.value) {
      const preferred = results.find((vehicle) => String(vehicle.id) === preferredVehicleId.value)
      if (preferred) {
        // Preserve the actual ID type returned by the availability RPC.
        selectedVehicleId.value = preferred.id
        preferenceNotice.value = `${preferred.name} is available for your dates and was initially selected. You can choose a different vehicle.`
      } else {
        preferenceNotice.value = results.length
          ? 'The vehicle you chose on the homepage is not available for these dates. Choose another available vehicle or change your dates.'
          : 'The vehicle you chose on the homepage is not available for these dates.'
      }
    }
    activeStep.value = 2
  } catch (error) {
    availabilityError.value = error.message || 'Unable to check availability. Try again.'
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (submitting.value || credentials.value || !selectedVehicle.value || !quote.value) return
  const automaticCopy = prepareAutomaticBookingCopy()
  submitting.value = true
  bookingError.value = ''
  try {
    credentials.value = await requestBooking(
      selectedVehicleId.value, pickupDate.value, returnDate.value, renter.value,
      destinationCodes.value, quote.value.rental_total,
    )
    credentialsSaved.value = saveBookingCredentials(
      credentials.value.booking_reference, credentials.value.booking_passcode,
    )
    automaticCopyStatus.value = 'pending'
    // Clipboard access must not block or change the outcome of a successful booking.
    void automaticCopy.complete(credentials.value.booking_reference, credentials.value.booking_passcode)
      .then((copied) => { automaticCopyStatus.value = copied ? 'copied' : 'blocked' })
      .catch(() => { automaticCopyStatus.value = 'blocked' })
  } catch (error) {
    automaticCopy.cancel()
    if (error.message?.includes('Rental price changed')) {
      quote.value = null
      quoteError.value = 'The price changed. Calculate the new price and review it before submitting.'
      activeStep.value = 3
    } else {
      bookingError.value = error.message || 'Booking could not be submitted. Check your booking before retrying.'
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <v-main class="booking-page">
    <v-container class="booking-container">
      <header class="booking-header">
        <RouterLink class="booking-brand" to="/" aria-label="BnB Car Rental System home">
          <BrandLogo />
        </RouterLink>
        <RouterLink class="booking-back-link" to="/">Back to home</RouterLink>
      </header>

      <div class="booking-content">
        <div class="booking-heading">
          <p class="booking-eyebrow">BOOK A RENTAL</p>
          <h1>Request a rental</h1>
          <p>Choose dates, a vehicle, and daily destinations. Review your total before sending a request.</p>
        </div>

        <v-alert v-if="savedBooking && !credentials" type="info" variant="tonal" class="mb-4" title="Previous booking saved">
          Your most recent booking codes are available in this tab.
          <div class="mt-2">
            <v-btn color="primary" variant="outlined" :to="{ name: 'track-booking' }">Recover saved booking</v-btn>
          </div>
        </v-alert>

        <ol class="booking-steps" aria-label="Booking steps">
          <li
            v-for="(label, index) in stepLabels"
            :key="label"
            :aria-current="activeStep === index + 1 ? 'step' : undefined"
            :class="{
              'booking-step-active': activeStep === index + 1,
              'booking-step-complete': activeStep > index + 1,
            }"
          >
            <span class="step-number">{{ index + 1 }}</span>
            <span>{{ label }}</span>
          </li>
        </ol>

        <section class="booking-panel">
          <p
            v-if="activeStep === 1 && preferredVehicleId"
            class="availability-note"
          >
            Choose your dates first. We'll check the availability of the vehicle you selected.
          </p>
          <v-alert
            v-if="activeStep === 2 && preferenceNotice"
            type="info"
            variant="tonal"
            class="mb-4"
          >
            {{ preferenceNotice }}
          </v-alert>
          <BookingDateStep
            v-if="activeStep === 1"
            v-model:pickup-date="pickupDate"
            v-model:return-date="returnDate"
            :loading="loading"
            :server-error="availabilityError"
            @next="checkAvailability"
          />
          <BookingVehicleStep
            v-else-if="activeStep === 2"
            v-model:selected-vehicle-id="selectedVehicleId"
            :vehicles="availableVehicles"
            :days="rentalDays"
            @back="activeStep = 1"
            @next="openItinerary"
          />
          <BookingItineraryStep
            v-else-if="activeStep === 3 && selectedVehicle"
            v-model:selections="selections"
            :pickup-date="pickupDate"
            :vehicle="selectedVehicle"
            :loading="quoting"
            :error="quoteError"
            @back="activeStep = 2"
            @next="calculateItinerary"
          />
          <BookingRenterStep
            v-else-if="activeStep === 4"
            v-model:email="renter.email"
            v-model:name="renter.name"
            v-model:phone="renter.phone"
            @back="activeStep = 3"
            @next="activeStep = 5"
          />
          <BookingReviewStep
            v-else
            :sections="reviewSections"
            :quote="credentials?.pricing_snapshot ?? quote"
            :credentials="credentials"
            :credentials-saved="credentialsSaved"
            :automatic-copy-status="automaticCopyStatus"
            :submitting="submitting"
            :error="bookingError"
            @back="activeStep = 4"
            @submit="submit"
          />
        </section>
      </div>
    </v-container>
  </v-main>
</template>
