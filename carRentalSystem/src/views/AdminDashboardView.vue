<script setup>
import BrandLogo from '../components/brand/BrandLogo.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { signOutAdmin } from '../services/adminAuth'
import { requireSupabase } from '../supabase'
import PriceBreakdown from '../components/booking/PriceBreakdown.vue'
import AdminRecordFilters from '../components/fleet/AdminRecordFilters.vue'
import { formatDate, formatRate } from '../services/rentals'
import { formatBookingTimestamp } from '../data/bookingTime'
import { deleteTerminalBookings, listQueuedProofs, cleanQueuedProofs } from '../services/bookingDeletion'

const router = useRouter()
const signingOut = ref(false)
const logoutError = ref('')

async function handleLogout() {
  if (signingOut.value || deleteBusy.value) return
  signingOut.value = true
  logoutError.value = ''
  closeReceipt()
  closeLicense()
  try {
    await signOutAdmin()
    await router.replace({ name: 'admin-login' })
  } catch (error) {
    logoutError.value = error.message || 'Unable to sign out. Please try again.'
  } finally {
    signingOut.value = false
  }
}

const sections = [
  { id: 'bookings', label: 'Booking requests' },
  { id: 'fleet', label: 'Vehicles & pricing' },
  { id: 'payments', label: 'Payments' },
  { id: 'licenses', label: "Driver's licenses" },
]

const activeSection = ref('bookings')
const vehicles = ref([])
const loadingVehicles = ref(false)
const savingVehicle = ref(false)
const vehicleError = ref('')
const vehicleNotice = ref('')
const bookings = ref([])
const loadingBookings = ref(false)
const reviewingId = ref(null)
const bookingError = ref('')
const bookingNotice = ref('')
const selectedDeleteIds = ref([])
const deletingBookings = ref(false)
const cleanupRunning = ref(false)
const cleanupPending = ref(0)
const cleanupWarning = ref('')
const deleteBusy = computed(() => deletingBookings.value || cleanupRunning.value)
const payments = ref([])
const loadingPayments = ref(false)
const reviewingPaymentId = ref(null)
const paymentError = ref('')
const paymentNotice = ref('')
const pendingPayments = computed(
  () => payments.value.filter((payment) => payment.status === 'Submitted').length,
)

const receiptDialog = ref(false)
const receiptLoading = ref(false)
const selectedPayment = ref(null)
const receiptUrl = ref('')
const receiptError = ref('')
let receiptRequest = 0

const licenses = ref([])
const loadingLicenses = ref(false)
const licenseListError = ref('')
const licenseNotice = ref('')
const reviewingLicenseId = ref(null)
const licenseDialog = ref(false)
const licenseLoading = ref(false)
const selectedLicense = ref(null)
const licenseUrl = ref('')
const licenseImageError = ref('')
let licenseRequest = 0

// Filter the already-authorized records locally. Review actions still use original IDs.
const bookingSearch = ref('')
const bookingFilter = ref('')
const fleetSearch = ref('')
const fleetFilter = ref('')
const paymentSearch = ref('')
const paymentFilter = ref('')
const licenseSearch = ref('')
const licenseFilter = ref('')

function matchesSearch(search, ...fields) {
  const haystack = fields.map(value => String(value ?? '').toLowerCase()).join(' ')
  return search.trim().toLowerCase().split(/\s+/).every(term => haystack.includes(term))
}
function statuses(rows, additions) {
  return [...new Set([...additions, ...rows.map(row => row.status).filter(Boolean)])]
}
const bookingStatuses = computed(() => statuses(bookings.value, ['Pending', 'Approved', 'Confirmed', 'Rejected', 'Expired']))
const paymentStatuses = computed(() => statuses(payments.value, ['Submitted', 'Verified', 'Rejected']))
const documentStatuses = computed(() => statuses(licenses.value, ['Submitted', 'Verified', 'Rejected']))
const visibleBookings = computed(() => bookings.value.filter(row =>
  (!bookingFilter.value || row.status === bookingFilter.value) &&
  matchesSearch(bookingSearch.value, row.id, row.reference, row.customer, row.vehicle, row.dates, row.status, formatBookingTimestamp(row.requestedAt))))
// Only terminal requests are selectable. The database rechecks status,
// administrator membership, and payment evidence inside the deletion transaction.
function canDeleteBooking(booking) {
  return ['Rejected', 'Expired'].includes(booking.status)
}
const deleteCandidates = computed(() => visibleBookings.value.filter(canDeleteBooking))
const selectedVisibleBookings = computed(() =>
  deleteCandidates.value.filter(booking => selectedDeleteIds.value.includes(booking.id)))
watch([bookingSearch, bookingFilter], () => { selectedDeleteIds.value = [] })

function toggleDeleteSelection(booking, checked) {
  if (deleteBusy.value || !canDeleteBooking(booking)) return
  if (!checked) {
    selectedDeleteIds.value = selectedDeleteIds.value.filter(id => id !== booking.id)
  } else if (selectedDeleteIds.value.length < 50 && !selectedDeleteIds.value.includes(booking.id)) {
    selectedDeleteIds.value = [...selectedDeleteIds.value, booking.id]
  }
}

async function refreshCleanupQueue() {
  try {
    cleanupPending.value = (await listQueuedProofs()).length
    if (!cleanupPending.value) cleanupWarning.value = ''
  } catch {
    cleanupWarning.value = 'Proof cleanup status could not be loaded. Use Retry proof cleanup after checking the connection.'
  }
}

async function retryProofCleanup() {
  if (cleanupRunning.value) return
  cleanupRunning.value = true
  cleanupWarning.value = ''
  try {
    const { remaining, failure } = await cleanQueuedProofs()
    cleanupPending.value = remaining
    if (remaining || failure) {
      cleanupWarning.value = 'Some proof files may still need cleanup. Retry proof cleanup; database deletions will not be repeated.'
    }
  } catch {
    cleanupWarning.value = 'Unable to finish deleting proof files. Use Retry proof cleanup; pending files are preserved in the cleanup queue.'
  } finally {
    cleanupRunning.value = false
  }
}

