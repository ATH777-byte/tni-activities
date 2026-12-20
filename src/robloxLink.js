// Menyeragamkan tautan profil Roblox ke bentuk baku https://www.roblox.com/users/<id>/profile
// Menerima varian: sisipan bahasa (/id/, /en/, /pt-br/), tanpa www, http, tanpa "/profile", serta query atau hash.
const PROFILE = /^https?:\/\/(?:www\.|web\.|m\.)?roblox\.com\/(?:[a-z]{2}(?:-[a-z]{2,4})?\/)?users\/(\d{1,15})(?:\/profile)?\/?(?:[?#].*)?$/i

export function normalizeRobloxProfileUrl(value) {
  const text = String(value ?? '').trim()
  const match = PROFILE.exec(text)
  return match ? 'https://www.roblox.com/users/' + match[1] + '/profile' : text
}
