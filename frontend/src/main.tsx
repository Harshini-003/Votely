import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import '@fontsource-variable/geist'
import '@fontsource-variable/inter'
import '@/styles/global.css'
import '@/styles/preview.css'
import { router } from '@/routes/router'
import { AccountBootstrap } from '@/components/layout/account-session'
import { ThemeProvider } from '@/context/theme-provider'
import { ToastNotifications } from '@/components/ui/primitives'

const client = new QueryClient()
const root = document.getElementById('root')
if (!root) throw new Error('Missing application root')
createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <AccountBootstrap />
        <RouterProvider router={router} />
        <ToastNotifications />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
)
