/**
 * Trauma-informed "quick exit": instantly swap the page for something neutral.
 * location.replace() means the Back button won't return here.
 */
export function quickExit(): void {
  window.location.replace('https://www.google.com/search?q=weather+today')
}
