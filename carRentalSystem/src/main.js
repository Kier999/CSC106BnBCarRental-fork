//import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import router from './router'

// Vuetify
import 'vuetify/styles'
import './assets/styles/tokens.css'
import './assets/styles/admin.css'
import './assets/styles/booking.css'
import { createVuetify } from 'vuetify'
// Register only the Vuetify components used by our screens.
import {
  VAlert,
  VApp,
  VBtn,
  VCard,
  VCardActions,
  VCardText,
  VCardTitle,
  VChip,
  VCombobox,
  VContainer,
  VDialog,
  VForm,
  VMain,
  VProgressLinear,
  VSelect,
  VSkeletonLoader,
  VSpacer,
  VSwitch,
  VTextField,
  VTextarea,
} from 'vuetify/components'
import * as directives from 'vuetify/directives'



const app = createApp(App)
const vuetify = createVuetify({
  components: {
  VAlert,
  VApp,
  VBtn,
  VCard,
  VCardActions,
  VCardText,
  VCardTitle,
  VChip,
  VCombobox,
  VContainer,
  VDialog,
  VForm,
  VMain,
  VProgressLinear,
  VSelect,
  VSkeletonLoader,
  VSpacer,
  VSwitch,
  VTextField,
  VTextarea,
  },
  directives,
  theme: {
    defaultTheme: 'light',
    themes: {
      light: {
        colors: {
          primary: '#bd1521',
        },
        variables: {
          'font-body': '"Montserrat", sans-serif',
          'font-heading': '"Montserrat", sans-serif',
        },
      },
    },
  },
})

app.use(router)
app.use(vuetify)

app.mount('#app')