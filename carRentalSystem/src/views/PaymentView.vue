<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import PriceBreakdown from '../components/booking/PriceBreakdown.vue'
import { formatRate } from '../services/rentals'
import {
  getPaymentContext, takePaymentCredentials, canSubmitPayment,
  paymentDeadlineLabel, submitGcashPayment,
} from '../services/payments'
import { readSavedBooking, saveBookingCredentials } from '../services/bookingCredentials'

const credentials = takePaymentCredentials() ?? readSavedBooking()
const reference = ref(credentials?.reference ?? '')
const passcode = ref(credentials?.passcode ?? '')
const context = ref(null)
const loading = ref(false)
const submitting = ref(false)
const contextError = ref('')
const paymentError = ref('')
const notice = ref('')
const amount = ref('')
const transactionReference = ref('')
const proof = ref(null)
const fileInput = ref(null)
// Academic demo: do not display a live receiving QR or ask for real transfers.
const canPay = computed(() => canSubmitPayment(context.value))

const unavailableReason = computed(() => {
  if (!context.value || canPay.value) return ''
  if (context.value.payment_status === 'Submitted') return 'Your receipt is awaiting administrator verification. Do not submit another receipt. Check booking tracking later for confirmation.'
  if (context.value.payment_status === 'Verified' || context.value.booking_status === 'Confirmed') return 'This booking has a verified downpayment.'
  if (context.value.booking_status === 'Expired') return 'The payment deadline has expired.'
  if (context.value.booking_status === 'Pending') return 'Wait for the administrator to verify your license and approve the booking before submitting a sample downpayment receipt.'
  if (context.value.booking_status !== 'Approved') return 'This booking is not approved for payment. Check your booking status for the next action.'
  if (context.value.rental_total == null) return 'This booking has no saved rental price. Ask the administrator before paying.'
  return 'This booking is not eligible for payment submission.'
})

function clearContext() {
  context.value = null
  contextError.value = ''
  paymentError.value = ''
  notice.value = ''
  amount.value = ''
  transactionReference.value = ''
  proof.value = null
  if (fileInput.value) fileInput.value.value = ''
}

async function loadContext({ clear = true } = {}) {
  if (loading.value) return
  if (clear) clearContext()
  if (!reference.value.trim() || !passcode.value.trim()) {
    contextError.value = 'Enter your booking reference and passcode.'
    return
  }
  loading.value = true
  contextError.value = ''
  try {
    const result = await getPaymentContext(reference.value, passcode.value)
    if (!result) {
      context.value = null
      contextError.value = 'Booking not found. Check your reference and passcode.'
    } else {
      context.value = result
      saveBookingCredentials(reference.value, passcode.value)
      if (result.pricing_snapshot) amount.value = String(result.pricing_snapshot.required_downpayment)
    }
  } catch (error) {
    context.value = null
    contextError.value = error.message || 'Unable to check payment information.'
  } finally {
    loading.value = false
  }
}

function selectProof(event) {
  paymentError.value = ''
  proof.value = null
  const file = event.target.files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png'].includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    event.target.value = ''
    paymentError.value = 'Choose a JPG or PNG receipt no larger than 5 MB.'
    return
  }
  proof.value = file
}

