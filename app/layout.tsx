import type { Metadata } from "next"
import { IBM_Plex_Mono, Open_Sans } from "next/font/google"

import "./globals.css"
import { cn } from "@/lib/utils"
import { ThemeProvider } from "@/components/theme-provider"
import { BillsProvider } from "@/components/purchases/bills-provider"
import { SyncDialogProvider } from "@/components/purchases/sync-dialog"
import { OrdersProvider } from "@/components/purchase-orders/orders-provider"
import { SalesOrdersProvider } from "@/components/sales-orders/orders-provider"
import { NeoProvider } from "@/components/neo/provider"
import { DeskProvider } from "@/components/voucher-desk/desk-provider"
import { NeoPanel } from "@/components/neo/panel"
import { NeoShell } from "@/components/neo/shell"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"

const fontSans = Open_Sans({ subsets: ["latin"], variable: "--font-sans" })
const fontMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: { default: "Purchase Vouchers", template: "%s · Purchase Vouchers" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={cn("antialiased", fontSans.variable, fontMono.variable)}
    >
      <body>
        <ThemeProvider defaultTheme="light">
          <TooltipProvider>
            {/* Above the routes, so bills survive moving between pages. */}
            <BillsProvider>
              <OrdersProvider>
                <SalesOrdersProvider>
                  <DeskProvider>
                    <SyncDialogProvider>
                      {/* Neo sits inside the stores, so its tasks change
                        the same orders, receipt notes and bills. */}
                      <NeoProvider>
                        <NeoShell>{children}</NeoShell>
                        <NeoPanel />
                      </NeoProvider>
                    </SyncDialogProvider>
                  </DeskProvider>
                </SalesOrdersProvider>
              </OrdersProvider>
            </BillsProvider>
          </TooltipProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
