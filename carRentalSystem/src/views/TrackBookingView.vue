<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import PriceBreakdown from '../components/booking/PriceBreakdown.vue'
import BookingCredentials from '../components/booking/BookingCredentials.vue'
import { readSavedBooking, saveBookingCredentials, forgetSavedBooking } from '../services/bookingCredentials'
import { trackBooking, formatDate, formatRate } from '../services/rentals'
import { formatBookingTimestamp } from '../data/bookingTime'
import { canSubmitPayment, getPaymentContext, preparePaymentNavigation } from '../services/payments'
import { canSubmitLicense, getDriverLicenseContext, prepareLicenseNavigation } from '../services/licenses'

const router = useRouter()

const savedBooking = ref(readSavedBooking())
const showSavedCodes = ref(false)
const storageNotice = ref('')
const reference = ref(savedBooking.value?.reference ?? '')
const passcode = ref(savedBooking.value?.passcode ?? '')
const loading = ref(false)
const result = ref(null)
const payment = ref(null)
const license = ref(null)
const licenseError = ref('')
const canUploadLicense = computed(() => canSubmitLicense(license.value))
const paymentError = ref('')
const canPay = computed(() => canSubmitPayment(payment.value))
const error = ref('')
const nextStep = computed(() => {
  if (!result.value || loading.value) return null
  const status = payment.value?.booking_status ?? result.value.booking_status
  const documentStatus = license.value?.verification_status
  const paymentStatus = payment.value?.payment_status

  if (status === 'Confirmed') return {
    type: 'success', title: 'Booking confirmed',
    text: 'Your request and downpayment receipt have been verified. Contact BnB directly to arrange a real rental.',
  }
  if (status === 'Rejected') return {
    type: 'error', title: 'Booking not approved',
    text: 'The administrator rejected this request. Contact BnB if you need clarification or want to make a new request.',
  }
  if (status === 'Expired') return {
    type: 'warning', title: 'Payment deadline expired',
    text: 'This booking is no longer eligible for payment submission. Contact BnB or make a new request.',
  }
  if (status === 'Pending') {
    if (licenseError.value || !license.value) return {
      type: 'warning', title: 'Booking awaiting review',
      text: 'Your booking is not confirmed. Check the booking again to retrieve the license status. Do not submit payment before approval.',
    }
    if (documentStatus === 'Verified') return {
      type: 'info', title: 'License verified — wait for booking approval',
      text: 'The administrator has verified your license. Wait for the booking status to become Approved before proceeding to payment. Check this page again later.',
    }
    if (documentStatus === 'Submitted') return {
      type: 'info', title: 'Waiting for license verification',
      text: 'The administrator must verify your license and approve the booking. You do not need to upload it again. Check this page later. Do not submit payment yet.',
    }
    return {
      type: 'warning', title: documentStatus === 'Rejected' ? 'License review unsuccessful' : 'Driver’s license required',
      text: documentStatus === 'Rejected'
        ? 'Resubmit the license document for administrator review. Your booking is still pending.'
        : 'Upload your driver’s license document below so the administrator can review your request. Your booking is still pending.',
    }
  }
  if (status === 'Approved') {
    if (paymentStatus === 'Submitted') return {
      type: 'info', title: 'Waiting for downpayment verification',
      text: 'Your receipt is awaiting administrator review. Do not submit another receipt. Check this page later for the Confirmed status.',
    }
    if (canPay.value) return {
      type: 'success', title: paymentStatus === 'Rejected' ? 'Booking approved — receipt needs resubmission' : 'Booking approved — downpayment required',
      text: 'Use Proceed to Payment below to submit the downpayment receipt within the displayed deadline. Your booking is confirmed only after the administrator verifies it. Do not send real money.',
    }
    return {
      type: 'warning', title: 'Booking approved — payment not yet available',
      text: 'Check this page again if the payment option is unavailable. No actual payment is required here.',
    }
  }
  return {
    type: 'info', title: 'Check your booking status',
    text: 'Review the current status below. Contact BnB if you need clarification.',
  }
})

