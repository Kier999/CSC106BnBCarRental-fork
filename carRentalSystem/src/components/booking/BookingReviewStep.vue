<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PriceBreakdown from './PriceBreakdown.vue'
import BookingCredentials from './BookingCredentials.vue'
import { prepareLicenseNavigation } from '../../services/licenses'

const props = defineProps({
  sections: {
    type: Array,
    required: true,
  },
  quote: { type: Object, default: null },
  credentials: { type: Object, default: null },
  submitting: Boolean,
  credentialsSaved: Boolean,
  automaticCopyStatus: { type: String, default: '' },
  error: { type: String, default: '' },
})

const emit = defineEmits(['back', 'submit'])
const heading = ref(null)
const router = useRouter()

async function proceedToLicense() {
  if (!props.credentials) return
  prepareLicenseNavigation(props.credentials.booking_reference, props.credentials.booking_passcode)
  await router.push({ name: 'driver-license' })
}

onMounted(() => heading.value?.focus())

// The customer may have scrolled to the submit button at the end of the
// review. Return focus to the confirmation notice after a successful request.
watch(() => props.credentials, async (credentials) => {
  if (credentials) {
    await nextTick()
    heading.value?.focus()
  }
})
</script>

<template>
  <section aria-labelledby="finalization-heading">
    <h2 id="finalization-heading" ref="heading" tabindex="-1">Finalization</h2>
    <v-alert v-if="credentials" type="success" variant="tonal" title="Booking request received — Pending" class="my-4" role="status">
      Your request is pending, not confirmed. Upload your driver's license document first, then wait for administrator verification and booking approval.
    </v-alert>
    <p v-if="!credentials" class="review-intro">Review your details before sending the request.</p>

    <div v-if="!credentials" class="review-sections">
      <section v-for="section in sections" :key="section.title" class="review-section">
        <h3>{{ section.title }}</h3>
        <dl class="review-details">
          <div v-for="item in section.items" :key="item.label">
            <dt>{{ item.label }}</dt>
            <dd>{{ item.value }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <PriceBreakdown v-if="quote && !credentials" :quote="quote" />
    <template v-if="credentials">
      <BookingCredentials :reference="credentials.booking_reference" :passcode="credentials.booking_passcode" :automatic-copy-status="automaticCopyStatus" />
      <p v-if="credentialsSaved" class="privacy-note">
        Your codes are automatically saved in this browser tab. If you refresh or go back, open Track booking to recover them.
        Copy both codes somewhere safe before closing the tab. On a shared device, clear the saved codes in Track booking and clear your clipboard.
      </p>
      <p v-else class="privacy-note">Your browser could not save these codes. Copy both somewhere safe before leaving this page.</p>
      <div class="booking-actions flex-wrap">
        <v-btn color="primary" @click="proceedToLicense">Upload driver's license</v-btn>
        <v-btn :to="{ name: 'track-booking' }" color="primary" variant="outlined">Track booking status</v-btn>
        <v-btn to="/" variant="text">Back to home</v-btn>
      </div>
      <v-alert type="info" variant="tonal" title="What to do next" class="mb-4">
        Upload your license using the button above. After the administrator verifies it and approves your booking,
        return to Track booking with your saved reference and passcode. Submit the downpayment receipt within 48 hours of approval,
        then wait for verification. Your request is confirmed only after the administrator verifies the receipt.
      </v-alert>
      <PriceBreakdown v-if="quote" :quote="quote" />
    </template>
    <template v-else>
      <p class="privacy-note">After requesting a booking, upload the driver's license document and wait for approval. Then submit the downpayment receipt through Track booking. This is a project preview; do not use real IDs or send money.</p>
      <v-alert v-if="error" type="error" variant="tonal" class="my-4">{{ error }}</v-alert>
      <p class="mt-3 privacy-note">When your request succeeds, we will try to copy both booking codes to your clipboard. Keep them private.</p>
      <div class="booking-actions">
        <v-btn variant="text" :disabled="submitting" @click="emit('back')">Back</v-btn>
        <v-btn color="primary" :loading="submitting" :disabled="submitting || !quote" @click="emit('submit')">Request booking</v-btn>
      </div>
    </template>
  </section>
</template>
