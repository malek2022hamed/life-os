// IDs and clocks generated on the device (architecture §2: UUIDv7 ids, HLC timestamps).

const hex = (b: number) => b.toString(16).padStart(2, '0')

/** RFC 9562 UUIDv7: 48-bit ms timestamp + random bits. Sorts by creation time. */
export function uuidv7(now = Date.now()): string {
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  let ts = now
  for (let i = 5; i >= 0; i--) {
    b[i] = ts % 256
    ts = Math.floor(ts / 256)
  }
  b[6] = (b[6] & 0x0f) | 0x70
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, hex).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/**
 * Hybrid logical clock as a sortable string: "<ms, 15 digits>-<counter, 4 digits>-<device>".
 * Monotonic on one device even if the wall clock goes backwards. Used for field-level
 * last-writer-wins when optional sync arrives (architecture §4).
 */
export function createHlc(deviceId: string, clock: () => number = Date.now) {
  let lastMs = 0
  let counter = 0
  return function next(): string {
    const now = clock()
    if (now > lastMs) {
      lastMs = now
      counter = 0
    } else {
      counter++
    }
    return `${String(lastMs).padStart(15, '0')}-${String(counter).padStart(4, '0')}-${deviceId}`
  }
}
