import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"Giacometi 3D | Gestão",description:"Estoque de filamentos, vendas e orçamentos da Giacometi 3D.",appleWebApp:{capable:true,title:"Giacometi 3D",statusBarStyle:"black-translucent"},icons:{icon:"/favicon.svg",apple:"/icons/apple-touch-icon.png"}};
export const viewport={themeColor:"#0c1017"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="pt-BR"><head><link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials"/></head><body>{children}</body></html>;}
