import { test } from "node:test"
import assert from "node:assert/strict"
import { createHmac } from "node:crypto"
import { hashNin, isAdultIdentity, isIdentityRecord, isValidNin, matchesIdentity, matchesIdentityDetails, parseDate } from "./identity.mjs"

const profile = {
  first_name: " John ",
  surname: "DOE",
  gender: "Male",
  date_of_birth: "1990-01-01",
}
const entity = {
  first_name: "JOHN",
  last_name: "Doe",
  gender: "m",
  date_of_birth: "1990-01-01",
}

test("accepts only exactly 11 digits as a NIN", () => {
  assert.equal(isValidNin("00123456789"), true)
  for (const value of ["1234567890", "123456789012", "1234567890a", " 12345678901", 12345678901, null]) {
    assert.equal(isValidNin(value), false)
  }
})

test("matches the registered identity with case and gender normalization", () => {
  assert.equal(matchesIdentity(profile, entity), true)
  assert.equal(matchesIdentity({ ...profile, gender: "woman" }, { ...entity, gender: "F" }), true)
  assert.equal(matchesIdentity({ ...profile, gender: "man" }, entity), true)
})

test("matches first or middle names, punctuation, and bounded name typos", () => {
  const record = { ...entity, first_name: "Traditional", middle_name: "David", last_name: "Chukwuma" }
  assert.equal(matchesIdentity({ ...profile, first_name: "david", surname: "Chukuma" }, record), true)
  assert.equal(matchesIdentity({ ...profile, first_name: "David", surname: "Chukwum" }, record), true)
  assert.equal(matchesIdentity({ ...profile, first_name: "David", surname: "Chuxzuma" }, record), true)
  assert.equal(matchesIdentity({ ...profile, first_name: "David", surname: "Zyxwuma" }, record), false)
  assert.equal(matchesIdentity({ ...profile, first_name: " Mary-Jane ", surname: "O’Neil" },
    { ...entity, first_name: "maryjane", last_name: "o'neil" }), true)
  assert.equal(matchesIdentity({ ...profile, first_name: "Al" }, { ...entity, first_name: "Bo" }), false)
})

test("parses both date formats, rejects invalid dates, and enforces the 18th birthday in Lagos", () => {
  const now = new Date("2026-12-01T10:00:00Z")
  const matchDob = (dob, providerDob = dob) => matchesIdentity(
    { ...profile, date_of_birth: dob }, { ...entity, date_of_birth: providerDob }, now,
  )
  assert.equal(matchDob("2008-12-01", "01-12-2008"), true)
  assert.equal(matchDob("2008-12-02", "02-12-2008"), false)
  assert.equal(matchDob("2008-02-29", "29-02-2008"), true)
  assert.equal(matchDob("2007-02-29", "29-02-2007"), false)
  assert.equal(matchDob("2000-13-01"), false)
  assert.equal(matchDob("2090-01-01"), false)
  assert.equal(matchesIdentity({ ...profile, date_of_birth: "2008-12-01" },
    { ...entity, date_of_birth: "01-12-2008" }, new Date("2026-11-30T23:00:00Z")), true)
})

test("uses a keyed SHA-256 fingerprint and requires a strong-length key", async () => {
  const key = Buffer.alloc(32, 7)
  const nin = "00123456789"
  const digest = await hashNin(nin, key.toString("base64"))
  assert.equal(digest, createHmac("sha256", key).update(nin).digest("hex"))
  assert.notEqual(digest, await hashNin(nin, Buffer.alloc(32, 8).toString("base64")))
  await assert.rejects(hashNin(nin, Buffer.alloc(31).toString("base64")))
  await assert.rejects(hashNin("123", key.toString("base64")))
})

test("rejects a mismatch in any required field", () => {
  for (const [field, value] of [
    ["first_name", "Jane"],
    ["last_name", "Smith"],
    ["gender", "female"],
    ["date_of_birth", "1990-01-02"],
  ]) {
    assert.equal(matchesIdentity(profile, { ...entity, [field]: value }), false, field)
  }
})

test("rejects missing, unknown or malformed identity data", () => {
  assert.equal(matchesIdentity(profile, null), false)
  assert.equal(matchesIdentity({ ...profile, first_name: "" }, { ...entity, first_name: "" }), false)
  assert.equal(matchesIdentity({ ...profile, gender: "unknown" }, { ...entity, gender: "unknown" }), false)
  assert.equal(matchesIdentity({ ...profile, date_of_birth: "31-02-1990" }, { ...entity, date_of_birth: "31-02-1990" }), false)
  assert.equal(isIdentityRecord({ ...entity, first_name: "" }), false)
  assert.equal(isIdentityRecord({ ...entity, gender: "unknown" }), false)
})

test("compares names and gender separately from dates, while rejecting invalid records", () => {
  assert.equal(matchesIdentityDetails(profile, { ...entity, date_of_birth: "1992-02-01" }), true)
  assert.equal(matchesIdentityDetails(profile, { ...entity, gender: "female" }), false)
  assert.equal(matchesIdentityDetails(profile, { ...entity, date_of_birth: "31-02-1992" }), false)
  assert.equal(parseDate("01-02-1992"), "1992-02-01")
})

test("checks the 25th birthday in Nigeria, including leap-day birthdays", () => {
  const record = { date_of_birth: "2001-12-01" }
  assert.equal(isAdultIdentity(record, new Date("2026-11-30T22:59:59Z"), 25), false)
  assert.equal(isAdultIdentity(record, new Date("2026-11-30T23:00:00Z"), 25), true)
  const leap = { date_of_birth: "2004-02-29" }
  assert.equal(isAdultIdentity(leap, new Date("2029-02-28T10:00:00Z"), 25), false)
  assert.equal(isAdultIdentity(leap, new Date("2029-02-28T23:00:00Z"), 25), true)
})
