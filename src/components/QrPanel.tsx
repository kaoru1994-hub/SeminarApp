import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { studentUrl } from '../domain/urls'

/** 学生用URLのQRコード。large のときは投影用に画面いっぱいに表示する。 */
export function QrImage({ url, size }: { url: string; size: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(url, { width: size, margin: 2, color: { dark: '#333333', light: '#ffffff' } }).then(setSrc)
  }, [url, size])
  return src ? <img src={src} width={size} height={size} alt="学生用URLのQRコード" /> : null
}

/** QRコードを投影用に大きく表示する画面（閉じるボタン付き） */
export function QrOverlay({ code, onClose }: { code: string; onClose: () => void }) {
  const url = studentUrl(code)
  const size = Math.min(window.innerWidth - 48, window.innerHeight - 220, 720)
  return (
    <div className="qr-overlay" role="dialog" aria-label="QRコードの投影">
      <p className="qr-overlay-title">スマートフォンで読み取って入場してください</p>
      <QrImage url={url} size={size} />
      <p className="qr-overlay-url">{url}</p>
      <button className="btn btn-outline" onClick={onClose}>
        閉じる
      </button>
    </div>
  )
}
