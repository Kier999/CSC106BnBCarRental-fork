<script setup>
import { RouterLink } from 'vue-router'
import { computed, onMounted, ref } from 'vue'
import { listVehicles, formatRate } from '../services/rentals'
import { clientRates, destinations } from '../data/clientRates'
import { vehiclePhotos } from '../data/fleetPhotos'
import VehiclePhoto from '../components/fleet/VehiclePhoto.vue'

const logoUrl = import.meta.env.BASE_URL + 'brand/bnb-logo.webp'
const heroUrl = import.meta.env.BASE_URL + 'brand/featured-pickup.jpg'

const vehicles = ref([])
const loading = ref(true)
const error = ref('')
const search = ref('')
const vehicleType = ref('')
const sortOrder = ref('name')
const galleryOpen = ref(false)
const galleryName = ref('')
const galleryIndex = ref(0)
const galleryFailed = ref(false)
const gallery = computed(() => vehiclePhotos(galleryName.value))
function openGallery(name) {
  galleryName.value = name
  galleryIndex.value = 0
  galleryFailed.value = false
  galleryOpen.value = true
}
function changePhoto(step) {
  galleryFailed.value = false
  const count = gallery.value.files.length
  if (count) galleryIndex.value = (galleryIndex.value + step + count) % count
}

const vehicleTypes = computed(() =>
  [...new Set(vehicles.value.map((vehicle) => vehicle.type).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b)),
)

