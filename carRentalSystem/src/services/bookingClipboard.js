// Keep both credentials together as plain text for easy pasting into Notes or messages.
export function formatBookingCredentials(reference, passcode) {
  return `Booking reference: ${reference}\nPasscode: ${passcode}`
}

function getClipboard() {
  try {
    return globalThis.navigator?.clipboard
  } catch {
    return null
  }
}

export async function copyText(text, clipboard = getClipboard()) {
  try {
    await clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

// Some browsers require a clipboard write to start during a user click. Begin
// the write when Request booking is clicked, but supply text only after the
// booking succeeds. If deferred clipboard writes aren't supported, try
// writeText after success instead. Never copy anything from a failed request.
export function prepareAutomaticBookingCopy(clipboard = getClipboard(), Item = globalThis.ClipboardItem) {
  let provideText
  let abortText
  let pendingWrite = null

  if (typeof clipboard?.write === 'function' && typeof Item === 'function') {
    const data = new Promise((resolve, reject) => {
      provideText = resolve
      abortText = reject
    })
    // Handle rejection even if the browser rejects the operation before reading the item.
    data.catch(() => {})
    try {
      pendingWrite = Promise.resolve(clipboard.write([new Item({ 'text/plain': data })]))
        .then(() => true, () => false)
    } catch {
      abortText(new Error('Deferred clipboard write unavailable.'))
    }
  }

  return {
    async complete(reference, passcode) {
      const text = formatBookingCredentials(reference, passcode)
      if (pendingWrite) {
        provideText(new Blob([text], { type: 'text/plain' }))
        if (await pendingWrite) return true
      }
      return copyText(text, clipboard)
    },
    cancel() {
      abortText?.(new Error('Booking was not submitted.'))
    },
  }
}