async function removeBookings(rows) {
  if (deleteBusy.value || loadingBookings.value || reviewingId.value !== null ||
      reviewingPaymentId.value !== null || reviewingLicenseId.value !== null ||
      !rows.length || rows.length > 50 || !rows.every(canDeleteBooking)) return
  const refs = rows.slice(0, 8).map(row => row.reference).join(', ')
  const extra = rows.length > 8 ? ' and ' + (rows.length - 8) + ' more' : ''
  if (!window.confirm(
    'Permanently delete ' + rows.length + ' booking(s): ' + refs + extra +
    '?\n\nCustomer details, license submissions, rejected payments and their proof files will be removed. ' +
    'Requests with unresolved payment evidence will be blocked. This cannot be undone.',
  )) return

  deletingBookings.value = true
  bookingError.value = ''
  bookingNotice.value = ''
  try {
    const count = await deleteTerminalBookings(rows.map(row => row.id))
    bookingNotice.value = count === 1 ? 'Booking deleted.' : count + ' bookings deleted.'
    selectedDeleteIds.value = []
    closeReceipt()
    closeLicense()
    await retryProofCleanup()
    await Promise.all([loadBookings(), loadLicenses(), loadPayments()])
  } catch (error) {
    const message = error.message || 'Deletion could not be verified. Refresh before trying again.'
    await Promise.all([loadBookings(), loadLicenses(), loadPayments(), refreshCleanupQueue()])
    bookingError.value = message
  } finally {
    deletingBookings.value = false
  }
}

const visibleFleet = computed(() => vehicles.value.filter(row =>
  (!fleetFilter.value || fleetFilter.value === (row.isActive ? 'Active' : 'Inactive')) &&
  matchesSearch(fleetSearch.value, row.id, row.name, row.type, row.description, row.dailyRate)))
const visiblePayments = computed(() => payments.value.filter(row =>
  (!paymentFilter.value || row.status === paymentFilter.value) &&
  matchesSearch(paymentSearch.value, row.reference, row.customer, row.vehicle, row.transaction, row.bookingStatus, row.amount)))
const visibleLicenses = computed(() => licenses.value.filter(row =>
  (!licenseFilter.value || row.status === licenseFilter.value) &&
  matchesSearch(licenseSearch.value, row.reference, row.customer, row.vehicle, row.bookingStatus)))

const pendingLicenses = computed(() => licenses.value.filter((document) => document.status === 'Submitted').length)
const licenseStatuses = computed(() => {
  const statuses = new Map()
  for (const document of licenses.value) {
    if (!statuses.has(document.reference)) statuses.set(document.reference, document.status)
    if (document.status === 'Verified') statuses.set(document.reference, 'Verified')
  }
  return statuses
})

function licenseStatus(reference) {
  if (loadingLicenses.value || licenseListError.value) return 'Unavailable'
  return licenseStatuses.value.get(reference) || 'Not submitted'
}

function licenseApprovalMessage(reference) {
  if (loadingLicenses.value) return 'Checking license status…'
  switch (licenseStatus(reference)) {
    case 'Submitted': return 'Review and verify the submitted license before approving.'
    case 'Rejected': return 'License rejected. Wait for the customer to resubmit.'
    case 'Not submitted': return 'Waiting for the customer to upload a license.'
    case 'Unavailable': return 'License status unavailable. Refresh before approving.'
    default: return 'A verified driver license is required before approval.'
  }
}

function reviewSubmittedLicense(reference) {
  if (loadingLicenses.value || reviewingLicenseId.value !== null) return
  const document = licenses.value.find(item =>
    item.reference === reference && canReviewLicense(item),
  )
  if (!document) {
    bookingError.value = 'No reviewable license found. Refresh the booking and license list.'
    return
  }
  bookingError.value = ''
  licenseNotice.value = ''
  openLicense(document)
}

const pendingBookings = computed(
  () => bookings.value.filter((booking) => booking.status === 'Pending').length,
)
const vehicleDialog = ref(false)
const formMessage = ref('')
const vehicleForm = ref(emptyVehicleForm())
const vehicleTypes = [
  'Sedan', 'MPV', 'SUV', 'Van', 'Pickup',
]

function emptyVehicleForm() {
  return { id: null, name: '', type: '', dailyRate: '', description: '', isActive: true }
}

function formatDeadline(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value)) + ' (PHT)'
}

async function loadBookings() {
  if (loadingBookings.value) return
  loadingBookings.value = true
  bookingError.value = ''
  try {
    const { data, error } = await requireSupabase().rpc('get_admin_bookings_with_timestamp')
    if (error) throw error
    bookings.value = (data ?? []).map((row) => ({
      id: row.booking_id,
      reference: row.booking_reference,
      customer: row.customer_name || '—',
      vehicle: row.vehicle_name,
      dates: `${formatDate(row.start_date)} – ${formatDate(row.end_date)}`,
      status: row.booking_status,
      paymentDeadline: row.payment_deadline,
      pricingSnapshot: row.pricing_snapshot,
      requestedAt: row.created_at,
    }))
  } catch (error) {
    bookings.value = []
    bookingError.value = error.message || 'Unable to load bookings. Please try again.'
  } finally {
    loadingBookings.value = false
  }
}

async function reviewBooking(bookingId, action) {
  if (reviewingId.value !== null || loadingBookings.value || deleteBusy.value) return
  const chosenBooking = bookings.value.find((booking) => booking.id === bookingId)
  if (action === 'Approved' && (!chosenBooking || licenseStatus(chosenBooking.reference) !== 'Verified')) {
    bookingError.value = 'Verify the driver license before approving this booking.'
    return
  }
  const question = action === 'Approved'
    ? 'Driver license verified. Approve this booking and start the 48-hour payment deadline?'
    : 'Reject this booking request?'
  if (!window.confirm(question)) return
  reviewingId.value = bookingId
  bookingError.value = ''
  bookingNotice.value = ''
  try {
    const { error } = await requireSupabase().rpc('review_booking', {
      p_booking_id: bookingId,
      p_action: action,
    })
    if (error) throw error
    bookingNotice.value = action === 'Approved'
      ? 'Booking approved. The customer has 48 hours to pay.'
      : 'Booking rejected.'
    await loadBookings()
  } catch (error) {
    const message = error.message || 'Unable to review this booking. Please try again.'
    await loadBookings()
    bookingError.value = message
  } finally {
    reviewingId.value = null
  }
}

onMounted(() => { loadBookings(); loadLicenses(); refreshCleanupQueue() })

