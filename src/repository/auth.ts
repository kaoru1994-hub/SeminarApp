// 認証：学生は匿名認証、人事はメールアドレス＋パスワード（admins/{uid} に登録された人だけ）

import {
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
} from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { firebaseAuth, firestore } from './firebase'
import { AppError, toAppError } from './errors'

export type AuthUser = { uid: string; isAnonymous: boolean; email: string | null }

export function watchAuth(cb: (user: AuthUser | null) => void): () => void {
  return onAuthStateChanged(firebaseAuth(), (u) =>
    cb(u ? { uid: u.uid, isAnonymous: u.isAnonymous, email: u.email } : null),
  )
}

/** ログイン中のユーザーが人事（admins に登録済み）か */
export async function isAdminUser(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(firestore(), 'admins', uid))
    return snap.exists()
  } catch {
    return false
  }
}

export async function adminSignIn(email: string, password: string): Promise<void> {
  try {
    const cred = await signInWithEmailAndPassword(firebaseAuth(), email.trim(), password)
    if (!(await isAdminUser(cred.user.uid))) {
      await fbSignOut(firebaseAuth())
      throw new AppError('auth', 'このアカウントには管理者の権限がありません。')
    }
  } catch (e) {
    throw toAppError(e)
  }
}

export async function signOut(): Promise<void> {
  await fbSignOut(firebaseAuth())
}

/**
 * 学生用：ログイン状態の復元を待ち、未ログインなら匿名でログインする。
 * 人事のアカウントでログイン中のブラウザでは null を返す（人事のログインを上書きしないため）。
 */
export async function ensureStudentSignIn(): Promise<AuthUser | null> {
  const auth = firebaseAuth()
  try {
    await auth.authStateReady()
    let u = auth.currentUser
    if (u && !u.isAnonymous) return null
    if (!u) u = (await signInAnonymously(auth)).user
    return { uid: u.uid, isAnonymous: true, email: null }
  } catch (e) {
    throw toAppError(e)
  }
}
