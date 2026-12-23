// What this browser remembers about itself as a device.
import { deviceName } from './deviceLogic.js'

const ID_KEY = 'vawes-device-id'
const NAME_KEY = 'vawes-device-name'

const read = (key) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Without storage this device just gets a new id next time.
  }
}
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('')

export function readDeviceId() {
  const id = read(ID_KEY) ?? randomId()
  write(ID_KEY, id)
  return id
}

export const readDeviceName = () => read(NAME_KEY)
  || deviceName(navigator.userAgent, navigator.maxTouchPoints > 1, import.meta.env.VITE_DESKTOP === '1')
export const saveDeviceName = (name) => write(NAME_KEY, name)

export const deviceKind = () => (
  window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 820 ? 'phone' : 'computer'
)

const playedKey = (userId) => `vawes-device-played-${userId}`
export const readLastPlayed = (userId) => Number(read(playedKey(userId))) || 0
export const saveLastPlayed = (userId) => write(playedKey(userId), String(Date.now()))
