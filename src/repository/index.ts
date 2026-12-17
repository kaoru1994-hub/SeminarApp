// データアクセスの窓口。画面のコードは Firestore を直接呼ばず、必ずここを経由する。
// 将来 AWS へ移行する場合は、このフォルダの実装だけを差し替える。

import { signInAnonymously } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { firebaseAuth, firestore, missingEnv, usingEmulator } from './firebase'

export { missingEnv, usingEmulator }
export { AppError } from './errors'
export * from './auth'
export * from './admin'
export * from './backup'
export * from './student'

export type ConnectionCheck = {
  auth: '成功' | '失敗'
  firestore: '成功' | '失敗'
  detail?: string
}

/** 匿名認証とFirestoreの読み取りができるかを確かめる（開発用の確認画面で使う） */
export async function checkConnection(): Promise<ConnectionCheck> {
  const result: ConnectionCheck = { auth: '失敗', firestore: '失敗' }
  try {
    if (!firebaseAuth().currentUser) await signInAnonymously(firebaseAuth())
    result.auth = '成功'
    // 存在しない公開用文書を読む。ルール上は読み取り可なので、接続できれば「存在しない」が返る。
    await getDoc(doc(firestore(), 'publicSessions', 'connection-check'))
    result.firestore = '成功'
  } catch (e) {
    result.detail = e instanceof Error ? e.message : String(e)
  }
  return result
}
