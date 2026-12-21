<script setup>
import { nextTick, onMounted, ref } from 'vue'

const name = defineModel('name', { required: true })
const email = defineModel('email', { required: true })
const phone = defineModel('phone', { required: true })
const emit = defineEmits(['back', 'next'])
const heading = ref(null)
const fields = { name: ref(null), email: ref(null), phone: ref(null) }
const errors = ref({ name: '', email: '', phone: '' })

onMounted(() => heading.value?.focus())

async function continueToReview() {
  errors.value = {
    name: name.value.trim() ? '' : 'Enter your full name.',
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())
      ? ''
      : 'Enter a valid email address.',
    phone: phone.value.replace(/\D/g, '').length >= 7 ? '' : 'Enter a valid phone number.',
  }

  const firstError = Object.keys(errors.value).find((field) => errors.value[field])
  if (firstError) {
    await nextTick()
    const input = fields[firstError]
    input.value?.focus()
    return
  }

  emit('next')
}
</script>

<template>
  <form class="booking-form" novalidate @submit.prevent="continueToReview">
    <h2 ref="heading" tabindex="-1">Renter information</h2>
    <v-text-field
      :ref="fields.name"
      v-model="name"
      :error-messages="errors.name"
      autocomplete="name"
      aria-required="true"
      label="Full name"
      variant="outlined"
      @update:model-value="errors.name = ''"
    />
    <v-text-field
      :ref="fields.email"
      v-model="email"
      :error-messages="errors.email"
      autocomplete="email"
      aria-required="true"
      label="Email address"
      type="email"
      variant="outlined"
      @update:model-value="errors.email = ''"
    />
    <v-text-field
      :ref="fields.phone"
      v-model="phone"
      :error-messages="errors.phone"
      autocomplete="tel"
      aria-required="true"
      class="booking-field-full"
      label="Phone number"
      type="tel"
      variant="outlined"
      @update:model-value="errors.phone = ''"
    />
    <p class="privacy-note booking-field-full">
      After submission, upload your driver's license document for review. For this project preview, use test contact details only.
    </p>
    <div class="booking-actions booking-field-full">
      <v-btn variant="text" @click="emit('back')">Back</v-btn>
      <v-btn color="primary" type="submit">Review details</v-btn>
    </div>
  </form>
</template>
