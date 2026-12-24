import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/albert-sans'
import '@fontsource-variable/pixelify-sans'
import '@fontsource-variable/unbounded'
import './styles/base.css'
import './styles/room.css'
import './styles/horizon.css'
import './styles/consoles.css'
import { App } from './App'
import { startPersistence } from './core/store'

void startPersistence().then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