const visibleVehicles = computed(() => {
  const term = search.value.trim().toLowerCase()
  return vehicles.value
    .filter((vehicle) =>
      (!vehicleType.value || vehicle.type === vehicleType.value) &&
      (!term || String(vehicle.name ?? '').toLowerCase().includes(term)),
    )
    .sort((a, b) => {
      if (sortOrder.value === 'rate-asc') {
        return a.dailyRate - b.dailyRate || a.name.localeCompare(b.name)
      }
      if (sortOrder.value === 'rate-desc') {
        return b.dailyRate - a.dailyRate || a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })
})

function resetFilters() {
  search.value = ''
  vehicleType.value = ''
  sortOrder.value = 'name'
}

async function loadVehicles() {
  loading.value = true
  error.value = ''
  try {
    vehicles.value = await listVehicles()
  } catch (err) {
    error.value = err?.message || 'Unable to load vehicles.'
  } finally {
    loading.value = false
  }
}

onMounted(loadVehicles)
</script>

<template>
  <v-main class="landing-page">
    <v-container class="landing-container">
      <header class="topbar">
        <RouterLink class="brand" to="/" aria-label="BnB Car Rental System home">
          <img :src="logoUrl" class="brand-logo" alt="BnB Car Rental Services" width="220" height="88" />
        </RouterLink>
        <nav class="primary-nav" aria-label="Main navigation">
          <a class="nav-link" href="#fleet-heading">Vehicles</a>
          <a class="nav-link" href="#rates-heading">Rates</a>
          <a class="nav-link" href="#contact-heading">Contact</a>
          <RouterLink class="nav-link" :to="{ name: 'track-booking' }">Track booking</RouterLink>
          <v-btn class="nav-book" color="primary" variant="flat" :to="{ name: 'book-rental' }">
            Book a rental
          </v-btn>
        </nav>
      </header>

      <section class="hero" aria-labelledby="hero-heading">
        <div class="hero-copy">
          <h1 id="hero-heading">Drive with <span>confidence.</span></h1>
          <p class="intro">
            Rent a vehicle for your next trip from Butuan City. Explore the fleet, destination rates, and rental options.
          </p>
          <div class="actions">
            <v-btn class="action-button" color="primary" size="large" variant="flat"
              :to="{ name: 'book-rental' }">
              Book a rental
            </v-btn>
            <v-btn class="action-button" color="white" size="large" variant="outlined"
              :to="{ name: 'track-booking' }">
              Track my booking
            </v-btn>
          </div>
          <p class="trust-note">Already booked? Keep your booking reference and passcode handy.</p>
        </div>

        <figure class="vehicle-card">
          <img :src="heroUrl" alt="Black Mitsubishi pickup from the client-supplied fleet photos"
            width="2048" height="1536" fetchpriority="high" />
        </figure>
      </section>

      <section class="fleet-section" aria-labelledby="fleet-heading">
        <div class="section-heading">
          <div>
            <h2 id="fleet-heading">Demo vehicle listings</h2>
            <p class="fleet-note">Explore client-listed models using one demo unit per model. Photos are examples, and actual stock is not yet confirmed. Filter the fleet or check rental dates.</p>
          </div>
          <v-btn color="primary" variant="text" :to="{ name: 'book-rental' }">
            Check rental dates
          </v-btn>
        </div>
        <div v-if="loading" class="loading-grid" role="status" aria-live="polite">
          <p class="visually-hidden">Loading vehicles…</p>
          <div v-for="n in 4" :key="n" class="vehicle-placeholder">
            <v-skeleton-loader type="heading, paragraph, button" />
          </div>
        </div>
        <v-alert v-else-if="error" type="error" variant="tonal" role="alert">
          Unable to load vehicles. Please try again.
          <v-btn class="ml-2" variant="text" size="small" @click="loadVehicles">Retry</v-btn>
        </v-alert>
        <div v-else-if="!vehicles.length" class="empty-state">
          <h3>No active vehicles found</h3>
          <p>Please check again later.</p>
          <v-btn color="primary" variant="outlined" @click="loadVehicles">Refresh vehicles</v-btn>
        </div>
        <div v-else>
          <div class="fleet-controls" role="group" aria-label="Filter and sort vehicles">
            <label class="fleet-field">
              <span>Search vehicles</span>
              <input v-model="search" type="search" placeholder="Vehicle name" />
            </label>
            <label class="fleet-field">
              <span>Vehicle type</span>
              <select v-model="vehicleType">
                <option value="">All types</option>
                <option v-for="type in vehicleTypes" :key="type" :value="type">{{ type }}</option>
              </select>
            </label>
            <label class="fleet-field">
              <span>Sort by</span>
              <select v-model="sortOrder">
                <option value="name">Name (A–Z)</option>
                <option value="rate-asc">Base rate: low to high</option>
                <option value="rate-desc">Base rate: high to low</option>
              </select>
            </label>
          </div>
          <div class="fleet-results">
            <p role="status" aria-live="polite">
              {{ visibleVehicles.length }} of {{ vehicles.length }} vehicles
            </p>
            <button
              v-if="search || vehicleType || sortOrder !== 'name'"
              type="button"
              class="clear-filters"
              @click="resetFilters"
            >Clear filters</button>
          </div>
          <div v-if="!visibleVehicles.length" class="empty-state">
            <h3>No matching vehicles</h3>
            <p>Try another name or vehicle type.</p>
            <v-btn color="primary" variant="outlined" @click="resetFilters">Show all vehicles</v-btn>
          </div>
          <div v-else class="fleet-grid">
            <article v-for="vehicle in visibleVehicles" :key="vehicle.id" class="fleet-card">
              <VehiclePhoto :name="vehicle.name" />
              <div class="fleet-card-body">
                <span v-if="vehicle.type" class="vehicle-type">{{ vehicle.type }}</span>
                <h3>{{ vehicle.name }}</h3>
                <p v-if="vehicle.description" class="vehicle-description">{{ vehicle.description }}</p>
                <p v-else class="vehicle-description">Check rental dates for availability.</p>
                <button v-if="vehiclePhotos(vehicle.name).files.length" type="button" class="photo-link"
                  :aria-label="'View example photos of ' + vehicle.name" @click="openGallery(vehicle.name)">
                  View {{ vehiclePhotos(vehicle.name).files.length }} photo{{ vehiclePhotos(vehicle.name).files.length === 1 ? '' : 's' }}
                </button>
              </div>
              <div class="fleet-card-bottom">
                <p class="fleet-rate">{{ formatRate(vehicle.dailyRate) }} <span>/ city-drive day*</span></p>
                <v-btn color="primary" variant="outlined" block :to="{ name: 'book-rental', query: { vehicle: String(vehicle.id) } }"
                  :aria-label="'Check rental dates for ' + vehicle.name">
                  Check availability
                </v-btn>
              </div>
            </article>
          </div>
        </div>
        <p class="fleet-note">*City-drive base rates apply to the updated demo fleet. Select your daily destinations in booking for the complete price, including discounts, carwash and downpayment.</p>
      </section>

      <v-dialog v-model="galleryOpen" max-width="820" aria-label="Vehicle photo gallery">
        <v-card class="gallery-dialog">
          <v-card-title>{{ galleryName }} · example photos</v-card-title>
          <v-card-text>
            <p v-if="gallery.reference" class="gallery-reference">{{ gallery.reference }}</p>
            <img v-if="gallery.files.length && !galleryFailed" class="gallery-image" :src="gallery.files[galleryIndex]"
              :alt="gallery.reference || galleryName + ' example photo ' + (galleryIndex + 1)" @error="galleryFailed = true" />
            <p v-else role="status" class="gallery-empty">This photo could not be loaded.</p>
            <div v-if="gallery.files.length > 1" class="gallery-controls">
              <v-btn variant="outlined" color="primary" @click="changePhoto(-1)">Previous</v-btn>
              <span aria-live="polite">{{ galleryIndex + 1 }} of {{ gallery.files.length }}</span>
              <v-btn variant="outlined" color="primary" @click="changePhoto(1)">Next</v-btn>
            </div>
          </v-card-text>
          <v-card-actions><v-spacer /><v-btn color="primary" @click="galleryOpen = false">Close</v-btn></v-card-actions>
        </v-card>
      </v-dialog>

      <section class="rate-section" aria-labelledby="rates-heading">
        <div class="section-heading">
          <div>
            <h2 id="rates-heading">Rental rates by destination</h2>
            <p class="fleet-note">Client-provided rates in Philippine pesos. Each rental day is priced by its destination. If several destinations are visited in one rental day, the highest applicable rate is used for that day.</p>
          </div>
        </div>
        <div class="rate-grid">
          <article v-for="category in clientRates" :key="category.category" class="rate-card">
            <div class="rate-card-heading">
              <h3>{{ category.category }}</h3>
              <span v-if="category.seats">{{ category.seats }}</span>
              <p>{{ category.models }}</p>
            </div>
            <dl class="rate-detail">
              <div v-for="(destination, index) in destinations" :key="destination">
                <dt>{{ destination }}</dt><dd>{{ formatRate(category.rates[index]) }} / day</dd>
              </div>
              <div class="rate-extra"><dt>Carwash fee</dt><dd>{{ category.wash === null ? 'To confirm' : formatRate(category.wash) + ' / rental' }}</dd></div>
              <div><dt>Downpayment</dt><dd>{{ formatRate(category.downpayment) }}</dd></div>
            </dl>
            <p v-if="category.discount" class="rate-discount">Save {{ formatRate(category.discount) }} per day when renting for 2 days or more.</p>
            <p v-else class="rate-discount rate-discount-none">No multi-day discount.</p>
          </article>
        </div>
      </section>

      <section class="how-section" aria-labelledby="how-heading">
        <h2 id="how-heading">How renting works</h2>
        <ol class="how-grid">
          <li>
            <h3>1. Request your rental</h3>
            <p>Choose your dates and vehicle, submit your details, and save your booking credentials.</p>
          </li>
          <li>
            <h3>2. Verify your license</h3>
            <p>Use booking tracking to submit your license for administrator review before approval.</p>
          </li>
          <li>
            <h3>3. Confirm your booking</h3>
            <p>Once approved, submit your GCash downpayment proof within the payment deadline. Wait for manual verification.</p>
          </li>
        </ol>
      </section>

      <section class="contact-section" aria-labelledby="contact-heading">
        <div>
          <h2 id="contact-heading">Contact BnB Car Rental Services</h2>
          <p>Laurente Bldg., J.C. Aquino Ave., New Society Village, Butuan City</p>
          <a class="contact-link" href="https://maps.app.goo.gl/iJpnux11b8W3fv3s6?g_st=ic" target="_blank" rel="noopener noreferrer">Get directions on Google Maps ↗</a>
        </div>
        <div class="contact-actions">
          <a class="contact-phone" href="tel:+639153343379"><span>Globe</span> 0915 334 3379</a>
          <a class="contact-phone" href="tel:+639639697172"><span>TNT</span> 0963 969 7172</a>
          <a class="contact-link" href="https://www.facebook.com/share/1Cg6M5CN3u/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer">Visit our Facebook page ↗</a>
        </div>
      </section>

      <footer class="site-footer">
        <span class="footer-brand">BnB Car Rental Services · Academic demo</span>
        <nav aria-label="Footer navigation">
          <RouterLink class="nav-link" :to="{ name: 'track-booking' }">Track booking</RouterLink>
          <RouterLink class="nav-link" :to="{ name: 'admin-login' }">Admin login</RouterLink>
        </nav>
      </footer>
    </v-container>
  </v-main>
</template>

<style scoped>
.landing-page {
  min-height: 100vh;
  background: radial-gradient(ellipse at 82% 12%, rgba(189, 21, 33, 0.055), transparent 36%), var(--color-background);
  color: var(--color-text);
}
.landing-container {
  width: 100%;
  max-width: 1180px;
  padding: 24px 32px 0;
}
.topbar {
  display: flex;
  min-height: 64px;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 16px 24px;
  border-bottom: 1px solid var(--color-border);
  padding-bottom: 16px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--color-text);
  font-size: 0.92rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  text-decoration: none;
}
.brand-logo {
  width: 214px;
  height: 86px;
  object-fit: cover;
  object-position: center 51%;
  border-radius: 6px;
  background: #fff;
}
.primary-nav,
.site-footer nav {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 20px;
}
.nav-link {
  color: var(--color-muted);
  text-decoration: none;
  font-size: 0.9rem;
  font-weight: 650;
  line-height: 1.5;
}
.nav-link:hover {
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.nav-link:focus-visible,
.brand:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 5px;
  border-radius: 2px;
}
.nav-book,
.action-button,
.fleet-card :deep(.v-btn),
.section-heading :deep(.v-btn) {
  border-radius: 10px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
}
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  align-items: center;
  gap: clamp(28px, 5vw, 70px);
  min-height: 0;
  padding: clamp(32px, 5vw, 64px);
  margin: 24px 0 54px;
  border-radius: 22px;
  background: linear-gradient(125deg, #18181b, #29292d);
  color: #fff;
}
.hero-copy {
  min-width: 0;
  max-width: 540px;
}
h1 {
  margin: 0 0 22px;
  font-size: clamp(2.6rem, 5vw, 4.5rem);
  font-weight: 750;
  letter-spacing: -0.06em;
  line-height: 1.07;
}
h1 span { color: #ff6770; }
.intro {
  max-width: 460px;
  margin: 0;
  color: #e4e1e1;
  font-size: clamp(1rem, 1.7vw, 1.1rem);
  line-height: 1.75;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 28px;
}
.action-button { min-height: 48px; padding-inline: 20px; }
.trust-note {
  margin: 20px 0 0;
  color: #cbc8c9;
  font-size: 0.86rem;
  line-height: 1.6;
}
.vehicle-card {
  position: relative;
  display: flex;
  overflow: hidden;
  margin: 0;
  min-width: 0;
  min-height: 310px;
  border-radius: 14px;
  background: #303033;
  box-shadow: 0 20px 40px rgba(0,0,0,.24);
}
.vehicle-card > img {
  display: block;
  width: 100%;
  height: auto;
  object-fit: cover;
  object-position: center;
  aspect-ratio: 4 / 3;
}
.fleet-section { padding: 0 0 52px; }
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 24px;
}
.section-heading h2,
.how-section > h2 {
  font-size: clamp(1.5rem, 3vw, 2rem);
  line-height: 1.2;
  font-weight: 750;
  letter-spacing: -0.035em;
}
.fleet-note {
  margin-top: 8px;
  color: var(--color-muted);
  line-height: 1.6;
  font-size: 0.95rem;
}
.fleet-grid,
.loading-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  align-items: stretch;
}
.fleet-controls {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr));
  align-items: end;
  gap: 16px;
  padding: 20px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 16px;
}
.fleet-field { display: flex; min-width: 0; flex-direction: column; gap: 7px; }
.fleet-field > span { font-size: 0.82rem; color: var(--color-text); font-weight: 700; }
.fleet-field > input,
.fleet-field > select {
  box-sizing: border-box;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid #c4c2c2;
  background: var(--color-surface);
  color: var(--color-text);
  font: inherit;
  font-size: 0.9rem;
  border-radius: 9px;
}
.fleet-field > select { appearance: auto; cursor: pointer; }
.fleet-field > input:focus-visible,
.fleet-field > select:focus-visible,
.clear-filters:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.fleet-results {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 52px;
  color: var(--color-muted);
  font-size: 0.84rem;
}
.fleet-results p { margin: 0; }
.clear-filters {
  min-height: 40px;
  padding: 4px 8px;
  border-radius: 5px;
  color: var(--color-primary);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.fleet-card,
.vehicle-placeholder,
.empty-state {
  min-width: 0;
  border: 1px solid var(--color-border);
  border-radius: 16px;
  background: var(--color-surface);
  overflow: hidden;
}
.fleet-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  box-shadow: 0 4px 16px rgba(26,26,31,0.04);
  transition: box-shadow 160ms ease, border-color 160ms ease;
}
.fleet-card:hover { border-color: var(--color-primary); box-shadow: 0 6px 22px rgba(26,26,31,0.09); }
.fleet-card-body { flex: 1; min-width: 0; padding: 19px 18px 14px; }
.vehicle-type {
  display: inline-block;
  padding: 4px 10px;
  border-radius: 6px;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 0.8rem;
  line-height: 1.4;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.fleet-card h3 {
  margin: 12px 0 8px;
  font-size: 1.25rem;
  letter-spacing: -0.025em;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.vehicle-description {
  color: var(--color-muted);
  font-size: 0.92rem;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
.fleet-card-bottom {
  border-top: 1px solid var(--color-border);
  margin: 0 18px;
  padding: 16px 0 18px;
}
.photo-link { display: block; min-height: 40px; color: var(--color-primary); font-size: .83rem; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; text-align:left; }
.photo-link:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
.gallery-image { display: block; width: 100%; max-height: 56vh; object-fit: contain; background: #f2f1ef; border-radius: 8px; }
.gallery-reference, .gallery-empty { padding: 12px; color: var(--color-muted); font-size: .9rem; }
.gallery-controls { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.fleet-rate {
  margin: 0 0 16px;
  color: var(--color-text);
  font-size: 1.35rem;
  font-weight: 750;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.fleet-rate span { color: var(--color-muted); font-size: 0.85rem; font-weight: 500; }
.fleet-card :deep(.v-btn) { min-height: 42px; }
.empty-state { text-align: center; padding: 36px 20px; }
.empty-state p { color: var(--color-muted); margin: 10px 0 18px; }
.rate-section { padding: 32px 0 46px; border-top: 1px solid var(--color-border); }
.rate-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:18px; }
.rate-card { display:flex; flex-direction:column; min-width:0; border:1px solid var(--color-border); background:var(--color-surface); border-radius:14px; padding:20px; }
.rate-card-heading { min-height:104px; }
.rate-card-heading h3 { font-size:1.2rem; font-weight:800; }
.rate-card-heading span { color:var(--color-primary); font-weight:700; font-size:.85rem; }
.rate-card-heading p { color:var(--color-muted); font-size:.83rem; line-height:1.5; margin:8px 0; }
.rate-detail { margin:0; }
.rate-detail > div { display:flex; justify-content:space-between; align-items:baseline; gap:8px; border-bottom:1px solid var(--color-border); padding:9px 0; font-size:.82rem; }
.rate-detail dt { color:var(--color-muted); min-width:0; }
.rate-detail dd { font-weight:750; text-align:right; white-space:nowrap; }
.rate-detail .rate-extra { border-top:1px solid var(--color-border); margin-top:8px; }
.rate-discount { margin:16px 0 0; background:var(--color-primary-soft); color:var(--color-primary); padding:9px 10px; border-radius:6px; font-size:.8rem; font-weight:650; line-height:1.5; }
.rate-discount-none { background:var(--color-background); color:var(--color-muted); }
.contact-section { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); gap:26px; background:#202023; color:#fff; padding:32px; border-radius:14px; margin:0 0 32px; }
.contact-section h2 { font-size:clamp(1.25rem,3vw,1.65rem); font-weight:750; line-height:1.3; }
.contact-section p { margin:10px 0 18px; color:#e0dede; line-height:1.6; }
.contact-actions { display:flex; flex-direction:column; align-items:flex-start; justify-content:center; gap:10px; min-width:0; }
.contact-link { color:#ffb5b8; text-decoration:underline; text-underline-offset:3px; font-size:.9rem; font-weight:650; }
.contact-phone { color:#fff; text-decoration:none; font-weight:700; line-height:1.5; }
.contact-phone span { display:inline-block; color:#ffb5b8; width:60px; font-size:.84rem; }
.contact-phone:hover,.contact-link:hover { text-decoration:underline; }
.contact-section a:focus-visible { outline:2px solid #fff; outline-offset:4px; }
.how-section { padding: 32px 0 48px; border-top: 1px solid var(--color-border); }
.how-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px 36px;
  padding: 0;
  margin: 22px 0 0;
  list-style: none;
}
.how-grid h3 { font-size: 1rem; font-weight: 750; line-height: 1.45; }
.how-grid p { margin: 7px 0 0; color: var(--color-muted); font-size: 0.92rem; line-height: 1.65; }
.site-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px 24px;
  padding: 24px 0 32px;
  border-top: 1px solid var(--color-border);
}
.footer-brand { color: var(--color-text); font-size: 0.86rem; font-weight: 750; }
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 1060px) {
  .fleet-grid, .loading-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 960px) {
  .rate-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
@media (max-width: 760px) {
  .landing-container { padding: 18px 22px 0; }
  .topbar { align-items: flex-start; }
  .primary-nav { width: 100%; gap: 10px 16px; }
  .primary-nav .nav-book { margin-left: auto; }
  .hero { grid-template-columns: 1fr; gap: 28px; padding: 32px; margin-bottom: 36px; }
  .hero-copy { max-width: 100%; }
  .vehicle-card { min-height: 0; }
  .contact-section { grid-template-columns:1fr; padding:24px; }
  .fleet-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fleet-field:first-child { grid-column: 1 / -1; }
  .fleet-section { padding-bottom: 36px; }
  .how-section { padding: 28px 0 36px; }
  .how-grid { grid-template-columns: 1fr; gap: 20px; }
}
@media (max-width: 520px) {
  .landing-container { padding-inline: 18px; }
  .nav-link { font-size: 0.84rem; }
  .primary-nav { gap: 8px 12px; }
  .primary-nav .nav-book { display: none; }
  .hero { padding:24px; margin-top:18px; }
  .brand-logo { width:190px; height:78px; }
  .rate-grid { grid-template-columns:1fr; }
  .rate-card-heading { min-height:0; }
  h1 { font-size: clamp(2.35rem, 10vw, 3.3rem); }
  .actions { flex-direction: column; gap: 10px; }
  .action-button { width: 100%; }
  .vehicle-card { min-height: 0; }
  .fleet-grid, .loading-grid { grid-template-columns: 1fr; gap: 14px; }
  .fleet-controls { grid-template-columns: 1fr; gap: 12px; padding: 16px; }
  .fleet-field > input, .fleet-field > select { font-size: 1rem; }
  .fleet-card { padding: 0; }
  .section-heading { align-items: flex-start; }
  .site-footer { align-items: flex-start; flex-direction: column; }
}
@media (prefers-reduced-motion: reduce) {
  .fleet-card { transition: none; }
}
</style>
