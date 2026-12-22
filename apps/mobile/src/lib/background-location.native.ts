import { tokenStorage } from "@zarify/app-kit";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";
import { API_URL } from "./api";

/**
 * A courier's position while they are online, also with the app in the background or the screen off:
 * an OS location task (an Android foreground service with a notification; the location indicator on
 * iOS). The task runs without React, so it reads the token itself and stops once the server says the
 * courier is offline or signed out.
 */
const TASK = "zarify-courier-location";

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const p = data?.locations?.at(-1);
  if (error || !p) return;
  const token = await tokenStorage.get();
  if (!token) return void stopBackgroundLocation();
  try {
    const res = await fetch(`${API_URL}/courier/location`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude }),
    });
    const body = (await res.json().catch(() => null)) as { online?: boolean } | null;
    if (res.status === 401 || res.status === 403 || body?.online === false) await stopBackgroundLocation();
  } catch {
    // Offline for a moment: the next position will go through.
  }
});

/**
 * Start the task. Returns false when it can't run; the caller then tracks while the app is open only.
 * Android: a location foreground service started while the app is open keeps "while using the app" access
 * in the background, so the app never asks for "all the time" (ACCESS_BACKGROUND_LOCATION, which Google Play
 * reviews separately). iOS asks for "always".
 */
export async function startBackgroundLocation(notification: { title: string; body: string }): Promise<boolean> {
  if (Platform.OS !== "android") {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== "granted") return false;
  }
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return true;
  try {
    await startTask(notification);
    return true;
  } catch {
    // Android refuses to start the service from the background; the next start from the open app works.
    return false;
  }
}

function startTask(notification: { title: string; body: string }) {
  return Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 30_000,
    distanceInterval: 50,
    pausesUpdatesAutomatically: false,
    activityType: Location.ActivityType.OtherNavigation,
    showsBackgroundLocationIndicator: true,
    foregroundService: { notificationTitle: notification.title, notificationBody: notification.body, notificationColor: "#147A99", killServiceOnDestroy: false },
  });
}

export async function stopBackgroundLocation() {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
  } catch {
    // Not running.
  }
}
