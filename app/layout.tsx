import type { Metadata, Viewport } from 'next'
import './globals.css'
import OfflineSync from './OfflineSync'

export const metadata: Metadata = {
  title: 'Lista Fácil',
  description: 'Lista de compras do mercado',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Lista Fácil',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
  themeColor: '#F2F2F7',
}

// App fechado de vez e reaberto: volta para a tela inicial. O sessionStorage some
// quando o app sai da memória, mas continua se você só trocar de aplicativo.
const COLD_START = `try{if(!sessionStorage.getItem('aberto')){sessionStorage.setItem('aberto','1');if(location.pathname!=='/')location.replace('/')}}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <script dangerouslySetInnerHTML={{ __html: COLD_START }} />
        {children}<OfflineSync />
      </body>
    </html>
  )
}
