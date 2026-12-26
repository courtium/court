export const PLANS = {
  "Premium Plan": 1000000,
  "Exclusive Plan": 2000000,
  "Diaspora Plan": 3000000,
}

export function getCallbackUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null
  try {
    const url = new URL(value)
    if (url.username || url.password || url.hash) return null
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1"
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return null
    return url
  } catch {
    return null
  }
}

export function matchesPayment(transaction, payment, email) {
  return transaction?.status === "success" &&
    transaction.reference === payment.reference &&
    transaction.amount === payment.amount_kobo &&
    transaction.currency === "NGN" &&
    typeof transaction.customer?.email === "string" &&
    transaction.customer.email.trim().toLowerCase() === email.trim().toLowerCase() &&
    typeof transaction.paid_at === "string" &&
    Number.isFinite(Date.parse(transaction.paid_at))
}

export function isCheckoutUrl(value) {
  if (typeof value !== "string") return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" && url.hostname === "checkout.paystack.com" && !url.username && !url.password
  } catch {
    return false
  }
}
