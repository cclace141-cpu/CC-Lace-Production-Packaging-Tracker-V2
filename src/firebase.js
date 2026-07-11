import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// 1. Go to https://console.firebase.google.com -> Create a project (free).
// 2. In the project: Build > Firestore Database > Create database
//    -> start in "test mode" (or use the rules from README.md).
// 3. Project settings (gear icon) > General > "Your apps" > Web app (</>)
//    -> register an app, copy the firebaseConfig object it gives you,
//    and paste the values below.
const firebaseConfig = {
  apiKey: 'REPLACE_ME',
  authDomain: 'REPLACE_ME.firebaseapp.com',
  projectId: 'REPLACE_ME',
  storageBucket: 'REPLACE_ME.appspot.com',
  messagingSenderId: 'REPLACE_ME',
  appId: 'REPLACE_ME',
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
