<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { signInAdmin } from '../services/adminAuth'

const router = useRouter()

const email = ref('')
const password = ref('')
const message = ref('')
const loading = ref(false)

async function handleLogin() {
  if (loading.value) return

  message.value = ''
  loading.value = true

  try {
    await signInAdmin(email.value, password.value)

    password.value = ''

    await router.replace({
      name: 'admin-dashboard',
    })
  } catch (error) {
    message.value = error.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <v-main class="admin-page">
    <v-container class="admin-container">
      <header class="admin-topbar">
        <RouterLink class="admin-brand" to="/">
          <BrandLogo />
          <span class="admin-brand-suffix">ADMIN</span>
        </RouterLink>

        <RouterLink class="admin-topbar-link" to="/">
          Back to website
        </RouterLink>
      </header>

      <main class="login-layout">
        <section class="login-card">
          <p class="admin-eyebrow">
            ADMINISTRATOR ACCESS
          </p>

          <h1>Sign in</h1>

          <p class="login-description">
            Enter your administrator credentials.
          </p>

          <form
            class="login-form"
            @submit.prevent="handleLogin"
          >
            <v-text-field
              v-model="email"
              autocomplete="username"
              label="Email address"
              required
              type="email"
              variant="outlined"
            />

            <v-text-field
              v-model="password"
              autocomplete="current-password"
              label="Password"
              required
              type="password"
              variant="outlined"
            />

            <v-btn
              block
              color="primary"
              size="large"
              type="submit"
              :loading="loading"
              :disabled="loading"
            >
              Sign in
            </v-btn>
          </form>

          <v-alert
            v-if="message"
            type="error"
            variant="tonal"
            class="mt-4"
          >
            {{ message }}
          </v-alert>
        </section>
      </main>
    </v-container>
  </v-main>
</template>