async function loadVehicles() {
  if (loadingVehicles.value) return
  loadingVehicles.value = true
  vehicleError.value = ''
  try {
    const { data, error } = await requireSupabase().rpc('get_admin_vehicles')
    if (error) throw error
    vehicles.value = (data ?? []).map((row) => ({
      id: row.vehicle_id,
      name: row.name,
      type: row.vehicle_type,
      dailyRate: Number(row.rental_rate),
      description: row.description ?? '',
      isActive: row.is_active === true,
    }))
  } catch (error) {
    vehicles.value = []
    vehicleError.value = error.message || 'Unable to load vehicles. Please try again.'
  } finally {
    loadingVehicles.value = false
  }
}

function selectSection(sectionId) {
  if (deleteBusy.value) return
  activeSection.value = sectionId
  if (sectionId === 'fleet') loadVehicles()
  if (sectionId === 'bookings') { loadBookings(); loadLicenses(); refreshCleanupQueue() }
  if (sectionId === 'payments') loadPayments()
  if (sectionId === 'licenses') loadLicenses()
}

function openAddVehicleDialog() {
  if (savingVehicle.value || loadingVehicles.value) return
  vehicleForm.value = emptyVehicleForm()
  formMessage.value = ''
  vehicleDialog.value = true
}

function openEditVehicleDialog(vehicle) {
  if (savingVehicle.value || loadingVehicles.value) return
  vehicleForm.value = { ...vehicle }
  formMessage.value = ''
  vehicleDialog.value = true
}

async function saveVehicle() {
  if (savingVehicle.value || loadingVehicles.value) return
  formMessage.value = ''
  const form = vehicleForm.value
  const name = String(form.name ?? '').trim()
  const type = String(form.type ?? '').trim()
  const rate = Number(form.dailyRate)

  if (!name || !type || !Number.isFinite(rate) || rate < 0.01 || rate >= 100000000) {
    formMessage.value = 'Enter a vehicle name, type, and a valid city-drive base rate greater than zero.'
    return
  }

  const existing = vehicles.value.find((vehicle) => vehicle.id === form.id)
  if (existing?.isActive && !form.isActive && !window.confirm(
    'Deactivate this vehicle? It will no longer appear to customers, but existing bookings will remain.',
  )) return

  const isNew = form.id === null
  savingVehicle.value = true
  vehicleNotice.value = ''
  vehicleError.value = ''

  try {
    const { error } = await requireSupabase().rpc('save_vehicle', {
      p_vehicle_id: form.id,
      p_name: name,
      p_vehicle_type: type,
      p_rental_rate: rate,
      p_description: String(form.description ?? '').trim() || null,
      p_is_active: form.isActive === true,
    })
    if (error) throw error

    vehicleDialog.value = false
    vehicleNotice.value = isNew ? 'Vehicle added successfully.' : 'Vehicle updated successfully.'
    await loadVehicles()
  } catch (error) {
    formMessage.value = error.message || 'Unable to save the vehicle. Please try again.'
  } finally {
    savingVehicle.value = false
  }
}
async function loadPayments() {
  if (loadingPayments.value) return
  loadingPayments.value = true
  paymentError.value = ''
  try {
    const { data, error } = await requireSupabase().rpc('get_admin_payments')
    if (error) throw error
    payments.value = (data ?? []).map((row) => ({
      id: row.payment_id,
      reference: row.booking_reference,
      customer: row.customer_name || '—',
      vehicle: row.vehicle_name,
      method: row.payment_method,
      transaction: row.transaction_reference,
      amount: Number(row.amount),
      proofPath: row.proof_path,
      status: row.payment_status,
      bookingStatus: row.booking_status,
      deadline: row.payment_deadline,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at,
    }))
  } catch (error) {
    payments.value = []
    paymentError.value = error.message || 'Unable to load payments. Please try again.'
  } finally {
    loadingPayments.value = false
  }
}

function clearReceipt() {
  receiptRequest++
  if (receiptUrl.value) URL.revokeObjectURL(receiptUrl.value)
  receiptUrl.value = ''
  receiptLoading.value = false
  receiptError.value = ''
  selectedPayment.value = null
}

function closeReceipt() {
  receiptDialog.value = false
  clearReceipt()
}

watch(receiptDialog, (open) => {
  if (!open) clearReceipt()
})

onBeforeUnmount(clearReceipt)

async function openReceipt(payment) {
  if (reviewingPaymentId.value !== null || loadingPayments.value) return
  clearReceipt()
  const requestId = receiptRequest
  selectedPayment.value = payment
  receiptDialog.value = true
  receiptLoading.value = true
  try {
    // Download under the current administrator's authenticated session.
    // No public link or service-role key is used in the browser.
    const { data, error } = await requireSupabase().storage
      .from('payment-proofs')
      .download(payment.proofPath)
    if (error) throw error
    if (!data || data.size === 0 || data.size > 5 * 1024 * 1024) {
      throw new Error('The receipt file is missing or exceeds the size limit.')
    }

    const bytes = new Uint8Array(await data.slice(0, 8).arrayBuffer())
    const png = [137, 80, 78, 71, 13, 10, 26, 10]
    const type = bytes.length >= 8 && png.every((byte, i) => bytes[i] === byte)
      ? 'image/png'
      : bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        ? 'image/jpeg'
        : null
    if (!type) throw new Error('Unsupported receipt image.')

    // Don't retain a downloaded image after the dialog has been closed or changed.
    if (requestId !== receiptRequest || !receiptDialog.value) return
    receiptUrl.value = URL.createObjectURL(new Blob([data], { type }))
  } catch (error) {
    if (requestId === receiptRequest) {
      receiptError.value = error.message || 'Unable to open the private receipt.'
    }
  } finally {
    if (requestId === receiptRequest) receiptLoading.value = false
  }
}

function handleReceiptImageError() {
  receiptError.value = 'The receipt image cannot be displayed.'
  if (receiptUrl.value) URL.revokeObjectURL(receiptUrl.value)
  receiptUrl.value = ''
}

function canVerifyPayment(payment) {
  return !!payment && payment.status === 'Submitted' &&
    payment.bookingStatus === 'Approved' &&
    !!payment.deadline &&
    new Date(payment.deadline).getTime() > Date.now()
}