function clearResult() {
  result.value = null
  payment.value = null
  license.value = null
  licenseError.value = ''
  paymentError.value = ''
  error.value = ''
}

function useSavedCodes() {
  if (!savedBooking.value) return
  reference.value = savedBooking.value.reference
  passcode.value = savedBooking.value.passcode
  clearResult()
}

function clearSavedCodes() {
  if (!forgetSavedBooking()) {
    storageNotice.value = 'Could not remove saved codes. Close the browser tab to end this session.'
    return
  }
  savedBooking.value = null
  showSavedCodes.value = false
  reference.value = ''
  passcode.value = ''
  clearResult()
  storageNotice.value = 'Saved codes cleared from this tab.'
}

async function findBooking() {
  if (loading.value) return
  clearResult()
  if (!reference.value.trim() || !passcode.value.trim()) {
    error.value = 'Enter both your booking reference and passcode.'
    return
  }
  loading.value = true
  try {
    result.value = await trackBooking(reference.value, passcode.value)
    if (!result.value) {
      error.value = 'Booking not found. Check your reference and passcode.'
      return
    }
    if (saveBookingCredentials(reference.value, passcode.value)) {
      savedBooking.value = readSavedBooking()
      showSavedCodes.value = false
      storageNotice.value = ''
    }
    try {
      payment.value = await getPaymentContext(reference.value, passcode.value)
      if (!payment.value) paymentError.value = 'Payment details could not be retrieved.'
    } catch {
      // Keep the original booking tracking result accessible if payment lookup fails.
      paymentError.value = 'Unable to retrieve payment details. Try checking your booking again.'
    }
    try {
      license.value = await getDriverLicenseContext(reference.value, passcode.value)
      if (!license.value) licenseError.value = 'License status could not be retrieved.'
    } catch {
      licenseError.value = 'Unable to retrieve license status. Try checking your booking again.'
    }
  } catch (err) {
    error.value = err.message || 'Unable to check booking status.'
  } finally {
    loading.value = false
  }
}

async function proceedToLicense() {
  if (!canSubmitLicense(license.value)) {
    licenseError.value = 'This booking is not eligible for another license upload.'
    return
  }
  prepareLicenseNavigation(reference.value, passcode.value)
  await router.push({ name: 'driver-license' })
}

async function proceedToPayment() {
  if (!canSubmitPayment(payment.value)) {
    paymentError.value = 'This booking is not currently eligible for payment.'
    return
  }
  preparePaymentNavigation(reference.value, passcode.value)
  await router.push({ name: 'payment' })
}

