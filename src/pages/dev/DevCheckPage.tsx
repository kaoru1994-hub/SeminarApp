import { useEffect, useState } from 'react'
import { PageShell } from '../../components/PageShell'
import { SETTINGS } from '../../config'
import { QUESTIONS, QUESTION_TYPE_LABEL, choiceLabels } from '../../domain/questions'
import { checkConnection, missingEnv, usingEmulator, type ConnectionCheck } from '../../repository'

/** 開発用の確認画面：設問マスタの読み込みとFirebaseへの接続を確かめる */
export function DevCheckPage() {
  const [check, setCheck] = useState<ConnectionCheck | null>(null)

  useEffect(() => {
    if (missingEnv.length === 0) checkConnection().then(setCheck)
  }, [])

  return (
    <PageShell title="開発用の確認画面">
      <h2>Firebaseへの接続</h2>
      {missingEnv.length > 0 ? (
        <p className="notice notice-warn">設定が不足しています：{missingEnv.join('、')}</p>
      ) : (
        <table className="plain">
          <tbody>
            <tr>
              <th>接続先</th>
              <td>{usingEmulator ? 'エミュレーター（127.0.0.1）' : '本番のFirebase'}</td>
            </tr>
            <tr>
              <th>匿名認証</th>
              <td>{check ? check.auth : '確認中…'}</td>
            </tr>
            <tr>
              <th>Firestore</th>
              <td>{check ? check.firestore : '確認中…'}</td>
            </tr>
            {check?.detail && (
              <tr>
                <th>エラー</th>
                <td>{check.detail}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <h2 style={{ marginTop: 32 }}>設定ファイル</h2>
      <table className="plain">
        <tbody>
          <tr>
            <th>会社名</th>
            <td>{SETTINGS.companyName}</td>
          </tr>
          <tr>
            <th>保存期間</th>
            <td>{SETTINGS.retentionDays}日</td>
          </tr>
          <tr>
            <th>同意文</th>
            <td>{SETTINGS.consentText}</td>
          </tr>
        </tbody>
      </table>

      <h2 style={{ marginTop: 32 }}>設問マスタ（{QUESTIONS.length}問）</h2>
      <table className="plain">
        <thead>
          <tr>
            <th>順</th>
            <th>種類</th>
            <th>設問文と選択肢</th>
            <th>スライド</th>
          </tr>
        </thead>
        <tbody>
          {QUESTIONS.map((q) => (
            <tr key={q.id}>
              <td>{q.order}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{QUESTION_TYPE_LABEL[q.type]}</td>
              <td>
                {q.text}
                <div className="muted">
                  {q.type === 'scale4' && q.scaleLabels && `1「${q.scaleLabels.min}」〜 4「${q.scaleLabels.max}」`}
                  {(q.type === 'single' || q.type === 'multiple') && choiceLabels(q).join('／')}
                  {q.maxSelections !== null && `（${q.maxSelections}つまで）`}
                  {q.type === 'text' && '上限200文字'}
                </div>
              </td>
              <td>{q.slides}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </PageShell>
  )
}
