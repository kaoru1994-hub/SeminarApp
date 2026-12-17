// Firebase の初期化。設定値は環境変数（.env.*）から読み、ソースコードには書かない。
// このファイルは repository フォルダの外から import しないこと（画面は repository/index.ts だけを使う）。

import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore'

const env = import.meta.env

const REQUIRED = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID'] as const

export const missingEnv = REQUIRED.filter((k) => !env[k])

export const usingEmulator = env.VITE_USE_EMULATOR === 'true'

let app: FirebaseApp | undefined
let auth: Auth | undefined
let db: Firestore | undefined

function init() {
  if (missingEnv.length > 0) {
    throw new Error(`Firebaseの設定が不足しています：${missingEnv.join('、')}（READMEの「セットアップ」を参照）`)
  }
  app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  })
  auth = getAuth(app)
  db = getFirestore(app)
  if (usingEmulator) {
    // スマホから http://192.168.x.x:5173 で開いたときも、同じPCのエミュレーターにつなぐ
    const host = location.hostname === 'localhost' ? '127.0.0.1' : location.hostname
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, host, 8080)
  }
}

export function firebaseAuth(): Auth {
  if (!auth) init()
  return auth!
}

export function firestore(): Firestore {
  if (!db) init()
  return db!
}