async function reviewPayment(action) {
  const payment = selectedPayment.value
  if (!payment || payment.status !== 'Submitted' || reviewingPaymentId.value !== null || deleteBusy.value) return
  receiptError.value = ''
  if (action === 'Verified' && (!receiptUrl.value || !canVerifyPayment(payment))) {
    receiptError.value = 'Review the receipt and check that the payment deadline has not expired.'
    return
  }
  const question = action === 'Verified'
    ? 'Have you checked the transaction reference and amount against the real GCash transaction history? Verification confirms the booking.'
    : 'Reject this payment receipt? The customer can resubmit before the deadline.'
  if (!window.confirm(question)) return

  reviewingPaymentId.value = payment.id
  paymentError.value = ''
  paymentNotice.value = ''
  try {
    const { error } = await requireSupabase().rpc('review_payment', {
      p_payment_id: payment.id,
      p_action: action,
    })
    if (error) throw error
    paymentNotice.value = action === 'Verified'
      ? 'Payment verified. The booking is now confirmed.'
      : 'Payment rejected. The booking is not confirmed.'
    closeReceipt()
    await Promise.all([loadPayments(), loadBookings()])
  } catch (error) {
    const message = error.message || 'Unable to review this payment. Please try again.'
    closeReceipt()
    await Promise.all([loadPayments(), loadBookings()])
    paymentError.value = message
  } finally {
    reviewingPaymentId.value = null
  }
}
async function loadLicenses() {
  if (loadingLicenses.value) return
  loadingLicenses.value = true
  licenseListError.value = ''
  try {
    const { data, error } = await requireSupabase().rpc('get_admin_driver_licenses')
    if (error) throw error
    licenses.value = (data ?? []).map((row) => ({
      id: row.document_id,
      reference: row.booking_reference,
      customer: row.customer_name || '—',
      vehicle: row.vehicle_name,
      bookingStatus: row.booking_status,
      status: row.verification_status,
      proofPath: row.proof_path,
      submittedAt: row.submitted_at,
      reviewedAt: row.reviewed_at,
    }))
  } catch (error) {
    licenses.value = []
    licenseListError.value = error.message || 'Unable to load license documents.'
  } finally {
    loadingLicenses.value = false
  }
}

function clearLicense() {
  licenseRequest++
  if (licenseUrl.value) URL.revokeObjectURL(licenseUrl.value)
  licenseUrl.value = ''
  licenseLoading.value = false
  licenseImageError.value = ''
  selectedLicense.value = null
}

function closeLicense() {
  licenseDialog.value = false
  clearLicense()
}

watch(licenseDialog, (open) => { if (!open) clearLicense() })
onBeforeUnmount(clearLicense)

async function openLicense(document) {
  if (reviewingLicenseId.value !== null || loadingLicenses.value) return
  clearLicense()
  const requestId = licenseRequest
  selectedLicense.value = document
  licenseDialog.value = true
  licenseLoading.value = true
  try {
    const { data, error } = await requireSupabase().storage
      .from('driver-licenses')
      .download(document.proofPath)
    if (error) throw error
    if (!data || data.size === 0 || data.size > 5 * 1024 * 1024) {
      throw new Error('License image is missing or exceeds the size limit.')
    }
    const bytes = new Uint8Array(await data.slice(0, 8).arrayBuffer())
    const png = [137, 80, 78, 71, 13, 10, 26, 10]
    const type = bytes.length >= 8 && png.every((byte, i) => bytes[i] === byte)
      ? 'image/png'
      : bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        ? 'image/jpeg'
        : null
    if (!type) throw new Error('Unsupported license image.')
    if (requestId !== licenseRequest || !licenseDialog.value) return
    licenseUrl.value = URL.createObjectURL(new Blob([data], { type }))
  } catch (error) {
    if (requestId === licenseRequest) licenseImageError.value = error.message || 'Unable to open the private document.'
  } finally {
    if (requestId === licenseRequest) licenseLoading.value = false
  }
}

function handleLicenseImageError() {
  licenseImageError.value = 'The license image cannot be displayed.'
  if (licenseUrl.value) URL.revokeObjectURL(licenseUrl.value)
  licenseUrl.value = ''
}

function canReviewLicense(document) {
  return !!document && document.status === 'Submitted' && document.bookingStatus === 'Pending'
}

