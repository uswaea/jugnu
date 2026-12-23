// Asks the phone where it is. Gives null if the person says no, or if it takes too long.
// Browsers only allow this on https:// or localhost.
export function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    // The browser's own timeout does not count time spent on the permission question.
    const giveUp = setTimeout(() => resolve(null), 20000)
    const finish = (value) => { clearTimeout(giveUp); resolve(value) }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => finish({
        lat: Number(coords.latitude.toFixed(5)),
        lng: Number(coords.longitude.toFixed(5)),
        accuracy: Math.round(coords.accuracy), // metres
      }),
      () => finish(null),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    )
  })
}
