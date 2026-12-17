// Firebase のエラーを、画面に出せる日本語の文に直す。

import { FirebaseError } from 'firebase/app'

export class AppError extends Error {
  readonly kind: 'permission' | 'network' | 'auth' | 'other'
  constructor(kind: AppError['kind'], message: string) {
    super(message)
    this.kind = kind
  }
}

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e
  if (e instanceof FirebaseError) {
    switch (e.code) {
      case 'permission-denied':
        return new AppError('permission', '操作が許可されていません。')
      case 'unavailable':
      case 'deadline-exceeded':
      case 'auth/network-request-failed':
        return new AppError('network', '通信が不安定です。接続を確認して、もう一度お試しください。')
      case 'auth/invalid-credential':
      case 'auth/invalid-email':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return new AppError('auth', 'メールアドレスまたはパスワードが正しくありません。')
      case 'auth/too-many-requests':
        return new AppError('auth', 'ログインの試行が多すぎます。しばらく待ってからお試しください。')
      case 'auth/admin-restricted-operation':
      case 'auth/operation-not-allowed':
        return new AppError('auth', 'この認証方法はFirebaseで有効になっていません（READMEの「本番環境の準備」を参照）。')
    }
    return new AppError('other', `エラーが発生しました（${e.code}）。`)
  }
  return new AppError('other', e instanceof Error ? e.message : String(e))
}

/** 指定時間内に終わらなければ「通信が不安定です」として失敗させる */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new AppError('network', '通信が不安定です。接続が戻ってから、もう一度送信してください。')),
      ms,
    )
    p.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(toAppError(e))
      },
    )
  })
}
