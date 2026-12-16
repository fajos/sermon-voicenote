# Sermon Voicenote

A cross-platform (iOS, Android & Web) Expo React Native app for recording sermons and turning them into structured, language-aware sermon notes — supporting **20+ global languages and any bilingual mix** (English, Yorùbá, French, Spanish, German, Portuguese, Swahili, Igbo, Hausa, Nigerian Pidgin, Twi, Arabic, Chinese, Korean, Italian, Dutch, Polish, Russian, Hindi, Tagalog, and Auto-Detect).

## Architecture

- **Client App (`App.tsx`, `src/`)**: Local-first sermon journal (`expo-sqlite` on mobile, `localStorage` on web). End users only pick their sermon language(s) and never see AI provider keys or model names.
- **Backend API (`server/`)**: Node.js + Express service that securely holds `OPENAI_API_KEY` and manages speech-to-text (`gpt-transcribe`) and sermon note structuring (`gpt-6.1-terra` or `gpt-6-luna`) server-side.

## Deploy Web + Backend Together on Vercel

The project is pre-configured for **Vercel** (`vercel.json` + serverless functions in `api/`):

1. Push this repo to GitHub (or run `npx vercel` from the project root).
2. In **Vercel Project Settings → Environment Variables**, add:
   - `OPENAI_API_KEY` = your OpenAI API key *(kept strictly on the server)*
   - `OPENAI_TRANSCRIPTION_MODEL` = `gpt-transcribe` *(optional, default)*
   - `OPENAI_STRUCTURING_MODEL` = `gpt-6.1-terra` *(or `gpt-6-luna`)*
3. Deploy! Vercel will build the Expo web app (`npm run build:web` → `dist/`) and serve `/api/health`, `/api/transcribe`, and `/api/structure` on the same domain automatically.
4. For your **iOS / Android** builds, set `EXPO_PUBLIC_API_URL=https://your-app.vercel.app` in `.env` so mobile devices use the exact same Vercel backend.

## Local Development

### 1. Start the Backend Server

```bash
cd server
cp .env.example .env   # Add your OPENAI_API_KEY in server/.env
npm install
npm run dev
```

The backend listens on `http://localhost:8787` by default (`GET /api/health`, `POST /api/transcribe`, `POST /api/structure`).

### 2. Start the Expo App

In the project root:

```bash
npm install
npm run web      # Preview in browser
npm run android  # Run on Android
npm run ios      # Run on iOS (macOS)
```

For physical devices on the same network (or production), set `EXPO_PUBLIC_API_URL` in `.env` to your backend server's reachable URL (e.g. `http://192.168.1.x:8787` or `https://api.yourdomain.com`).
