"use client";

import { requestNotificationPermission } from "@/lib/firebase";

export default function NotificationButton() {

  async function enableNotification() {
  try {

    const token = await requestNotificationPermission();

    console.log("Firebase Token:", token);

    if (token) {
      alert("Notifications Enabled 🔔");
    } else {
      alert("Notification permission denied");
    }

  } catch (error) {

    console.error("Notification Error:", error);

    alert("Notification setup failed");

  }
}


  return (
    <button
      onClick={enableNotification}
      className="btn btn-gold !py-2 text-sm"
    >
      Enable Notifications 🔔
    </button>
  );
}