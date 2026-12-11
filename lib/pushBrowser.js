// ============================================
// lib/pushBrowser.js
// Helpers de Web Push del lado del navegador (sólo se usan en
// componentes 'use client'): detectar soporte, registrar el service
// worker, pedir permiso y suscribir/desuscribir ESTE dispositivo.
//
// En iOS el push sólo existe si la web está instalada en la pantalla
// de inicio (modo standalone). Por eso `deviceState` distingue el caso
// "no instalada" del caso "permiso denegado": la solución es distinta.
// ============================================

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function isIOS() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isPushSupported() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

/**
 * Estado del push en este dispositivo, sin pedir permisos ni tocar la red:
 * 'unsupported' | 'ios-not-installed' | 'denied' | 'on' | 'off'
 */
export async function deviceState() {
  if (!VAPID_PUBLIC_KEY || !isPushSupported()) return 'unsupported';
  if (isIOS() && !isStandalone()) return 'ios-not-installed';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    return subscription ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

/**
 * Pide permiso, suscribe este dispositivo y lo guarda en `endpoint`
 * (la API que corresponda: /api/account/push/subscribe para alumnos).
 * Devuelve 'on' | 'denied' | 'off'; lanza sólo si el guardado falla.
 */
export async function subscribeDevice(endpoint) {
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';

  // Si ya había una suscripción se reutiliza: pushManager.subscribe con la
  // misma clave devuelve la existente en vez de crear otra.
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON(), userAgent: navigator.userAgent }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.success) throw new Error(data.error || 'No se pudo guardar la suscripción');
  return 'on';
}

/** Desuscribe este dispositivo y lo borra del servidor. */
export async function unsubscribeDevice(endpoint) {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return 'off';

  const url = subscription.endpoint;
  await subscription.unsubscribe();
  await fetch(endpoint, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: url }),
  });
  return 'off';
}

/**
 * Reafirma en el servidor la suscripción que este navegador ya tiene.
 * Se llama al entrar al área de cuenta: si el alumno entró con otra
 * cuenta en el mismo teléfono, la fila se reasigna a la suya y deja de
 * recibir avisos ajenos. Silencioso: nunca molesta al usuario.
 */
export async function refreshDeviceSubscription(endpoint) {
  try {
    if (!VAPID_PUBLIC_KEY || !isPushSupported()) return;
    if (Notification.permission !== 'granted') return;
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscription: subscription.toJSON(), userAgent: navigator.userAgent }),
    });
  } catch {
    // Silencioso a propósito: es una sincronización de fondo.
  }
}