async function reviewLicense(action) {
  const document = selectedLicense.value
  if (!canReviewLicense(document) || reviewingLicenseId.value !== null || licenseLoading.value || deleteBusy.value) return
  licenseImageError.value = ''
  if (action === 'Verified' && !licenseUrl.value) {
    licenseImageError.value = 'View the document before verifying it.'
    return
  }
  const question = action === 'Verified'
    ? 'Confirm that you manually reviewed this document. The booking remains Pending until separately approved.'
    : 'Reject this document? The customer can upload another image while the booking is pending.'
  if (!window.confirm(question)) return

  reviewingLicenseId.value = document.id
  licenseNotice.value = ''
  licenseListError.value = ''
  try {
    const { error } = await requireSupabase().rpc('review_driver_license', {
      p_document_id: document.id,
      p_action: action,
    })
    if (error) throw error
    licenseNotice.value = action === 'Verified'
      ? 'License document verified. You can now review the pending booking for approval.'
      : 'License document rejected. The customer can resubmit.'
    closeLicense()
    await Promise.all([loadLicenses(), loadBookings()])
  } catch (error) {
    const message = error.message || 'Unable to review the document.'
    closeLicense()
    await Promise.all([loadLicenses(), loadBookings()])
    licenseListError.value = message
  } finally {
    reviewingLicenseId.value = null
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
        <RouterLink class="admin-topbar-link" to="/">Back to website</RouterLink>
        <v-btn
          color="primary"
          variant="outlined"
          :loading="signingOut"
          :disabled="signingOut || deleteBusy"
          @click="handleLogout"
        >
          Sign out
        </v-btn>
      </header>

      <main class="dashboard">
        <v-alert v-if="logoutError" type="error" variant="tonal" class="mb-4">
          {{ logoutError }}
        </v-alert>
        <div class="dashboard-heading">
          <div>
            <p class="admin-eyebrow">ADMINISTRATION</p>
            <h1>Manage operations</h1>
            <p class="dashboard-description">
              Review bookings, vehicle listings, license documents, and payments.
            </p>
          </div>
        </div>

        <nav class="section-nav" aria-label="Admin sections">
          <button
            v-for="section in sections"
            :key="section.id"
            :aria-pressed="activeSection === section.id"
            :disabled="deleteBusy"
            :class="{ 'section-link-active': activeSection === section.id }"
            class="section-link"
            type="button"
            @click="selectSection(section.id)"
          >
            <span class="section-label">{{ section.label }}</span>
            <span v-if="section.id === 'bookings'" class="pending-tab-count">
              {{ pendingBookings }}
            </span>
            <span v-if="section.id === 'payments' && payments.length" class="pending-tab-count">
              {{ pendingPayments }}
            </span>
            <span v-if="section.id === 'licenses' && licenses.length" class="pending-tab-count">{{ pendingLicenses }}</span>
          </button>
        </nav>

        <section v-if="activeSection === 'bookings'" class="admin-panel">
          <div class="panel-heading">
            <div>
              <h2>Booking requests</h2>
              <p>Verify the driver’s license before approving a booking. Approval starts the 48-hour downpayment deadline.</p>
            </div>
            <div class="d-flex flex-wrap align-center ga-2">
              <span class="pending-count">{{ pendingBookings }} awaiting review</span>
              <v-btn
                color="primary"
                variant="outlined"
                size="small"
                :loading="loadingBookings"
                :disabled="loadingBookings || reviewingId !== null || deleteBusy"
                @click="() => { selectedDeleteIds = []; loadBookings(); loadLicenses(); refreshCleanupQueue() }"
              >
                Refresh
              </v-btn>
            </div>
          </div>

          <v-alert v-if="bookingNotice" type="success" variant="tonal" class="mb-3">
            {{ bookingNotice }}
          </v-alert>
          <v-alert v-if="licenseNotice" type="success" variant="tonal" class="mb-3">
            {{ licenseNotice }}
          </v-alert>
          <v-alert v-if="bookingError" type="error" variant="tonal" class="mb-3">
            {{ bookingError }}
          </v-alert>
          <v-alert v-if="licenseListError" type="warning" variant="tonal" class="mb-3">
            License status could not be loaded. Refresh or open the Driver's licenses tab before approving bookings.
          </v-alert>
          <AdminRecordFilters v-if="!loadingBookings && bookings.length" v-model:search="bookingSearch"
            v-model:status="bookingFilter" :statuses="bookingStatuses" placeholder="Booking reference, customer, vehicle"
            status-label="Status" :count="visibleBookings.length" :total="bookings.length" />
          <v-alert v-if="cleanupWarning || cleanupPending" type="warning" variant="tonal" class="mb-3">
            {{ cleanupWarning || 'Uploaded proof files are waiting for cleanup.' }}
            <v-btn class="mt-2" color="primary" variant="outlined" size="small"
              :loading="cleanupRunning" :disabled="deleteBusy" @click="retryProofCleanup">
              Retry proof cleanup
            </v-btn>
          </v-alert>
          <div v-if="deleteCandidates.length && !loadingBookings" class="booking-delete-toolbar">
            <div>
              <strong>Remove old requests</strong>
              <small class="d-block payment-secondary">Select up to 50 rejected or expired bookings. Unresolved payment evidence blocks deletion.</small>
            </div>
            <div class="d-flex flex-wrap align-center ga-2">
              <v-btn size="small" variant="outlined" color="primary" :disabled="deleteBusy"
                @click="selectedDeleteIds = deleteCandidates.slice(0, 50).map(row => row.id)">
                Select eligible shown
              </v-btn>
              <v-btn size="small" variant="text" :disabled="deleteBusy || !selectedVisibleBookings.length"
                @click="selectedDeleteIds = []">Clear selection</v-btn>
              <v-btn size="small" color="error" variant="outlined" :loading="deletingBookings"
                :disabled="deleteBusy || reviewingId !== null || !selectedVisibleBookings.length"
                @click="removeBookings(selectedVisibleBookings)">
                Delete selected ({{ selectedVisibleBookings.length }})
              </v-btn>
            </div>
          </div>
          <v-progress-linear v-if="loadingBookings" indeterminate color="primary" />
          <p v-else-if="!bookingError && !bookings.length" class="my-4">
            No booking requests found.
          </p>
          <p v-else-if="bookings.length && !visibleBookings.length" class="my-4" role="status">No matching records. Clear filters or try a different search.</p>
          <div v-else-if="visibleBookings.length" class="admin-records">
            <p class="admin-table-scroll-hint">Scroll the table horizontally to see all booking details and actions.</p>
            <div class="table-wrap">
            <table class="admin-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Request</th>
                  <th role="columnheader" scope="col">Customer</th>
                  <th role="columnheader" scope="col">Vehicle</th>
                  <th role="columnheader" scope="col">Dates</th>
                  <th role="columnheader" scope="col">Rental price</th>
                  <th role="columnheader" scope="col">Status</th>
                  <th role="columnheader" scope="col"><span class="admin-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <tr role="row" v-for="booking in visibleBookings" :key="booking.id">
                  <td role="cell" data-label="Request" class="booking-reference">
                    {{ booking.reference }}
                    <small class="d-block payment-secondary mt-1">Requested: {{ formatBookingTimestamp(booking.requestedAt) }}</small>
                  </td>
                  <td role="cell" data-label="Customer">{{ booking.customer }}</td>
                  <td role="cell" data-label="Vehicle">{{ booking.vehicle }}</td>
                  <td role="cell" data-label="Dates">{{ booking.dates }}</td>
                  <td role="cell" data-label="Rental price" class="admin-booking-price">
                    <details v-if="booking.pricingSnapshot">
                      <summary>{{ formatRate(booking.pricingSnapshot.rental_total) }}</summary>
                      <PriceBreakdown :quote="booking.pricingSnapshot" compact />
                    </details>
                    <small v-else>Original pricing</small>
                  </td>
                  <td role="cell" data-label="Status">
                    <span
                      :class="
                        ['Approved', 'Confirmed'].includes(booking.status)
                          ? 'status-pill status-approved'
                          : 'status-pill status-pending'
                      "
                    >
                      {{ booking.status }}
                    </span>
                    <small
                      v-if="booking.status === 'Approved' && booking.paymentDeadline"
                      class="d-block mt-1"
                    >
                      Due {{ formatDeadline(booking.paymentDeadline) }}
                    </small>
                    <small v-if="booking.status === 'Pending'" class="d-block mt-1">
                      License: {{ licenseStatus(booking.reference) }}
                    </small>
                  </td>
                  <td role="cell" data-label="Actions">
                    <div v-if="booking.status === 'Pending'" class="d-flex flex-wrap ga-1">
                      <div v-if="licenseStatus(booking.reference) !== 'Verified'" class="w-100 mb-1">
                        <small class="d-block payment-secondary" role="status">
                          {{ licenseApprovalMessage(booking.reference) }}
                        </small>
                        <v-btn
                          v-if="licenseStatus(booking.reference) === 'Submitted'"
                          color="primary" size="small" variant="outlined" class="mt-2"
                          :disabled="deleteBusy || reviewingLicenseId !== null || loadingLicenses || reviewingId !== null"
                          @click="reviewSubmittedLicense(booking.reference)"
                        >
                          Review license
                        </v-btn>
                      </div>
                      <v-btn
                        color="primary"
                        size="small"
                        variant="text"
                        :disabled="deleteBusy || reviewingId !== null || loadingBookings || licenseStatus(booking.reference) !== 'Verified'"
                        @click="reviewBooking(booking.id, 'Approved')"
                      >
                        Approve
                      </v-btn>
                      <v-btn
                        color="error"
                        size="small"
                        variant="text"
                        :disabled="deleteBusy || reviewingId !== null || loadingBookings"
                        @click="reviewBooking(booking.id, 'Rejected')"
                      >
                        Reject
                      </v-btn>
                    </div>
                    <div v-else-if="canDeleteBooking(booking)" class="booking-delete-actions">
                      <label class="booking-delete-select">
                        <input type="checkbox" :checked="selectedDeleteIds.includes(booking.id)"
                          :disabled="deleteBusy || (selectedDeleteIds.length >= 50 && !selectedDeleteIds.includes(booking.id))"
                          :aria-label="'Select ' + booking.reference + ' for deletion'"
                          @change="toggleDeleteSelection(booking, $event.target.checked)" />
                        Select
                      </label>
                      <v-btn color="error" variant="text" size="small"
                        :disabled="deleteBusy || loadingBookings || reviewingId !== null"
                        @click="removeBookings([booking])">Delete</v-btn>
                    </div>
                    <small v-else>No review action required.</small>
                  </td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>
        </section>

        <section v-else-if="activeSection === 'fleet'" class="admin-panel">
          <div class="panel-heading">
            <div>
              <h2>Vehicles &amp; pricing</h2>
              <p>Add vehicles, edit daily rates, or manage listing availability.</p>
            </div>
            <div class="d-flex flex-wrap align-center ga-2">
              <v-btn
                color="primary" variant="outlined" size="small"
                :loading="loadingVehicles" :disabled="savingVehicle || loadingVehicles"
                @click="loadVehicles"
              >Refresh</v-btn>
              <v-btn
                color="primary"
                :disabled="savingVehicle || loadingVehicles"
                @click="openAddVehicleDialog"
              >Add vehicle</v-btn>
            </div>
          </div>

          <v-alert v-if="vehicleNotice" type="success" variant="tonal" class="mb-3">
            {{ vehicleNotice }}
          </v-alert>
          <v-alert v-if="vehicleError" type="error" variant="tonal" class="mb-3">
            {{ vehicleError }}
          </v-alert>
          <AdminRecordFilters v-if="!loadingVehicles && vehicles.length" v-model:search="fleetSearch"
            v-model:status="fleetFilter" :statuses="['Active', 'Inactive']" placeholder="Vehicle name, type, rate"
            status-label="Listing" :count="visibleFleet.length" :total="vehicles.length" />
          <v-progress-linear v-if="loadingVehicles" indeterminate color="primary" />
          <p v-else-if="!vehicleError && !vehicles.length" class="my-4">
            No vehicles found. Add a vehicle to begin.
          </p>
          <p v-else-if="vehicles.length && !visibleFleet.length" class="my-4" role="status">No matching records. Clear filters or try a different search.</p>
          <div v-else-if="visibleFleet.length" class="table-wrap">
            <table class="admin-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Vehicle</th>
                  <th role="columnheader" scope="col">Type</th>
                  <th role="columnheader" scope="col">Daily rate</th>
                  <th role="columnheader" scope="col">Listing</th>
                  <th role="columnheader" scope="col"><span class="admin-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <tr role="row" v-for="vehicle in visibleFleet" :key="vehicle.id">
                  <td role="cell" data-label="Vehicle">
                    <strong>{{ vehicle.name }}</strong>
                    <small v-if="vehicle.description" class="vehicle-description d-block">
                      {{ vehicle.description }}
                    </small>
                  </td>
                  <td role="cell" data-label="Type">{{ vehicle.type }}</td>
                  <td role="cell" data-label="Daily rate">{{ formatRate(vehicle.dailyRate) }} / day</td>
                  <td role="cell" data-label="Listing">
                    <span :class="vehicle.isActive ? 'status-pill status-approved' : 'status-pill status-pending'">
                      {{ vehicle.isActive ? 'Active' : 'Inactive' }}
                    </span>
                  </td>
                  <td role="cell" data-label="Actions">
                    <v-btn
                      color="primary" size="small" variant="text"
                      :disabled="savingVehicle || loadingVehicles"
                      @click="openEditVehicleDialog(vehicle)"
                    >Edit vehicle</v-btn>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-else-if="activeSection === 'payments'" class="admin-panel">
          <div class="panel-heading">
            <div>
              <h2>Payments</h2>
              <p>Compare GCash receipt details against actual transactions before verification.</p>
            </div>
            <div class="d-flex flex-wrap align-center ga-2">
              <span class="pending-count">{{ pendingPayments }} awaiting review</span>
              <v-btn color="primary" variant="outlined" size="small"
                :loading="loadingPayments" :disabled="loadingPayments || reviewingPaymentId !== null"
                @click="loadPayments">
                Refresh
              </v-btn>
            </div>
          </div>

          <v-alert v-if="paymentNotice" type="success" variant="tonal" class="mb-3">
            {{ paymentNotice }}
          </v-alert>
          <v-alert v-if="paymentError" type="error" variant="tonal" class="mb-3">
            {{ paymentError }}
          </v-alert>
          <AdminRecordFilters v-if="!loadingPayments && payments.length" v-model:search="paymentSearch"
            v-model:status="paymentFilter" :statuses="paymentStatuses" placeholder="Booking, customer, GCash reference"
            status-label="Status" :count="visiblePayments.length" :total="payments.length" />
          <v-progress-linear v-if="loadingPayments" indeterminate color="primary" />
          <p v-else-if="!paymentError && !payments.length" class="my-4">
            No payment submissions found.
          </p>
          <p v-else-if="payments.length && !visiblePayments.length" class="my-4" role="status">No matching records. Clear filters or try a different search.</p>
          <div v-else-if="visiblePayments.length" class="table-wrap">
            <table class="admin-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Booking</th>
                  <th role="columnheader" scope="col">GCash reference</th>
                  <th role="columnheader" scope="col">Amount</th>
                  <th role="columnheader" scope="col">Payment status</th>
                  <th role="columnheader" scope="col">Booking status</th>
                  <th role="columnheader" scope="col"><span class="admin-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <tr role="row" v-for="payment in visiblePayments" :key="payment.id">
                  <td role="cell" data-label="Booking" class="booking-reference">
                    <strong>{{ payment.reference }}</strong>
                    <small class="d-block payment-secondary">{{ payment.customer }}</small>
                    <small class="d-block payment-secondary">{{ payment.vehicle }}</small>
                  </td>
                  <td role="cell" data-label="GCash reference" class="booking-reference">
                    {{ payment.transaction }}
                    <small class="d-block payment-secondary">{{ formatDeadline(payment.submittedAt) }}</small>
                  </td>
                  <td role="cell" data-label="Amount">{{ formatRate(payment.amount) }}</td>
                  <td role="cell" data-label="Payment status">
                    <v-chip size="small" variant="tonal"
                      :color="payment.status === 'Verified' ? 'success' : payment.status === 'Rejected' ? 'error' : 'warning'">
                      {{ payment.status }}
                    </v-chip>
                  </td>
                  <td role="cell" data-label="Booking status">{{ payment.bookingStatus }}</td>
                  <td role="cell" data-label="Actions">
                    <v-btn color="primary" size="small" variant="text"
                      :disabled="loadingPayments || reviewingPaymentId !== null"
                      @click="openReceipt(payment)">
                      {{ payment.status === 'Submitted' ? 'Review receipt' : 'View receipt' }}
                    </v-btn>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section v-else class="admin-panel">
          <div class="panel-heading">
            <div>
              <h2>Driver's licenses</h2>
              <p>Review license documents before approving pending bookings.</p>
            </div>
            <div class="d-flex flex-wrap align-center ga-2">
              <span class="pending-count">{{ pendingLicenses }} awaiting review</span>
              <v-btn color="primary" variant="outlined" size="small"
                :loading="loadingLicenses" :disabled="loadingLicenses || reviewingLicenseId !== null"
                @click="loadLicenses">Refresh</v-btn>
            </div>
          </div>
          <v-alert v-if="licenseNotice" type="success" variant="tonal" class="mb-3">{{ licenseNotice }}</v-alert>
          <v-alert v-if="licenseListError" type="error" variant="tonal" class="mb-3">{{ licenseListError }}</v-alert>
          <AdminRecordFilters v-if="!loadingLicenses && licenses.length" v-model:search="licenseSearch"
            v-model:status="licenseFilter" :statuses="documentStatuses" placeholder="Booking reference, customer, vehicle"
            status-label="Status" :count="visibleLicenses.length" :total="licenses.length" />
          <v-progress-linear v-if="loadingLicenses" indeterminate color="primary" />
          <p v-else-if="!licenseListError && !licenses.length" class="my-4">No license documents have been submitted.</p>
          <p v-else-if="licenses.length && !visibleLicenses.length" class="my-4" role="status">No matching records. Clear filters or try a different search.</p>
          <div v-else-if="visibleLicenses.length" class="table-wrap">
            <table class="admin-table" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Booking</th>
                  <th role="columnheader" scope="col">Customer</th>
                  <th role="columnheader" scope="col">Document status</th>
                  <th role="columnheader" scope="col">Booking status</th>
                  <th role="columnheader" scope="col">Submitted</th>
                  <th role="columnheader" scope="col"><span class="admin-visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                <tr role="row" v-for="document in visibleLicenses" :key="document.id">
                  <td role="cell" data-label="Booking" class="booking-reference">{{ document.reference }}<small class="d-block payment-secondary">{{ document.vehicle }}</small></td>
                  <td role="cell" data-label="Customer">{{ document.customer }}</td>
                  <td role="cell" data-label="Document status">
                    <v-chip size="small" variant="tonal"
                      :color="document.status === 'Verified' ? 'success' : document.status === 'Rejected' ? 'error' : 'warning'">
                      {{ document.status }}
                    </v-chip>
                  </td>
                  <td role="cell" data-label="Booking status">{{ document.bookingStatus }}</td>
                  <td role="cell" data-label="Submitted">{{ formatDeadline(document.submittedAt) }}</td>
                  <td role="cell" data-label="Actions">
                    <v-btn color="primary" size="small" variant="text"
                      :disabled="loadingLicenses || reviewingLicenseId !== null" @click="openLicense(document)">
                      {{ canReviewLicense(document) ? 'Review document' : 'View document' }}
                    </v-btn>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </v-container>

    <v-dialog v-model="vehicleDialog" max-width="520" :persistent="savingVehicle">
      <v-card class="admin-dialog">
        <v-card-title>{{ vehicleForm.id === null ? 'Add a vehicle' : 'Edit vehicle' }}</v-card-title>
        <v-card-text>
          <form id="vehicle-form" class="dialog-form" @submit.prevent="saveVehicle">
            <v-text-field
              v-model="vehicleForm.name" label="Vehicle name"
              placeholder="Toyota Vios" variant="outlined" required :disabled="savingVehicle"
            />
            <v-combobox
              v-model="vehicleForm.type" :items="vehicleTypes" :return-object="false"
              label="Vehicle type" variant="outlined" :disabled="savingVehicle"
            />
            <v-text-field
              v-model.number="vehicleForm.dailyRate" label="Daily rate (₱)"
              min="0.01" max="99999999.99" step="0.01" required
              type="number" variant="outlined" :disabled="savingVehicle"
            />
            <v-textarea
              v-model="vehicleForm.description" label="Description" variant="outlined"
              rows="2" auto-grow :disabled="savingVehicle"
            />
            <v-switch
              v-model="vehicleForm.isActive" label="Active listing"
              color="primary" hide-details :disabled="savingVehicle"
            />
            <p class="dialog-description">
              Inactive vehicles are hidden from new customer booking searches. Existing booking records are kept.
            </p>
            <p v-if="formMessage" class="form-message" role="alert">{{ formMessage }}</p>
          </form>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" :disabled="savingVehicle" @click="vehicleDialog = false">Cancel</v-btn>
          <v-btn
            color="primary" form="vehicle-form" type="submit"
            :loading="savingVehicle" :disabled="savingVehicle"
          >{{ vehicleForm.id === null ? 'Add vehicle' : 'Save changes' }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="receiptDialog" max-width="700" :persistent="reviewingPaymentId !== null">
      <v-card v-if="selectedPayment" class="admin-dialog">
        <v-card-title>GCash payment receipt</v-card-title>
        <v-card-text>
          <dl class="payment-detail-list">
            <div><dt>Booking</dt><dd>{{ selectedPayment.reference }}</dd></div>
            <div><dt>Customer</dt><dd>{{ selectedPayment.customer }}</dd></div>
            <div><dt>Vehicle</dt><dd>{{ selectedPayment.vehicle }}</dd></div>
            <div><dt>Method</dt><dd>{{ selectedPayment.method }}</dd></div>
            <div><dt>Transaction reference</dt><dd>{{ selectedPayment.transaction }}</dd></div>
            <div><dt>Reported amount</dt><dd>{{ formatRate(selectedPayment.amount) }}</dd></div>
            <div><dt>Payment status</dt><dd>{{ selectedPayment.status }}</dd></div>
            <div><dt>Booking status</dt><dd>{{ selectedPayment.bookingStatus }}</dd></div>
            <div><dt>Submitted</dt><dd>{{ formatDeadline(selectedPayment.submittedAt) }}</dd></div>
            <div><dt>Deadline</dt><dd>{{ formatDeadline(selectedPayment.deadline) || '—' }}</dd></div>
            <div v-if="selectedPayment.reviewedAt"><dt>Reviewed</dt><dd>{{ formatDeadline(selectedPayment.reviewedAt) }}</dd></div>
          </dl>
          <v-progress-linear v-if="receiptLoading" indeterminate color="primary" class="my-4" />
          <v-alert v-if="receiptError" type="error" variant="tonal" class="my-4">{{ receiptError }}</v-alert>
          <div v-if="receiptUrl" class="receipt-preview">
            <img :src="receiptUrl" alt="Submitted payment receipt"
              @error="handleReceiptImageError" />
          </div>
          <v-alert v-if="selectedPayment.status === 'Submitted'" type="warning" variant="tonal" class="mt-4">
            Verify only after checking the actual GCash transaction history. A receipt image alone does not prove that money was received.
          </v-alert>
          <p v-if="selectedPayment.status === 'Submitted' && !canVerifyPayment(selectedPayment)" class="payment-secondary mt-3">
            This booking is no longer eligible for verification. An invalid or late receipt may be rejected.
          </p>
        </v-card-text>
        <v-card-actions class="d-flex flex-wrap">
          <v-btn variant="text" :disabled="reviewingPaymentId !== null" @click="closeReceipt">Close</v-btn>
          <v-spacer />
          <template v-if="selectedPayment.status === 'Submitted'">
            <v-btn color="error" variant="outlined" :disabled="reviewingPaymentId !== null || receiptLoading"
              @click="reviewPayment('Rejected')">Reject payment</v-btn>
            <v-btn color="primary" :loading="reviewingPaymentId !== null"
              :disabled="reviewingPaymentId !== null || !receiptUrl || !!receiptError || !canVerifyPayment(selectedPayment)"
              @click="reviewPayment('Verified')">Verify payment</v-btn>
          </template>
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="licenseDialog" max-width="700" :persistent="reviewingLicenseId !== null">
      <v-card v-if="selectedLicense" class="admin-dialog">
        <v-card-title>Driver's license document</v-card-title>
        <v-card-text>
          <dl class="payment-detail-list">
            <div><dt>Booking</dt><dd>{{ selectedLicense.reference }}</dd></div>
            <div><dt>Customer</dt><dd>{{ selectedLicense.customer }}</dd></div>
            <div><dt>Vehicle</dt><dd>{{ selectedLicense.vehicle }}</dd></div>
            <div><dt>Document status</dt><dd>{{ selectedLicense.status }}</dd></div>
            <div><dt>Booking status</dt><dd>{{ selectedLicense.bookingStatus }}</dd></div>
            <div><dt>Submitted</dt><dd>{{ formatDeadline(selectedLicense.submittedAt) }}</dd></div>
            <div v-if="selectedLicense.reviewedAt"><dt>Reviewed</dt><dd>{{ formatDeadline(selectedLicense.reviewedAt) }}</dd></div>
          </dl>
          <v-progress-linear v-if="licenseLoading" indeterminate color="primary" class="my-4" />
          <v-alert v-if="licenseImageError" type="error" variant="tonal" class="my-4">{{ licenseImageError }}</v-alert>
          <div v-if="licenseUrl" class="receipt-preview">
            <img :src="licenseUrl" alt="Submitted driver's license document" @error="handleLicenseImageError" />
          </div>
          <v-alert v-if="canReviewLicense(selectedLicense)" type="warning" variant="tonal" class="mt-4">
            Test with fictional documents only. Review the document manually; verification here is not an official government check.
          </v-alert>
        </v-card-text>
        <v-card-actions class="d-flex flex-wrap">
          <v-btn variant="text" :disabled="reviewingLicenseId !== null" @click="closeLicense">Close</v-btn>
          <v-spacer />
          <template v-if="canReviewLicense(selectedLicense)">
            <v-btn color="error" variant="outlined" :disabled="licenseLoading || reviewingLicenseId !== null"
              @click="reviewLicense('Rejected')">Reject license</v-btn>
            <v-btn color="primary" :loading="reviewingLicenseId !== null"
              :disabled="reviewingLicenseId !== null || !licenseUrl || !!licenseImageError"
              @click="reviewLicense('Verified')">Verify license</v-btn>
          </template>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-main>
</template>

<style scoped>
.booking-reference { overflow-wrap: anywhere; }
.booking-delete-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
  gap: 12px; padding: 14px; margin-bottom: 16px;
  border: 1px solid var(--color-border); border-radius: 12px;
}
.booking-delete-actions, .booking-delete-select { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.booking-delete-select { font-size: .85rem; cursor: pointer; }
.booking-delete-select input { width: 18px; height: 18px; accent-color: var(--color-primary); }
.vehicle-description {
  max-width: 260px;
  color: var(--color-muted);
  overflow-wrap: anywhere;
}
.payment-secondary { color: var(--color-muted); }
.payment-detail-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 18px;
  margin-bottom: 18px;
}
.payment-detail-list dt { color: var(--color-muted); font-size: .8rem; }
.payment-detail-list dd { margin: 3px 0 0; font-weight: 600; overflow-wrap: anywhere; }
.receipt-preview {
  display: flex;
  justify-content: center;
  padding: 12px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
.receipt-preview img { display: block; max-width: 100%; max-height: 500px; object-fit: contain; }
@media (max-width: 480px) {
  .payment-detail-list { grid-template-columns: 1fr; }
}
</style>