function formatDeadline(value) {
  return value ? new Date(value).toLocaleString('en-PH', { timeZone: 'Asia/Manila' }) + ' (PHT)' : '—'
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
          <h1>Check your booking</h1>
          <p>Use the booking reference and passcode you received when submitting your request.</p>
        </div>
        <section class="booking-panel">
          <v-alert v-if="savedBooking" type="success" variant="tonal" class="mb-4" title="Booking codes saved in this tab">
            Your most recent codes are ready to use. Copy them before closing the tab.
            <div class="booking-actions">
              <v-btn color="primary" variant="flat" :disabled="loading" @click="useSavedCodes">Use saved codes</v-btn>
              <v-btn color="primary" variant="outlined" :disabled="loading" @click="showSavedCodes = !showSavedCodes">
                {{ showSavedCodes ? 'Hide saved codes' : 'Show saved codes' }}
              </v-btn>
              <v-btn variant="text" :disabled="loading" @click="clearSavedCodes">Clear saved codes</v-btn>
            </div>
          </v-alert>
          <BookingCredentials v-if="savedBooking && showSavedCodes" :reference="savedBooking.reference" :passcode="savedBooking.passcode" />
          <p v-if="storageNotice" class="mb-4 privacy-note" role="status">{{ storageNotice }}</p>
          <form class="booking-form" @submit.prevent="findBooking">
            <v-text-field
              v-model="reference"
              class="booking-field-full"
              label="Booking reference"
              placeholder="BNB-XXXXXXXXXXXXXXXX"
              variant="outlined"
              autocomplete="off"
              :disabled="loading"
              @update:model-value="clearResult"
            />
            <v-text-field
              v-model="passcode"
              class="booking-field-full"
              label="Passcode"
              type="password"
              variant="outlined"
              autocomplete="off"
              :disabled="loading"
              @update:model-value="clearResult"
            />
            <v-btn class="booking-submit" color="primary" block type="submit" :loading="loading" :disabled="loading">
              Check booking
            </v-btn>
          </form>
          <v-alert v-if="error" type="error" variant="tonal" class="mt-4" role="alert">
            {{ error }}
          </v-alert>
          <section v-if="result" class="review-section mt-5" aria-live="polite">
            <h3>Booking details</h3>
            <v-alert v-if="nextStep" :type="nextStep.type" :title="nextStep.title" variant="tonal" class="mt-3 mb-4">
              {{ nextStep.text }}
            </v-alert>
            <v-alert v-if="licenseError" type="error" variant="tonal" class="mt-4">{{ licenseError }}</v-alert>
            <div v-if="canUploadLicense" class="booking-actions">
              <v-btn color="primary" size="large" :disabled="loading" @click="proceedToLicense">
                {{ license.verification_status === 'Rejected' ? 'Resubmit driver license' : 'Upload driver license' }}
              </v-btn>
            </div>
            <v-alert v-if="paymentError" type="error" variant="tonal" class="mt-4">{{ paymentError }}</v-alert>
            <p v-if="payment?.booking_status === 'Approved' && payment.rental_total == null" class="privacy-note mt-4">
              No saved rental price is available. Ask the administrator before paying.
            </p>
            <div v-if="canPay" class="booking-actions">
              <v-btn color="primary" size="large" :disabled="loading" @click="proceedToPayment">
                Proceed to Payment
              </v-btn>
            </div>
            <div class="booking-actions">
              <v-btn color="primary" variant="outlined" :loading="loading" :disabled="loading" @click="findBooking">
                Refresh booking status
              </v-btn>
            </div>

            <dl class="review-details">
              <div><dt>Reference</dt><dd>{{ result.booking_reference }}</dd></div>
              <div><dt>Requested on</dt><dd>{{ formatBookingTimestamp(result.created_at) }}</dd></div>
              <div><dt>Vehicle</dt><dd>{{ result.vehicle_name }}</dd></div>
              <div><dt>Pickup</dt><dd>{{ formatDate(result.start_date) }}</dd></div>
              <div><dt>Return</dt><dd>{{ formatDate(result.end_date) }}</dd></div>
              <div><dt>Status</dt><dd><v-chip size="small" color="primary" variant="tonal">{{ payment?.booking_status ?? result.booking_status }}</v-chip></dd></div>
              <div v-if="result.payment_deadline"><dt>Payment deadline</dt><dd>{{ formatDeadline(result.payment_deadline) }}</dd></div>
              <div v-if="license"><dt>License status</dt><dd><v-chip size="small" color="primary" variant="tonal">{{ license.verification_status || 'Not submitted' }}</v-chip></dd></div>
              <template v-if="payment">
                <div><dt>Payment status</dt><dd><v-chip size="small" color="primary" variant="tonal">{{ payment.payment_status || 'Not submitted' }}</v-chip></dd></div>
                <div v-if="payment.rental_total != null"><dt>Rental total</dt><dd>{{ formatRate(payment.rental_total) }}</dd></div>
              </template>
            </dl>
            <PriceBreakdown v-if="payment?.pricing_snapshot" :quote="payment.pricing_snapshot" compact />
            <v-alert v-if="payment && !payment.pricing_snapshot" type="info" variant="tonal" class="mt-4">
              This older booking retains its original saved rental rate.
            </v-alert>
          </section>
        </section>
      </div>
    </v-container>
  </v-main>
</template>
