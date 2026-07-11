import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// 1. Go to https://console.firebase.google.com -> Create a project (free).
// 2. In the project: Build > Firestore Database > Create database
//    -> start in "test mode" (or use the rules from README.md).
// 3. Project settings (gear icon) > General > "Your apps" > Web app (</>)
//    -> register an app, copy the firebaseConfig object it gives you,
//    and paste the values below.
const firebaseConfig = {
  apiKey: "AIzaSyA711JivJFEmKAoMU3Giz_tUFaA28Moyo0",
  authDomain: "cc-lace.firebaseapp.com",
  projectId: "cc-lace",
  storageBucket: "cc-lace.firebasestorage.app",
  messagingSenderId: "72798786376",
  appId: "1:72798786376:web:eba262b633b740bac7197d",
  measurementId: "G-54Q0JDKXRK"
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
