# Karkhana — Production & Packing Management System

A shared, real-time production and packing tracker. Everyone who opens the
deployed URL sees the same live data (Firebase Firestore under the hood).

This guide takes you from zero to a free, live URL. No coding required —
just copy/paste.

---

## 1. Create a free Firebase project (~5 min)

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Add project** → give it a name (e.g. `karkhana-ppms`) → keep
   Google Analytics off (not needed) → **Create project**.
3. In the left sidebar: **Build → Firestore Database → Create database**.
   - Choose a location close to you.
   - Start in **test mode** (lets the app read/write immediately). You can
     tighten this later — see the "Security" section below.
4. Click the gear icon (top left) → **Project settings** → scroll to
   **Your apps** → click the **</>** (web) icon.
   - Give the app a nickname (e.g. `web`) → **Register app**.
   - You'll see a `firebaseConfig` object like this:
     ```js
     const firebaseConfig = {
       apiKey: "AIza...",
       authDomain: "karkhana-ppms.firebaseapp.com",
       projectId: "karkhana-ppms",
       storageBucket: "karkhana-ppms.appspot.com",
       messagingSenderId: "123456789",
       appId: "1:123456789:web:abcdef",
     };
     ```
   - Copy those values into `src/firebase.js` in this project, replacing the
     `REPLACE_ME` placeholders.

That's the entire backend. No servers to manage, no bill — Firestore's free
tier (50k reads / 20k writes per day) is far more than a small office team
will use.

---

## 2. Run it locally to double check (~2 min, optional but recommended)

You need [Node.js](https://nodejs.org) installed (any recent version).

```bash
cd ppms-app
npm install
npm run dev
```

Open the URL it prints (usually `http://localhost:5173`). Add a machine in
Masters, refresh — if it's still there, Firebase is wired up correctly.

---

## 3. Push the project to GitHub

1. Create a new empty repo at https://github.com/new (public or private,
   either works with Vercel's free tier).
2. In this project folder:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```

---

## 4. Deploy to Vercel (free, ~3 min)

1. Go to https://vercel.com and sign up/log in with your GitHub account.
2. Click **Add New → Project**, select the repo you just pushed.
3. Vercel auto-detects Vite — leave the defaults (Build command
   `npm run build`, Output directory `dist`).
4. Click **Deploy**. In about a minute you'll get a live URL like
   `https://karkhana-ppms.vercel.app`.
5. Share that URL with your team — that's the whole app, live, for free.

Any time you push a change to the `main` branch on GitHub, Vercel
automatically redeploys it.

---

## Security note (read this)

This app has no login screen — anyone with the URL can open and edit data,
which is fine for a small trusted office team on a private link, but keep
in mind:

- The Firebase config in `src/firebase.js` is visible in the deployed
  website's code (this is normal and expected for Firebase's client SDKs —
  it is **not** a secret key).
- What actually protects your data are **Firestore security rules**. Test
  mode (used above) allows anyone who has your config to read/write. For a
  small team sharing one link that's usually an acceptable trade-off, but
  if you want it locked down further, in Firestore → Rules, you can
  restrict writes to a specific list of email addresses using Firebase
  Authentication — happy to help set that up if you'd like it later.

A reasonable middle ground if you want a tiny bit more safety without full
login: in Firestore → Rules, replace the default with:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /ppms/{docId} {
      allow read, write: if request.time < timestamp.date(2027, 1, 1);
    }
  }
}
```

This just keeps test-mode-style open access but with an explicit expiry
date, so it won't silently stay wide open forever (Firestore auto-locks
test mode after 30 days anyway — this just makes the choice explicit and
lets you push it out).

---

## Project structure

```
ppms-app/
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── main.jsx        # React entry point
│   ├── index.css       # global reset
│   ├── firebase.js      # <-- put your Firebase config here
│   └── App.jsx          # the entire application
```

Everything else (masters, production, dispatch, receive, dashboard,
reports) lives in `src/App.jsx`.