async function submitPayment() {
  if (submitting.value || loading.value) return
  paymentError.value = ''
  notice.value = ''
  if (!canSubmitPayment(context.value)) {
    paymentError.value = 'This booking is no longer eligible for payment submission.'
    await loadContext({ clear: false })
    return
  }
  const amountText = String(amount.value).trim()
  const refText = transactionReference.value.trim().replace(/\s+/g, '')
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amountText) ||
      Number(amountText) <= 0 || Number(amountText) > Number(context.value.rental_total)) {
    paymentError.value = 'Enter a positive amount no greater than the rental total, with at most two decimal places.'
    return
  }
  if (context.value.pricing_snapshot &&
      Number(amountText) !== Number(context.value.pricing_snapshot.required_downpayment)) {
    paymentError.value = 'The payment must equal the required downpayment.'
    return
  }
  if (!/^[A-Za-z0-9-]{3,100}$/.test(refText)) {
    paymentError.value = 'Enter a valid GCash transaction reference.'
    return
  }
  if (!proof.value) {
    paymentError.value = 'Choose a JPG or PNG payment receipt.'
    return
  }
  submitting.value = true
  try {
    await submitGcashPayment({
      reference: reference.value,
      passcode: passcode.value,
      amount: amountText,
      transactionReference: refText,
      proof: proof.value,
    })
    // Prevent a duplicate submission even if the status refresh fails.
    context.value = { ...context.value, payment_status: 'Submitted' }
    notice.value = 'Receipt submitted successfully. Please wait for administrator verification. Your booking remains Approved, not Confirmed, until the receipt has been verified. Check booking tracking again later.'
    amount.value = ''
    transactionReference.value = ''
    proof.value = null
    if (fileInput.value) fileInput.value.value = ''
    await loadContext({ clear: false })
  } catch (error) {
    const message = error.message || 'Unable to submit payment. Check its status before retrying.'
    await loadContext({ clear: false })
    paymentError.value = message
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
          <h1>GCash downpayment</h1>
          <p>Access your approved booking and submit your GCash payment receipt for manual review.</p>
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
              Check payment details
            </v-btn>
          </form>

          <v-alert v-if="contextError" type="error" variant="tonal" class="mt-4" role="alert">
            {{ contextError }}
          </v-alert>
          <v-alert v-if="notice" type="success" variant="tonal" class="mt-4">
            {{ notice }}
          </v-alert>
          <v-alert v-if="paymentError && !canPay" type="error" variant="tonal" class="mt-4" role="alert">
            {{ paymentError }}
          </v-alert>

          <template v-if="context">
            <section class="review-section mt-5">
              <h3>Booking and payment details</h3>
              <dl class="review-details">
                <div><dt>Reference</dt><dd>{{ context.booking_reference }}</dd></div>
                <div><dt>Vehicle</dt><dd>{{ context.vehicle_name }}</dd></div>
                <div><dt>Booking status</dt><dd>{{ context.booking_status }}</dd></div>
                <div><dt>Payment status</dt><dd><v-chip size="small" color="primary" variant="tonal">{{ context.payment_status || 'Not submitted' }}</v-chip></dd></div>
                <div v-if="!context.pricing_snapshot"><dt>Original daily rate</dt><dd>{{ context.rental_rate == null ? '—' : formatRate(context.rental_rate) }}</dd></div>
                <div><dt>Rental total</dt><dd>{{ context.rental_total == null ? '—' : formatRate(context.rental_total) }}</dd></div>
                <div><dt>Deadline</dt><dd>{{ paymentDeadlineLabel(context.payment_deadline) }}</dd></div>
              </dl>
            </section>

            <PriceBreakdown v-if="context.pricing_snapshot" :quote="context.pricing_snapshot" compact />
            <v-alert v-else type="info" variant="tonal" class="mt-4">
              This booking predates destination-based pricing.
            </v-alert>
            <v-alert v-if="unavailableReason" type="info" title="What happens next" variant="tonal" class="mt-4">
              {{ unavailableReason }}
            </v-alert>

            <template v-if="canPay">
              <section class="payment-instructions mt-5">
                <h2>GCash payment verification</h2>
                <v-alert type="warning" variant="tonal" class="mb-4">
                  Submit a fictional receipt only. Actual GCash transfers are not enabled. Do not send real money or upload real receipts.
                </v-alert>
                <ol class="payment-steps">
                  <li v-if="context.pricing_snapshot">For testing, use the required downpayment shown above.</li>
                  <li v-else>For this older booking, enter a fictional payment amount.</li>
                  <li>Enter a fictional transaction reference and upload a receipt image without personal details.</li>
                  <li v-if="context.pricing_snapshot">Wait for administrator verification. In a live rental, the remaining balance is due at pickup.</li>
                  <li v-else>Wait for administrator verification.</li>
                </ol>
              </section>

              <form class="booking-form payment-form" @submit.prevent="submitPayment">
                <h2>Submit payment proof</h2>
                <v-text-field
                  v-model="amount" label="Amount paid (₱)" type="number" variant="outlined"
                  min="0.01" step="0.01" :max="context.rental_total" required
                  :readonly="Boolean(context.pricing_snapshot)" :disabled="submitting || loading"
                />
                <v-text-field
                  v-model="transactionReference" label="GCash transaction reference" variant="outlined"
                  autocomplete="off" required :disabled="submitting || loading"
                />
                <div class="license-field booking-field-full">
                  <label for="payment-proof">Payment receipt image</label>
                  <input
                    id="payment-proof" ref="fileInput" class="license-input" type="file"
                    accept="image/jpeg,image/png" required :disabled="submitting || loading"
                    @change="selectProof"
                  />
                  <p class="license-help">JPG or PNG only, maximum 5 MB.</p>
                  <p v-if="proof" class="selected-file">{{ proof.name }}</p>
                </div>
                <v-alert v-if="paymentError" class="booking-field-full" type="error" variant="tonal" role="alert">{{ paymentError }}</v-alert>
                <v-btn
                  class="booking-submit" type="submit" color="primary" block
                  :loading="submitting" :disabled="submitting || loading"
                >
                  Submit GCash receipt
                </v-btn>
              </form>
            </template>
            <div class="booking-actions">
              <v-btn :to="{ name: 'track-booking' }" color="primary" variant="outlined" :disabled="submitting">Return to booking tracking</v-btn>
            </div>
          </template>
        </section>
      </div>
    </v-container>
  </v-main>
</template>

<style scoped>
.payment-instructions, .payment-form {
  border-top: 1px solid var(--color-border);
  padding-top: 20px;
  margin-top: 20px;
}

.payment-steps {
  margin: 18px 0 0;
  padding-left: 24px;
  font-size: .9rem;
  color: var(--color-muted);
  line-height: 1.8;
}
</style>
