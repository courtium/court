const normalizeName = (value) =>
  typeof value === "string"
    ? value.normalize("NFC").toLocaleLowerCase("en").replace(/[-\u2010-\u2015'\u2018\u2019\u02bc]/g, "").trim().replace(/\s+/g, " ")
    : ""

const normalizeGender = (value) => {
  const gender = typeof value === "string" ? value.trim().toLowerCase() : ""
  if (["m", "male", "man"].includes(gender)) return "male"
  if (["f", "female", "woman"].includes(gender)) return "female"
  return ""
}

export const isValidNin = (value) => typeof value === "string" && /^\d{11}$/.test(value)

export function parseDate(value) {
  if (typeof value !== "string") return null
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  const local = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim())
  if (!iso && !local) return null
  const year = Number(iso ? iso[1] : local[3])
  const month = Number(iso ? iso[2] : local[2])
  const day = Number(iso ? iso[3] : local[1])
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > days[month - 1]) return null
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function isAtLeastAge(date, age, now) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now)
  const current = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  const [year, month, day] = date.split("-").map(Number)
  const currentYear = Number(current.year)
  return year < currentYear - age ||
    (year === currentYear - age && (month < Number(current.month) ||
      (month === Number(current.month) && day <= Number(current.day))))
}

export function isAdultIdentity(entity, now = new Date(), minimumAge = 18) {
  const dob = parseDate(entity?.date_of_birth)
  return !!dob && isAtLeastAge(dob, minimumAge, now)
}

function namesMatch(a, b) {
  a = normalizeName(a)
  b = normalizeName(b)
  if (!a || !b) return false
  if (a === b) return true
  const maxLength = Math.max(a.length, b.length)
  const limit = maxLength >= 8 ? 2 : maxLength >= 4 ? 1 : 0
  if (!limit || Math.abs(a.length - b.length) > limit) return false
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length] <= limit
}

export function isIdentityRecord(entity) {
  return !!entity && typeof entity === "object" &&
    (!!normalizeName(entity.first_name) || !!normalizeName(entity.middle_name)) &&
    !!normalizeName(entity.last_name) && !!normalizeGender(entity.gender) &&
    !!parseDate(entity.date_of_birth)
}

export function matchesIdentityDetails(profile, entity) {
  if (!profile || !isIdentityRecord(entity)) return false
  const gender = normalizeGender(profile.gender)
  return !!gender &&
    (namesMatch(profile.first_name, entity.first_name) || namesMatch(profile.first_name, entity.middle_name)) &&
    namesMatch(profile.surname, entity.last_name) &&
    gender === normalizeGender(entity.gender)
}

export function matchesIdentity(profile, entity, now = new Date()) {
  const dob = parseDate(profile?.date_of_birth)
  return !!dob && matchesIdentityDetails(profile, entity) && isAdultIdentity(entity, now) &&
    dob === parseDate(entity.date_of_birth)
}

export async function hashNin(nin, base64Key) {
  if (!isValidNin(nin) || typeof base64Key !== "string") throw new Error("Invalid hash input")
  let keyBytes
  try {
    keyBytes = Uint8Array.from(atob(base64Key), (character) => character.charCodeAt(0))
  } catch {
    throw new Error("Invalid hash key")
  }
  if (keyBytes.length < 32) throw new Error("Invalid hash key")
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(nin))
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("")
}
