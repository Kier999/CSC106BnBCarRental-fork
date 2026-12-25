import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copyText, formatBookingCredentials, prepareAutomaticBookingCopy } from '../src/services/bookingClipboard.js'

const reference = 'BNB-DEMO123'
const passcode = '001234'
const combined = 'Booking reference: BNB-DEMO123\nPasscode: 001234'

class FakeClipboardItem {
  constructor(data) {
    this.data = data
  }
}

test('formats both codes with labels, preserving leading zeros', () => {
  assert.equal(formatBookingCredentials(reference, passcode), combined)
})

test('manual copy writes the requested value', async () => {
  let copied
  assert.equal(await copyText(combined, { writeText: async text => { copied = text } }), true)
  assert.equal(copied, combined)
})

test('failed clipboard access is reported without throwing', async () => {
  assert.equal(await copyText(combined, { writeText: async () => { throw new Error('Denied') } }), false)
  assert.equal(await copyText(combined, null), false)
})

test('deferred auto-copy starts during submission and supplies codes only on success', async () => {
  let started = false
  let copied
  const clipboard = {
    async write([item]) {
      started = true
      copied = await (await item.data['text/plain']).text()
    },
  }
  const operation = prepareAutomaticBookingCopy(clipboard, FakeClipboardItem)
  assert.equal(started, true)
  assert.equal(copied, undefined)
  assert.equal(await operation.complete(reference, passcode), true)
  assert.equal(copied, combined)
})

test('uses writeText after success if deferred writes are unavailable', async () => {
  let copied
  const operation = prepareAutomaticBookingCopy({ writeText: async text => { copied = text } }, null)
  assert.equal(copied, undefined)
  assert.equal(await operation.complete(reference, passcode), true)
  assert.equal(copied, combined)
})

test('falls back to writeText when a deferred write is blocked', async () => {
  let copied
  const operation = prepareAutomaticBookingCopy({
    write: async () => { throw new Error('Denied') },
    writeText: async text => { copied = text },
  }, FakeClipboardItem)
  assert.equal(await operation.complete(reference, passcode), true)
  assert.equal(copied, combined)
})

test('returns false when both automatic approaches are blocked', async () => {
  const operation = prepareAutomaticBookingCopy({
    write: async () => { throw new Error('Denied') },
    writeText: async () => { throw new Error('Denied') },
  }, FakeClipboardItem)
  assert.equal(await operation.complete(reference, passcode), false)
})

test('failed booking cancels deferred operation without copying credentials', async () => {
  let copied
  let cancelled = false
  const operation = prepareAutomaticBookingCopy({
    async write([item]) {
      try {
        copied = await (await item.data['text/plain']).text()
      } catch {
        cancelled = true
        throw new Error('Cancelled')
      }
    },
  }, FakeClipboardItem)
  operation.cancel()
  await Promise.resolve()
  assert.equal(cancelled, true)
  assert.equal(copied, undefined)
})
