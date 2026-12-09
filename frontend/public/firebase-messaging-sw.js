
importScripts(
    'https://www.gstatic.com/firebasejs/12.0.0/firebase-app-compat.js'
);

importScripts(
    'https://www.gstatic.com/firebasejs/12.0.0/firebase-messaging-compat.js'
);

firebase.initializeApp({

    apiKey: 'TU_API_KEY',

    authDomain: 'apoyotec-fe497.firebaseapp.com',

    projectId: 'apoyotec-fe497',

    messagingSenderId: 'TU_MESSAGING_SENDER_ID',

    appId: 'TU_APP_ID'

});

firebase.messaging();
