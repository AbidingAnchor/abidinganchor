import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import LoadingScreen from '../components/LoadingScreen'
import { readAuthCallbackError } from '../utils/authErrors'

export default function AuthCallback() {
  const navigate = useNavigate()

  useEffect(() => {
    const handleCallback = async () => {
      const callbackError = readAuthCallbackError(window.location.search, window.location.hash)
      if (callbackError) {
        const code = callbackError.code || 'oauth'
        navigate(`/auth?authError=${encodeURIComponent(code)}`, { replace: true })
        return
      }
      const code = new URLSearchParams(window.location.search).get('code')
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (!error) {
          await new Promise((resolve) => setTimeout(resolve, 500))
          const isNewUser = localStorage.getItem('pending_onboarding') === 'true'
          if (isNewUser) {
            localStorage.removeItem('pending_onboarding')
            navigate('/onboarding', { replace: true })
          } else {
            navigate('/', { replace: true })
          }
          return
        }
        navigate('/auth?authError=oauth', { replace: true })
        return
      }
      const { data: { session } } = await supabase.auth.getSession()
      navigate(session ? '/' : '/auth', { replace: true })
    }
    handleCallback()
  }, [navigate])

  return <LoadingScreen />
}
