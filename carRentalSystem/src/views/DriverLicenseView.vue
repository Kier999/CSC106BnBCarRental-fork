<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import {
  getDriverLicenseContext, takeLicenseCredentials, canSubmitLicense, submitDriverLicense,
} from '../services/licenses'
import { readSavedBooking, saveBookingCredentials } from '../services/bookingCredentials'

const credentials = takeLicenseCredentials() ?? readSavedBooking()
const reference = ref(credentials?.reference ?? '')
const passcode = ref(credentials?.passcode ?? '')
const context = ref(null)
const loading = ref(false)
const submitting = ref(false)
const error = ref('')
const notice = ref('')
const proof = ref(null)
const fileInput = ref(null)
const canUpload = computed(() => canSubmitLicense(context.value))

const statusMessage = computed(() => {
  if (!context.value) return ''
  if (context.value.booking_status !== 'Pending') {
    return 'The booking is no longer Pending. Return to booking tracking for its current status and the next action.'
  }
  if (context.value.verification_status === 'Verified') {
    return 'License verified. Wait for the administrator to approve your booking before proceeding to payment. Return to booking tracking and check again later.'
  }
  if (context.value.verification_status === 'Submitted') {
    return 'Waiting for administrator review. Your license has been submitted; no new upload is needed. The administrator must verify it and approve the booking. Return to booking tracking and check again later.'
  }
  if (context.value.verification_status === 'Rejected') {
    return 'The document was rejected. You may submit another license image while the booking is pending.'
  }
  return 'Submit your license image, then wait for administrator approval. Return to Track booking to check your status and submit the downpayment receipt after approval.'
})

function clearContext() {
  context.value = null
  error.value = ''
  notice.value = ''
  proof.value = null
  if (fileInput.value) fileInput.value.value = ''
}

async function loadContext({ clear = true } = {}) {
  if (loading.value) return
  if (clear) clearContext()
  if (!reference.value.trim() || !passcode.value.trim()) {
    error.value = 'Enter your booking reference and passcode.'
    return
  }
  loading.value = true
  error.value = ''
  try {
    context.value = await getDriverLicenseContext(reference.value, passcode.value)
    if (context.value) saveBookingCredentials(reference.value, passcode.value)
    if (!context.value) error.value = 'Booking not found. Check your reference and passcode.'
  } catch (err) {
    context.value = null
    error.value = err.message || 'Unable to retrieve the license status.'
  } finally {
    loading.value = false
  }
}

function selectProof(event) {
  proof.value = null
  error.value = ''
  const file = event.target.files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png'].includes(file.type) ||
      file.size === 0 || file.size > 5 * 1024 * 1024) {
    event.target.value = ''
    error.value = 'Choose a JPG or PNG image no larger than 5 MB.'
    return
  }
  proof.value = file
}

async function uploadLicense() {
  if (loading.value || submitting.value) return
  error.value = ''
  notice.value = ''
  if (!canSubmitLicense(context.value)) {
    error.value = 'This booking is no longer eligible for license upload.'
    return
  }
  if (!proof.value) {
    error.value = 'Choose a license image first.'
    return
  }
  submitting.value = true
  try {
    await submitDriverLicense({
      reference: reference.value,
      passcode: passcode.value,
      proof: proof.value,
    })
    context.value = { ...context.value, verification_status: 'Submitted' }
    notice.value = 'Document submitted successfully. Please wait for the administrator to verify your license and approve the booking. Your booking is still Pending.'
    proof.value = null
    if (fileInput.value) fileInput.value.value = ''
    await loadContext({ clear: false })
  } catch (err) {
    const message = err.message || 'Unable to upload the document.'
    await loadContext({ clear: false })
    error.value = message
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  if (reference.value && passcode.value) loadContext()
})
</script>

<template>
  <v-main class="booking-page">
    <v-container class="booking-container">
      <header class="booking-header">
        <RouterLink class="booking-brand" to="/" aria-label="BnB Car Rental System home">
          <BrandLogo />
        </RouterLink>
        <RouterLink class="booking-back-link" :to="{ name: 'track-booking' }">Back to booking tracking</RouterLink>
      </header>
      <div class="booking-content">
        <div class="booking-heading">
          <h1>Driver's license verification</h1>
          <p>Upload a license document for manual review before booking approval.</p>
        </div>
        <section class="booking-panel">
          <form class="booking-form" @submit.prevent="loadContext()">
            <v-text-field
              v-model="reference" label="Booking reference" placeholder="BNB-XXXXXXXXXXXXXXXX"
              variant="outlined" autocomplete="off" :disabled="loading || submitting"
              @update:model-value="clearContext"
            />
            <v-text-field
              v-model="passcode" label="Passcode" type="password" variant="outlined"
              autocomplete="off" :disabled="loading || submitting" @update:model-value="clearContext"
            />
            <v-btn class="booking-submit" color="primary" block type="submit" :loading="loading" :disabled="loading || submitting">
              Check license status
            </v-btn>
          </form>
          <v-alert v-if="error && !canUpload" type="error" variant="tonal" class="mt-4" role="alert">{{ error }}</v-alert>
          <v-alert v-if="notice" type="success" variant="tonal" class="mt-4">{{ notice }}</v-alert>

          <template v-if="context">
            <section class="review-section mt-5" aria-live="polite">
              <h3>Document status</h3>
              <dl class="review-details">
                <div><dt>Reference</dt><dd>{{ context.booking_reference }}</dd></div>
                <div><dt>Vehicle</dt><dd>{{ context.vehicle_name }}</dd></div>
                <div><dt>Booking status</dt><dd>{{ context.booking_status }}</dd></div>
                <div><dt>License status</dt><dd><v-chip color="primary" size="small" variant="tonal">{{ context.verification_status || 'Not submitted' }}</v-chip></dd></div>
              </dl>
              <v-alert type="info" title="What happens next" variant="tonal" class="mt-3">{{ statusMessage }}</v-alert>
            </section>
            <form v-if="canUpload" class="booking-form mt-4" @submit.prevent="uploadLicense">
              <h2>Upload license image</h2>
              <v-alert class="booking-field-full mb-3" type="warning" variant="tonal">
                Project preview: upload a test image without real identification or personal information.
              </v-alert>
              <div class="license-field booking-field-full">
                <label for="driver-license-proof">Driver's license image</label>
                <input
                  id="driver-license-proof" ref="fileInput" class="license-input" type="file"
                  accept="image/jpeg,image/png" required :disabled="submitting || loading" @change="selectProof"
                />
                <p class="license-help">JPG or PNG only, maximum 5 MB. Images are kept in private storage for administrator review.</p>
                <p v-if="proof" class="selected-file">{{ proof.name }}</p>
              </div>
              <v-alert v-if="error" class="booking-field-full" type="error" variant="tonal" role="alert">{{ error }}</v-alert>
              <v-btn class="booking-submit" type="submit" block color="primary" :loading="submitting" :disabled="submitting || loading">
                Submit license image
              </v-btn>
            </form>
            <div class="booking-actions">
              <v-btn :to="{ name: 'track-booking' }" variant="outlined" color="primary" :disabled="submitting">
                Return to booking tracking
              </v-btn>
            </div>
          </template>
        </section>
      </div>
    </v-container>
  </v-main>
</template>
