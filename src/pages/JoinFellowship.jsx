import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

export default function JoinFellowship() {
  const { invite_code } = useParams()
  const navigate = useNavigate()
  const { user, loading: authLoading } = useAuth()
  
  const [error, setError] = useState('')
  const [joining, setJoining] = useState(false)
  const code = String(invite_code || '').trim().toUpperCase()

  useEffect(() => {
    if (!code) setError('Invalid invite link')
  }, [code])

  const handleJoin = async () => {
    if (!user?.id) {
      handleSignUp()
      return
    }
    if (!code) {
      setError('Invalid invite link')
      return
    }

    try {
      setJoining(true)
      setError('')

      const { error: memberError } = await supabase.rpc('join_fellowship_with_invite', {
        p_invite_code: code,
      })

      if (memberError) {
        if (/invalid or expired/i.test(memberError.message || '')) {
          setError('This invite link is invalid or expired')
          return
        }
        throw memberError
      }

      navigate('/fellowship', { replace: true })
    } catch (err) {
      console.error('Error joining fellowship:', err)
      setError('Failed to join fellowship. Please try again.')
    } finally {
      setJoining(false)
    }
  }
  
  const handleSignUp = () => {
    // Store the invite code for redirect after auth
    sessionStorage.setItem('pendingInviteCode', invite_code)
    navigate('/auth', { state: { from: `/join/${invite_code}` } })
  }
  
  if (authLoading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#171419',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}>
        <p style={{ color: '#D4A843', fontSize: '16px' }}>Loading…</p>
      </div>
    )
  }
  
  if (error) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#171419',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}>
        <div
          style={{
            width: 'min(90vw, 400px)',
            borderRadius: '20px',
            border: '1px solid rgba(212, 168, 67, 0.25)',
            background: '#211b20',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            padding: '32px 24px',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: '48px', marginBottom: '16px' }}>🔗</p>
          <h1 style={{
            color: '#D4A843',
            fontSize: '24px',
            fontWeight: 700,
            marginBottom: '12px',
          }}>
            Invalid Invite
          </h1>
          <p style={{
            color: 'rgba(255, 255, 255, 0.7)',
            fontSize: '15px',
            marginBottom: '24px',
            lineHeight: 1.6,
          }}>
            {error}
          </p>
          <button
            onClick={() => navigate('/')}
            style={{
              padding: '14px 32px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #D4A843 0%, #B8922F 100%)',
              color: '#281a16',
              fontSize: '16px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Go to Home
          </button>
        </div>
      </div>
    )
  }
  
  // User not logged in
  if (!user) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#171419',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}>
        <div
          style={{
            width: 'min(90vw, 400px)',
            borderRadius: '20px',
            border: '1px solid rgba(212, 168, 67, 0.25)',
            background: '#211b20',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            padding: '40px 32px',
            textAlign: 'center',
          }}
        >
          {/* Brand */}
          <div style={{ fontSize: '48px', marginBottom: '20px' }}>⚓</div>
          <h1 style={{
            color: '#D4A843',
            fontSize: '28px',
            fontWeight: 700,
            marginBottom: '8px',
            letterSpacing: '-0.02em',
          }}>
            ABIDING ANCHOR
          </h1>
          <p style={{
            color: 'rgba(255, 255, 255, 0.6)',
            fontSize: '14px',
            marginBottom: '32px',
          }}>
            Your private space to grow in faith
          </p>
          
          {/* Invite message */}
          <div style={{
            background: 'rgba(212, 168, 67, 0.1)',
            border: '1px solid rgba(212, 168, 67, 0.25)',
            borderRadius: '16px',
            padding: '24px',
            marginBottom: '32px',
          }}>
            <p style={{
              color: '#D4A843',
              fontSize: '18px',
              fontWeight: 600,
              marginBottom: '8px',
            }}>
              You've been invited!
            </p>
            <p style={{
              color: 'rgba(255, 255, 255, 0.8)',
              fontSize: '14px',
              lineHeight: 1.6,
              margin: 0,
            }}>
              You've been invited to join a Fellowship on Abiding Anchor
            </p>
          </div>
          
          <button
            onClick={handleSignUp}
            style={{
              width: '100%',
              padding: '16px 24px',
              borderRadius: '12px',
              border: 'none',
              background: 'linear-gradient(135deg, #D4A843 0%, #B8922F 100%)',
              color: '#281a16',
              fontSize: '16px',
              fontWeight: 600,
              cursor: 'pointer',
              marginBottom: '16px',
              boxShadow: '0 4px 20px rgba(212, 168, 67, 0.3)',
            }}
          >
            Sign Up Free
          </button>
          
          <button
            onClick={() => navigate('/auth', { state: { from: `/join/${invite_code}` } })}
            style={{
              width: '100%',
              padding: '14px 24px',
              borderRadius: '12px',
              border: '1px solid rgba(212, 168, 67, 0.5)',
              background: 'transparent',
              color: '#D4A843',
              fontSize: '15px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Sign In
          </button>
        </div>
      </div>
    )
  }
  
  // Signed-in visitors join through the invite function. The invite table is not readable.
  return (
    <div style={{
      minHeight: '100vh',
      background: '#171419',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
    }}>
      <div
        style={{
          width: 'min(90vw, 400px)',
          borderRadius: '20px',
          border: '1px solid rgba(212, 168, 67, 0.25)',
          background: '#211b20',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          padding: '40px 32px',
          textAlign: 'center',
        }}
      >
        <p style={{ fontSize: '48px', marginBottom: '20px' }}>👥</p>
        <h1 style={{
          color: '#D4A843',
          fontSize: '24px',
          fontWeight: 700,
          marginBottom: '8px',
        }}>
          Join Fellowship
        </h1>
        <p style={{
          color: 'rgba(255, 255, 255, 0.6)',
          fontSize: '14px',
          marginBottom: '32px',
        }}>
          You've been invited to join
        </p>
        
        {/* Fellowship name */}
        <div style={{
          background: 'rgba(212, 168, 67, 0.1)',
          border: '1px solid rgba(212, 168, 67, 0.25)',
          borderRadius: '16px',
          padding: '24px',
          marginBottom: '32px',
        }}>
          <p style={{
            color: '#D4A843',
            fontSize: '22px',
            fontWeight: 700,
            margin: 0,
          }}>
            Fellowship
          </p>
          <p style={{
            color: 'rgba(255, 255, 255, 0.7)',
            fontSize: '14px',
            marginTop: '8px',
            marginBottom: 0,
          }}>
            The group name appears after you join.
          </p>
        </div>
        
        {error && (
          <p style={{ color: '#ff6b6b', fontSize: '13px', marginBottom: '16px' }}>
            {error}
          </p>
        )}
        
        <button
          onClick={handleJoin}
          disabled={joining}
          style={{
            width: '100%',
            padding: '16px 24px',
            borderRadius: '12px',
            border: 'none',
            background: joining
              ? 'rgba(212, 168, 67, 0.3)'
              : 'linear-gradient(135deg, #D4A843 0%, #B8922F 100%)',
            color: '#281a16',
            fontSize: '16px',
            fontWeight: 600,
            cursor: joining ? 'not-allowed' : 'pointer',
            marginBottom: '16px',
            opacity: joining ? 0.6 : 1,
            boxShadow: '0 4px 20px rgba(212, 168, 67, 0.3)',
          }}
        >
          {joining ? 'Joining…' : 'Join Fellowship'}
        </button>
        
        <button
          onClick={() => navigate('/')}
          style={{
            width: '100%',
            padding: '14px 24px',
            borderRadius: '12px',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            background: 'transparent',
            color: 'rgba(255, 255, 255, 0.6)',
            fontSize: '15px',
            cursor: 'pointer',
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
