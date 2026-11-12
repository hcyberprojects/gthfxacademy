importScripts(
  "https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"
);

importScripts(
  "https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js"
);


firebase.initializeApp({
  apiKey: "AIzaSyA0-7-g13yUQz9TgYBqVYELxgakxVelYdU",
  authDomain: "gth-push.firebaseapp.com",
  projectId: "gth-push",
  storageBucket: "gth-push.firebasestorage.app",
  messagingSenderId: "862578692585",
  appId: "1:862578692585:web:4041670d70b3c5ef1cfb78"
});


const messaging = firebase.messaging();


messaging.onBackgroundMessage((payload) => {

  console.log("Background message:", payload);

  self.registration.showNotification(
    payload.notification?.title || "GTH",
    {
      body: payload.notification?.body || "",
      icon: "/logo.png",
    }
  );

});