# Flick Social Media MVP

Flick is a modern, AI-powered social media application designed for vertical reels, real-time messaging, and AI-driven content analysis.

## Features

- **TikTok-style Reels**: Vertical scrolling feed with gesture-based interactions.
- **Flick Gestures**:
  - Swipe Right: Relatable
  - Swipe Left: Not interested
  - Swipe Up: Deep
  - Swipe Down: Skip
- **Repost System**: 2-step confirmation with reason tracking.
- **Direct Messaging**: Real-time chat with image support and simulated calls.
- **AI Assistant**: Powered by Gemini for captions and general assistance.
- **Image AI Search**: Object and place detection using Gemini Vision.
- **Authentication**: Firebase Auth (Email/Password + Google).

## Tech Stack

- **Frontend**: React (Vite), Tailwind CSS, Framer Motion.
- **Backend**: Firebase (Auth, Firestore, Storage).
- **AI**: Google Gemini API.

## Setup Instructions

### 1. Firebase Setup
- Create a Firebase project at [console.firebase.google.com](https://console.firebase.google.com).
- Enable **Authentication** (Email/Password & Google).
- Enable **Cloud Firestore** and **Cloud Storage**.
- Copy your Firebase config to `firebase-applet-config.json`.

### 2. AI Setup
- The app uses the **Gemini API**.
- Ensure `GEMINI_API_KEY` is set in your environment or provided via the platform secrets.

### 3. Local Development
```bash
npm install
npm run dev
```

## Deployment

### Firebase Hosting
1. Install Firebase CLI: `npm install -g firebase-tools`
2. Login: `firebase login`
3. Initialize: `firebase init hosting`
4. Build: `npm run build`
5. Deploy: `firebase deploy --only hosting`

## GitHub Commands

```bash
git init
git add .
git commit -m "Initial commit: Flick MVP"
git remote add origin https://github.com/yourusername/flick-app.git
git push -u origin main
```

## License
MIT
