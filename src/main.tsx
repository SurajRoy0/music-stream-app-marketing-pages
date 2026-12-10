import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { site } from './site/site'
import { App } from './App'
import './styles/style.css'
import './styles/pages.css'

site.init()

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
