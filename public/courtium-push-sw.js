self.addEventListener("push", (event) => {
  if (!event.data) {
    console.error("Push notification has no payload")
    return
  }
  let message
  try {
    message = event.data.json()
  } catch (error) {
    console.error("Invalid push notification payload", error)
    return
  }
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    tag: "courtium-date-reminder",
    data: { target: new URL("?open=location", self.registration.scope).href },
  }))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = event.notification.data?.target || new URL("?open=location", self.registration.scope).href
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
    const existing = clients.find((client) => client.url.startsWith(self.registration.scope) && "focus" in client)
    if (existing) {
      await existing.navigate(target)
      return existing.focus()
    }
    return self.clients.openWindow(target)
  }))
})
