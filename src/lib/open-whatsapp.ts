/**
 * Opens the native WhatsApp app directly using the `whatsapp://` deep link
 * so mobile browsers and installed PWAs never land on the intermediate
 * `https://api.whatsapp.com` "Open app / Continue to WhatsApp Web" page.
 * When the user returns from WhatsApp, the Plexus website/app stays right there.
 */
export function buildWhatsAppDeepLink(phone: string, text?: string): string {
  const digits = phone.replace(/\D/g, "");
  const params = new URLSearchParams();
  if (digits) params.set("phone", digits);
  if (text && text.trim()) params.set("text", text);
  return `whatsapp://send?${params.toString()}`;
}

export function openWhatsAppDirect(phone: string, text?: string): void {
  if (typeof window === "undefined") return;
  const deepLink = buildWhatsAppDeepLink(phone, text);

  // Triggering a temporary anchor with the native scheme hands off to WhatsApp
  // without navigating away from the current Plexus page or opening api.whatsapp.com.
  const anchor = document.createElement("a");
  anchor.href = deepLink;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => anchor.remove(), 300);
}
