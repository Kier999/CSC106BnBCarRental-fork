import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { readSavedBooking, saveBookingCredentials, forgetSavedBooking } from '../src/services/bookingCredentials.js'

let storage
beforeEach(() => {
  storage = new Map()
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  })
})

test('starts empty and restores a successful booking', () => {
  assert.equal(readSavedBooking(), null)
  assert.equal(saveBookingCredentials(' bnb-demo123 ', ' 012345 '), true)
  assert.deepEqual(readSavedBooking(), { reference: 'BNB-DEMO123', passcode: '012345' })
  assert.equal(storage.size, 1)
})

test('keeps only the most recently saved booking', () => {
  saveBookingCredentials('BNB-OLD', 'old')
  saveBookingCredentials('BNB-NEW', 'new')
  assert.deepEqual(readSavedBooking(), { reference: 'BNB-NEW', passcode: 'new' })
})

test('invalid credentials do not replace a valid saved pair', () => {
  saveBookingCredentials('BNB-DEMO', 'secret')
  assert.equal(saveBookingCredentials('', 'invalid'), false)
  assert.equal(saveBookingCredentials('BNB-OTHER', null), false)
  assert.deepEqual(readSavedBooking(), { reference: 'BNB-DEMO', passcode: 'secret' })
})

test('clear removes the stored booking', () => {
  saveBookingCredentials('BNB-DEMO', 'secret')
  assert.equal(forgetSavedBooking(), true)
  assert.equal(readSavedBooking(), null)
})

test('malformed storage is ignored', () => {
  saveBookingCredentials('BNB-DEMO', 'secret')
  storage.set([...storage.keys()][0], 'invalid json')
  assert.equal(readSavedBooking(), null)
})

test('storage failures do not break booking or tracking', () => {
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() { throw new Error('Storage blocked') },
  })
  assert.equal(readSavedBooking(), null)
  assert.equal(saveBookingCredentials('BNB-DEMO', 'secret'), false)
  assert.equal(forgetSavedBooking(), false)
})
