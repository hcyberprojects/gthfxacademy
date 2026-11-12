"use client";

import { useState } from "react";

export default function NotificationsPage() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");

  async function sendNotification() {
    setMessage("Sending...");

    const res = await fetch("/api/admin/notifications/send", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title,
        body,
      }),
    });

    const data = await res.json();

    if (data.success) {
      setMessage(
        `✅ Sent: ${data.sent}, Failed: ${data.failed}`
      );
      setTitle("");
      setBody("");
    } else {
      setMessage(`❌ ${data.error || data.message}`);
    }
  }

  return (
    <div className="p-6 max-w-xl">
      <h1 className="text-2xl font-bold mb-6">
        Push Notifications 🔔
      </h1>

      <input
        className="border p-3 w-full mb-4 rounded"
        placeholder="Notification title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <textarea
        className="border p-3 w-full mb-4 rounded h-32"
        placeholder="Notification message"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />

      <button
        onClick={sendNotification}
        className="bg-black text-white px-6 py-3 rounded"
      >
        Send Notification
      </button>

      {message && (
        <p className="mt-4">
          {message}
        </p>
      )}
    </div>
  );
}
