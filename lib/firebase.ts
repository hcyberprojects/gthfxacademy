import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken, isSupported } from "firebase/messaging";


const firebaseConfig = {
  apiKey: "AIzaSyA0-7-g13yUQz9TgYBqVYELxgakxVelYdU",
  authDomain: "gth-push.firebaseapp.com",
  projectId: "gth-push",
  storageBucket: "gth-push.firebasestorage.app",
  messagingSenderId: "862578692585",
  appId: "1:862578692585:web:4041670d70b3c5ef1cfb78",
};


const app =
  getApps().length === 0
    ? initializeApp(firebaseConfig)
    : getApps()[0];


export async function requestNotificationPermission() {

  const permission = await Notification.requestPermission();


 if (permission === "granted") {

  const supported = await isSupported();

  if (!supported) {
    console.log("Firebase Messaging not supported");
    return null;
  }

  const messaging = getMessaging(app);
  
const registration = await navigator.serviceWorker.register(
  "/firebase-messaging-sw.js"
);

await navigator.serviceWorker.ready;


console.log("Service Worker:", registration);
console.log("Permission:", Notification.permission);


    const token = await getToken(messaging, {
      vapidKey:
        "BEi6V3NyYZLriH3YTEbphFSZmoWp4zKfhYxN-DaBg2AA2RmHlNz4nNJ11azw2MtLuivG75DwCZCRQNCXXuvFAYk",

      serviceWorkerRegistration: registration,
    });

console.log("Firebase Token:", token);

await fetch("/api/notifications/token", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    token,
  }),
});

return token;
}


  return null;
}