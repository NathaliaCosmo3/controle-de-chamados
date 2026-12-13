import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"Giacometi 3D | Gestão",description:"Estoque de filamentos, vendas e orçamentos da Giacometi 3D.",icons:{icon:"/favicon.svg"}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="pt-BR"><body>{children}</body></html>;}
