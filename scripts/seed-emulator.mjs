// エミュレーターに開発用の人事アカウントを登録する。
// 使い方：エミュレーターを起動した状態で `npm run seed:emu`
//
// アカウントのメールアドレスとパスワードは .env.seed.local から読む。
// ファイルがなければ、ランダムなパスワードで作成して保存する（Gitには含まれない）。
// 本番のアカウントはこのスクリプトでは作らない（READMEの手順で手作業で登録する）。

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const PROJECT_ID = 'demo-setsumeikai'
const AUTH = 'http://127.0.0.1:9099'
const FIRESTORE = 'http://127.0.0.1:8080'
const SEED_FILE = new URL('../.env.seed.local', import.meta.url)

function loadSeedEnv() {
  if (!existsSync(SEED_FILE)) {
    const email = 'admin@example.test'
    const password = randomBytes(9).toString('base64url')
    writeFileSync(
      SEED_FILE,
      `# エミュレーター専用の人事アカウント（本番では使わない）\nSEED_ADMIN_EMAIL=${email}\nSEED_ADMIN_PASSWORD=${password}\n`,
    )
    console.log('.env.seed.local を作成しました。')
  }
  const env = {}
  for (const line of readFileSync(SEED_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/)
    if (m) env[m[1]] = m[2]
  }
  return env
}

async function main() {
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_PASSWORD: password } = loadSeedEnv()

  // 1. Auth エミュレーターにユーザーを作る（既にあればサインインしてUIDを得る）
  let res = await fetch(
    `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
  )
  if (!res.ok) {
    res = await fetch(
      `${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }) },
    )
  }
  if (!res.ok) throw new Error(`アカウントを作成できませんでした：${await res.text()}`)
  const { localId: uid } = await res.json()

  // 2. admins/{uid} を登録する（エミュレーターの管理者権限でルールを迂回）
  const docUrl = `${FIRESTORE}/v1/projects/${PROJECT_ID}/databases/(default)/documents/admins/${uid}`
  const put = await fetch(docUrl, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { email: { stringValue: email }, createdAt: { timestampValue: new Date().toISOString() } } }),
  })
  if (!put.ok) throw new Error(`管理者を登録できませんでした：${await put.text()}`)

  console.log(`人事アカウントを登録しました：${email}（パスワードは .env.seed.local を参照）`)
}

main().catch((e) => {
  console.error(e.message)
  console.error('エミュレーターが起動しているか確認してください（npm run emulators）。')
  process.exit(1)
})
