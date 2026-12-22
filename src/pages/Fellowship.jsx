import { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useFellowship } from '../context/FellowshipContext'
import { SanctuaryNavCard, SanctuaryPanel } from '../components/SanctuaryCard'
import { useThemeBackgroundType } from '../hooks/useThemeBackgroundType'
import { SHIMMER_KEYFRAMES } from '../hooks/useNameStyle'
import { membershipNameStyle } from '../utils/membership'
import { supabase } from '../lib/supabase'
import { fetchVerse } from '../utils/bibleTranslation'
import {
  BookOpen,
  ChevronLeft,
  Church,
  Flame,
  HandHeart,
  Heart,
  MessageCircle,
  MessagesSquare,
  MoreHorizontal,
  Search,
  Send,
  Smile,
  Sparkles,
  Users,
  X,
} from 'lucide-react'
import '../styles/sanctuary-fellowship.css'

// Note: 'pray' is used for the prayer counter on prayer request posts

// REQUIRED SUPABASE TABLES FOR CHAT FEATURE:
// The following tables need to be created in Supabase (via migration or manually):
//
// 1. fellowship_messages table:
//    - id (uuid, primary key, default gen_random_uuid())
//    - fellowship_id (uuid, references fellowships.id)
//    - user_id (uuid, references auth.users.id)
//    - content (text, not null)
//    - created_at (timestamptz, default now())
//
// 2. fellowship_message_reactions table:
//    - id (uuid, primary key, default gen_random_uuid())
//    - message_id (uuid, references fellowship_messages.id)
//    - user_id (uuid, references auth.users.id)
//    - reaction_type (text) — values: praying, fire, love, amen
//    - created_at (timestamptz, default now())

export default function Fellowship() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const themeType = useThemeBackgroundType()
  const isDaytime = themeType === 'day' || themeType === 'morning' || themeType === 'afternoon'
  const { user, profile } = useAuth()
  const {
    fellowship,
    setFellowship,
    fellowships,
    members,
    setMembers,
    posts,
    setPosts,
    postReactions,
    setPostReactions,
    view,
    setView,
    triggerRefetch,
    addDeletedFellowshipId,
    removeFellowship,
    selectFellowship,
  } = useFellowship()

  const POST_TYPES = useMemo(() => [
    { id: 'general', Icon: MessageCircle, label: t('fellowship.postTypeGeneral'), placeholder: t('fellowship.postTypeGeneralPlaceholder') },
    { id: 'prayer', Icon: HandHeart, label: t('fellowship.postTypePrayer'), placeholder: t('fellowship.postTypePrayerPlaceholder') },
    { id: 'verse', Icon: BookOpen, label: t('fellowship.postTypeVerse'), placeholder: t('fellowship.postTypeVersePlaceholder') },
    { id: 'testimony', Icon: Sparkles, label: t('fellowship.postTypeTestimony'), placeholder: t('fellowship.postTypeTestimonyPlaceholder') },
  ], [t])

  const REACTION_TYPES = useMemo(() => [
    { id: 'praying', Icon: HandHeart, label: t('fellowship.reactionPraying') },
    { id: 'fire', Icon: Flame, label: t('fellowship.reactionFire') },
    { id: 'love', Icon: Heart, label: t('fellowship.reactionLove') },
    { id: 'amen', Icon: Church, label: t('fellowship.reactionAmen') },
  ], [t])
  
  // Create fellowship form
  const [fellowshipName, setFellowshipName] = useState('')
  const [fellowshipDescription, setFellowshipDescription] = useState('')
  const [fellowshipKind, setFellowshipKind] = useState('fellowship')
  const [fellowshipRules, setFellowshipRules] = useState('')
  const [inviteRows, setInviteRows] = useState([])
  const [showDetails, setShowDetails] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  
  // Join with invite code
  const [inviteCode, setInviteCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState('')
  const [showJoinModal, setShowJoinModal] = useState(false)
  
  // Invite members modal
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [generatedInviteCode, setGeneratedInviteCode] = useState('')
  const [copied, setCopied] = useState(false)
  const [generatingInvite, setGeneratingInvite] = useState(false)
  
  // Create post
  const [showPostModal, setShowPostModal] = useState(false)
  const [postContent, setPostContent] = useState('')
  const [postType, setPostType] = useState('general')
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState('')
  
  // Reactions and comments
  const [postComments, setPostComments] = useState({})
  
  // Profile modal
  const [showProfileModal, setShowProfileModal] = useState(null)
  const [profileData, setProfileData] = useState(null)
  
  // Delete group
  const [showDeleteMenu, setShowDeleteMenu] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deletingGroup, setDeletingGroup] = useState(false)
  
  // Remove member
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(null)
  const [removingMember, setRemovingMember] = useState(false)

  // Fellowship item hover state
  const [hoveredFellowshipId, setHoveredFellowshipId] = useState(null)

  // Chat feature state
  const [activeTab, setActiveTab] = useState('posts') // 'posts' | 'chat'
  const [messages, setMessages] = useState([])
  const [messageInput, setMessageInput] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)
  const [chatSearch, setChatSearch] = useState('')
  const [searchActive, setSearchActive] = useState(false)
  const [showChatSearch, setShowChatSearch] = useState(false)
  const [messageReactions, setMessageReactions] = useState({})
  const messagesEndRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const [showScrollToBottom, setShowScrollToBottom] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showReactionPicker, setShowReactionPicker] = useState(false)
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState(null)
  const [reactionPickerPosition, setReactionPickerPosition] = useState({ top: 0, left: 0 })
  const messageInputRef = useRef(null)

  // Emoji constants
  const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '🙏', '🔥', '✝️', '😢', '👏', '🙌', '🙏', '💯', '🎉', '❤️‍🔥', '👀']
  const INPUT_EMOJIS = {
    'Smileys': ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳'],
    'Gestures': ['👍', '👎', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️', '💪', '🦵', '🦶', '👂', '👃', '🧠', '🦷', '🦴', '👀', '👁️', '👅', '👄'],
    'Symbols': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉️', '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐', '⛎', '♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓', '🆔', '⚛️', '🉑', '☢️', '☣️', '📴', '📳', '🈶', '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘', '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️', '⚠️', '🚸', '🔱', '⚜️', '🔰', '♻️', '✅', '🈯', '💹', '❇️', '✳️', '❎', '🌐', '💠', 'Ⓜ️', '🌀', '💤', '🏧', '🚾', '♿', '🅿️', '🈳', '🈂️', '🛂', '🛃', '🛄', '🉑', '🈹', '🈚', '🈸', '🈺', '🈷️', '✴️', '🆚', '💮', '🉐', '㊙️', '㊗️', '🈴', '🈵', '🈹', '🈲', '🅰️', '🅱️', '🆎', '🆑', '🅾️', '🆘', '❌', '⭕', '🛑', '⛔', '📛', '🚫', '💯', '💢', '♨️', '🚷', '🚯', '🚳', '🚱', '🔞', '📵', '🚭', '❗', '❕', '❓', '❔', '‼️', '⁉️', '🔅', '🔆', '〽️', '⚠️', '🚸', '🔱', '⚜️', '🔰', '♻️', '✅', '🈯', '💹', '❇️', '✳️', '❎', '🌐', '💠', 'Ⓜ️', '🌀', '💤', '🏧', '🚾', '♿', '🅿️', '🈳', '🈂️', '🛂', '🛃', '🛄'],
    'Nature': ['🌸', '💮', '🏵️', '🌹', '🥀', '🌺', '🌻', '🌼', '🌷', '🌱', '🪴', '🌲', '🌳', '🌴', '🌵', '🌾', '🌿', '☘️', '🍀', '🍁', '🍂', '🍃', '🍇', '🍈', '🍉', '🍊', '🍋', '🍌', '🍍', '🥭', '🍎', '🍏', '🍐', '🍑', '🍒', '🍓', '🫐', '🥝', '🍅', '🫒', '🥥', '🥑', '🍆', '🥔', '🥕', '🌽', '🌶️', '🫑', '🥒', '🥬', '🥦', '🧄', '🧅', '🍄', '🥜', '🌰', '🍞', '🥐', '🥖', '🥨', '🥯', '🥞', '🧇', '🧀', '🍖', '🍗', '🥩', '🥓', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🫔', '🫕', '🥙', '🧆', '🥚', '🍳', '🥘', '🍲', '🫕', '🥣', '🥗', '🍿', '🧈', '🧂', '🥫', '🍱', '🍘', '🍙', '🍚', '🍛', '🍜', '🍝', '🍠', '🍢', '🍣', '🍤', '🍥', '🥮', '🍡', '🥟', '🥠', '🥡', '🦀', '🦞', '🦐', '🦑', '🦪', '🍦', '🍧', '🍨', '🍩', '🍪', '🎂', '🍰', '🧁', '🥧', '🍫', '🍬', '🍭', '🍮', '🍯', '🍼', '🥛', '☕', '🫖', '🍵', '🍶', '🍾', '🍷', '🍸', '🍹', '🍺', '🍻', '🥂', '🥃', '🥤', '🧋', '🧃', '🧉', '🧊'],
  }

  const handleEmojiInsert = (emoji) => {
    const input = messageInputRef.current
    if (!input) return
    
    const start = input.selectionStart
    const end = input.selectionEnd
    const text = messageInput
    
    const newText = text.substring(0, start) + emoji + text.substring(end)
    setMessageInput(newText)
    
    // Set cursor position after inserted emoji
    setTimeout(() => {
      input.focus()
      input.setSelectionRange(start + emoji.length, start + emoji.length)
    }, 0)
  }

  const handleReactionPickerOpen = (e, messageId) => {
    const rect = e.target.getBoundingClientRect()
    setReactionPickerPosition({
      top: rect.top - 200,
      left: rect.left - 100,
    })
    setReactionPickerMessageId(messageId)
    setShowReactionPicker(true)
  }

  const handleReactionEmojiSelect = (emoji) => {
    if (reactionPickerMessageId) {
      handleMessageReaction(reactionPickerMessageId, emoji)
    }
    setShowReactionPicker(false)
    setReactionPickerMessageId(null)
  }

  // Community verse
  const [communityVerseText, setCommunityVerseText] = useState('')
  const [communityVerseLoading, setCommunityVerseLoading] = useState(true)

  useEffect(() => {
    const loadCommunityVerse = async () => {
      setCommunityVerseLoading(true)
      const lang = (i18n.resolvedLanguage || i18n.language || 'en').toLowerCase().split(/[-_]/)[0]
      try {
        const text = await fetchVerse(40, 18, 20, lang)
        setCommunityVerseText(text)
      } catch {
        // Fall back to English if fetch fails
        setCommunityVerseText('For where two or three gather in my name, there am I with them.')
      } finally {
        setCommunityVerseLoading(false)
      }
    }

    loadCommunityVerse()
  }, [i18n.resolvedLanguage, i18n.language])

  useEffect(() => {
    if (!showInviteModal || !fellowship?.id || !user?.id) return undefined
    let alive = true
    supabase.rpc('list_fellowship_invites', { p_fellowship_id: fellowship.id }).then(({ data, error }) => {
      if (!alive || error) return
      setInviteRows(data || [])
    })
    return () => {
      alive = false
    }
  }, [showInviteModal, fellowship?.id, user?.id])

  // Chat data loading with real-time subscription
  useEffect(() => {
    if (!fellowship?.id || view !== 'inside') return

    // Initial load
    const loadMessages = async () => {
      const { data: messagesData } = await supabase
        .from('fellowship_messages')
        .select('*')
        .eq('fellowship_id', fellowship.id)
        .order('created_at', { ascending: true })

      const userIds = [...new Set((messagesData || []).map(m => m.user_id))]
      let profilesById = {}
      if (userIds.length > 0) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .in('id', userIds)
        profilesById = (profileData || []).reduce((acc, p) => { acc[p.id] = p; return acc }, {})
      }

      const messagesWithProfiles = (messagesData || []).map(m => ({
        ...m,
        profile: profilesById[m.user_id] || null
      }))
      setMessages(messagesWithProfiles)

      // Load message reactions
      const messageIds = (messagesData || []).map(m => m.id)
      if (messageIds.length > 0) {
        const { data: reactionsData } = await supabase
          .from('fellowship_message_reactions')
          .select('*')
          .in('message_id', messageIds)

        const reactionsMap = {}
        messageIds.forEach(id => {
          reactionsMap[id] = { praying: 0, fire: 0, love: 0, amen: 0, userReaction: null }
        })
        ;(reactionsData || []).forEach(r => {
          if (reactionsMap[r.message_id]) {
            reactionsMap[r.message_id][r.reaction_type] = (reactionsMap[r.message_id][r.reaction_type] || 0) + 1
            if (r.user_id === user?.id) reactionsMap[r.message_id].userReaction = r.reaction_type
          }
        })
        setMessageReactions(reactionsMap)
      }
    }

    loadMessages()

    // Real-time subscription
    const channel = supabase
      .channel(`fellowship-chat-${fellowship.id}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'fellowship_messages',
        filter: `fellowship_id=eq.${fellowship.id}` 
      }, async (payload) => {
        const newMsg = payload.new
        // Fetch profile for new message
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .eq('id', newMsg.user_id)
          .maybeSingle()

        setMessages(prev => [...prev, { ...newMsg, profile: profileData || null }])
        setMessageReactions(prev => ({
          ...prev,
          [newMsg.id]: { praying: 0, fire: 0, love: 0, amen: 0, userReaction: null }
        }))
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fellowship?.id, view, user?.id])

  // Auto-scroll to bottom of chat
  useEffect(() => {
    if (activeTab === 'chat' && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, activeTab])

  // Track scroll position to show/hide scroll-to-bottom button
  useEffect(() => {
    const container = messagesContainerRef.current
    if (!container) return

    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = container
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100
      setShowScrollToBottom(!isNearBottom)
    }

    container.addEventListener('scroll', handleScroll)
    return () => container.removeEventListener('scroll', handleScroll)
  }, [activeTab])

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const handleCreateFellowship = async () => {
    if (!fellowshipName.trim() || !user?.id) return
    if (creating) {
      console.log('handleCreateFellowship called while already creating, ignoring')
      return
    }

    console.log('Creating fellowship:', fellowshipName.trim())

    try {
      setCreating(true)
      setCreateError('')

      const { data: created, error: fellowshipError } = await supabase.rpc('create_fellowship', {
        p_name: fellowshipName.trim(),
        p_description: fellowshipDescription.trim() || null,
      })

      if (fellowshipError) throw fellowshipError
      const newFellowship = created || {}
      if (newFellowship.id && (fellowshipKind !== 'fellowship' || fellowshipRules.trim())) {
        const { error: detailError } = await supabase.rpc('update_fellowship_details', {
          p_fellowship_id: newFellowship.id,
          p_name: fellowshipName.trim(),
          p_description: fellowshipDescription.trim(),
          p_rules: fellowshipRules.trim(),
          p_kind: fellowshipKind,
        })
        if (detailError) throw detailError
        newFellowship.kind = fellowshipKind
        newFellowship.rules = fellowshipRules.trim()
        newFellowship.description = fellowshipDescription.trim()
      }

      console.log('Fellowship created successfully:', newFellowship.id, newFellowship.name)

      setFellowshipName('')
      setFellowshipDescription('')
      setFellowshipKind('fellowship')
      setFellowshipRules('')
      // Set the fellowship directly and load its data
      setFellowship(newFellowship)
      setView('inside')
      // Load members and posts for the new fellowship
      const { data: membersData } = await supabase
        .from('fellowship_members')
        .select('user_id, role, joined_at')
        .eq('fellowship_id', newFellowship.id)
      
      const userIds = (membersData || []).map(m => m.user_id)
      let profilesById = {}
      
      if (userIds.length > 0) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url')
          .in('id', userIds)
        
        profilesById = (profileData || []).reduce((acc, p) => {
          acc[p.id] = p
          return acc
        }, {})
      }
      
      const membersWithProfiles = (membersData || []).map(m => ({
        ...m,
        profile: profilesById[m.user_id] || null
      }))
      
      setMembers(membersWithProfiles)
      
      const { data: postsData } = await supabase
        .from('fellowship_posts')
        .select('*')
        .eq('fellowship_id', newFellowship.id)
        .order('created_at', { ascending: false })
      
      const postUserIds = (postsData || []).map(p => p.user_id)
      let postProfilesById = {}
      
      if (postUserIds.length > 0) {
        const { data: postProfileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .in('id', postUserIds)
        
        postProfilesById = (postProfileData || []).reduce((acc, p) => {
          acc[p.id] = p
          return acc
        }, {})
      }
      
      const postsWithProfiles = (postsData || []).map(p => ({
        ...p,
        profile: postProfilesById[p.user_id] || null
      }))
      
      setPosts(postsWithProfiles)
      
      triggerRefetch()

    } catch (error) {
      console.error('Error creating fellowship:', error)
      setCreateError(t('fellowship.createError'))
    } finally {
      setCreating(false)
    }
  }
  
  const handleJoinWithCode = async () => {
    if (!inviteCode.trim() || !user?.id) return
    
    try {
      setJoining(true)
      setJoinError('')
      
      const code = inviteCode.trim().toUpperCase()
      const { data: memberId, error: memberError } = await supabase.rpc('join_fellowship_with_invite', {
        p_invite_code: code,
      })
      if (memberError) {
        if (/invalid or expired/i.test(memberError.message || '')) {
          setJoinError(t('fellowship.invalidInviteCode'))
          return
        }
        throw memberError
      }

      const { data: membership } = await supabase
        .from('fellowship_members')
        .select('fellowship_id')
        .eq('id', memberId)
        .maybeSingle()

      const { data: fellowshipData } = await supabase
        .from('fellowships')
        .select('*')
        .eq('id', membership?.fellowship_id)
        .maybeSingle()
      
      if (!fellowshipData) throw new Error('Fellowship not found')
      
      setInviteCode('')
      setShowJoinModal(false)
      // Set the fellowship directly and load its data
      setFellowship(fellowshipData)
      setView('inside')
      // Load members and posts for the fellowship
      const { data: membersData } = await supabase
        .from('fellowship_members')
        .select('user_id, role, joined_at')
        .eq('fellowship_id', fellowshipData.id)
      
      const userIds = (membersData || []).map(m => m.user_id)
      let profilesById = {}
      
      if (userIds.length > 0) {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url')
          .in('id', userIds)
        
        profilesById = (profileData || []).reduce((acc, p) => {
          acc[p.id] = p
          return acc
        }, {})
      }
      
      const membersWithProfiles = (membersData || []).map(m => ({
        ...m,
        profile: profilesById[m.user_id] || null
      }))
      
      setMembers(membersWithProfiles)
      
      const { data: postsData } = await supabase
        .from('fellowship_posts')
        .select('*')
        .eq('fellowship_id', fellowshipData.id)
        .order('created_at', { ascending: false })
      
      const postUserIds = (postsData || []).map(p => p.user_id)
      let postProfilesById = {}
      
      if (postUserIds.length > 0) {
        const { data: postProfileData } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .in('id', postUserIds)
        
        postProfilesById = (postProfileData || []).reduce((acc, p) => {
          acc[p.id] = p
          return acc
        }, {})
      }
      
      const postsWithProfiles = (postsData || []).map(p => ({
        ...p,
        profile: postProfilesById[p.user_id] || null
      }))
      
      setPosts(postsWithProfiles)
      
      triggerRefetch()
      
    } catch (error) {
      console.error('Error joining fellowship:', error)
      setJoinError(t('fellowship.joinError'))
    } finally {
      setJoining(false)
    }
  }
  
  const handleCreatePost = async () => {
    if (!postContent.trim() || !fellowship?.id || !user?.id) return
    
    try {
      setPosting(true)
      setPostError('')
      
      const { data: newPost, error: postError } = await supabase
        .from('fellowship_posts')
        .insert({
          fellowship_id: fellowship.id,
          user_id: user.id,
          content: postContent.trim(),
          post_type: postType,
        })
        .select()
        .maybeSingle()
      
      if (postError) throw postError
      
      const postWithProfile = {
        ...newPost,
        profile: profile || null
      }
      
      setPosts(prev => [postWithProfile, ...prev])
      setPostContent('')
      setPostType('general')
      setShowPostModal(false)
      
    } catch (error) {
      console.error('Error creating post:', error)
      setPostError(t('fellowship.postError'))
    } finally {
      setPosting(false)
    }
  }
  
  const handleGenerateInvite = async () => {
    if (!fellowship?.id || !user?.id) return
    
    try {
      setGeneratingInvite(true)
      setGeneratedInviteCode('')
      
      const { data: code, error: inviteError } = await supabase.rpc('create_fellowship_invite', {
        p_fellowship_id: fellowship.id,
      })
      
      if (inviteError) throw inviteError
      
      setGeneratedInviteCode(code || '')
      setShowInviteModal(true)
      
    } catch (error) {
      console.error('Error generating invite:', error)
    } finally {
      setGeneratingInvite(false)
    }
  }
  
  const handleCopyInviteLink = () => {
    const link = `https://abidinganchor.com/join/${generatedInviteCode}`
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  
  const emailLocalPart = (email) => {
    if (!email || typeof email !== 'string') return ''
    const i = email.indexOf('@')
    return i > 0 ? email.slice(0, i).trim() : ''
  }

  /**
   * Public labels for fellowship UI: display_name first (never use full_name).
   * Optional auth user used only to derive email local-part for the signed-in member/author.
   */
  const resolvePublicDisplayLabel = (profile, authUserForSelfEmail = null) => {
    const p = profile || {}
    const display = typeof p.display_name === 'string' ? p.display_name.trim() : ''
    if (display) return display
    const uname = typeof p.username === 'string' ? p.username.trim() : ''
    if (uname) return uname
    const fromProfileEmail = emailLocalPart(p.email)
    if (fromProfileEmail) return fromProfileEmail
    if (
      authUserForSelfEmail?.email &&
      (!p.id || p.id === authUserForSelfEmail.id)
    ) {
      const fromAuthEmail = emailLocalPart(authUserForSelfEmail.email)
      if (fromAuthEmail) return fromAuthEmail
    }
    return t('fellowship.member')
  }

  const getDisplayName = (profile, authorUserId) =>
    resolvePublicDisplayLabel(
      profile,
      authorUserId === user?.id ? user : null,
    )

  const getMemberDisplayName = (member) =>
    resolvePublicDisplayLabel(
      member?.profile,
      member?.user_id === user?.id ? user : null,
    )

  const getNameStyle = (profile) => membershipNameStyle(profile, { fallback: 'inherit' })
  
  const handleProfileTap = async (userId) => {
    if (!userId) return
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, username, avatar_url, reading_streak, lessons_completed, created_at, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      setProfileData(data)
      setShowProfileModal(userId)
    } catch (err) {
      console.error('Error fetching profile:', err)
    }
  }
  
  const handleDeleteGroup = async () => {
    if (!fellowship?.id) return
    try {
      setDeletingGroup(true)

      console.log('Starting delete for fellowship:', fellowship.id, 'name:', fellowship.name)
      
      // Delete all posts
      const { error: postsError } = await supabase
        .from('fellowship_posts')
        .delete()
        .eq('fellowship_id', fellowship.id)
      
      if (postsError) {
        console.error('Failed to delete posts:', postsError)
        throw postsError
      }
      console.log('Posts deleted successfully')
      
      // Delete all members
      const { error: membersError } = await supabase
        .from('fellowship_members')
        .delete()
        .eq('fellowship_id', fellowship.id)
      
      if (membersError) {
        console.error('Failed to delete members:', membersError)
        throw membersError
      }
      console.log('Members deleted successfully')
      
      // Delete the fellowship
      const { error: fellowshipError } = await supabase
        .from('fellowships')
        .delete()
        .eq('id', fellowship.id)
      
      if (fellowshipError) {
        console.error('Failed to delete fellowship:', fellowshipError)
        throw fellowshipError
      }
      console.log('Fellowship deleted successfully from Supabase')
      
      // Immediately add to deleted IDs set to prevent restoration
      addDeletedFellowshipId(fellowship.id)
      
      // Filter deleted fellowship from local fellowships array
      removeFellowship(fellowship.id)
      
      // Update local state immediately BEFORE any refetch
      setFellowship(null)
      setMembers([])
      setPosts([])
      setView('none')
      
      setShowDeleteConfirm(false)
      setShowDeleteMenu(false)
      
      // No refetch after delete - local state + deletedFellowshipIdsRef is sufficient
      
      // Show toast
      const toast = document.createElement('div')
      toast.textContent = t('fellowship.groupDeleted')
      toast.style.cssText = `
        position: fixed;
        bottom: 100px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(212,168,67,0.95);
        color: #281a16;
        padding: 12px 24px;
        borderRadius: 12px;
        fontSize: 14px;
        fontWeight: 600;
        zIndex: 2000;
        animation: fadeIn 0.3s ease-out;
      `
      document.body.appendChild(toast)
      setTimeout(() => {
        toast.remove()
      }, 3000)
    } catch (err) {
      console.error('Error deleting group:', err)
      // Show error toast
      const toast = document.createElement('div')
      toast.textContent = t('fellowship.deleteError')
      toast.style.cssText = `
        position: fixed;
        bottom: 100px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(220,38,38,0.95);
        color: white;
        padding: 12px 24px;
        borderRadius: 12px;
        fontSize: 14px;
        fontWeight: 600;
        zIndex: 2000;
      `
      document.body.appendChild(toast)
      setTimeout(() => {
        toast.remove()
      }, 3000)
    } finally {
      setDeletingGroup(false)
    }
  }
  
  const handleRemoveMember = async (memberId, memberName) => {
    if (!fellowship?.id || !memberId) return
    try {
      setRemovingMember(true)
      
      await supabase
        .from('fellowship_members')
        .delete()
        .eq('fellowship_id', fellowship.id)
        .eq('user_id', memberId)
      
      setShowRemoveConfirm(null)
      
      // Update members list
      setMembers(prev => prev.filter(m => m.user_id !== memberId))
      
      // Show toast
      const toast = document.createElement('div')
      toast.textContent = t('fellowship.memberRemoved', { name: memberName })
      toast.style.cssText = `
        position: fixed;
        bottom: 100px;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(212,168,67,0.95);
        color: #281a16;
        padding: 12px 24px;
        borderRadius: 12px;
        fontSize: 14px;
        fontWeight: 600;
        zIndex: 2000;
        animation: fadeIn 0.3s ease-out;
      `
      document.body.appendChild(toast)
      setTimeout(() => {
        toast.remove()
      }, 3000)
    } catch (err) {
      console.error('Error removing member:', err)
    } finally {
      setRemovingMember(false)
    }
  }
  
  const isAdmin = members.some(m => m.user_id === user?.id && m.role === 'admin')
  
  const getInitials = (name) => {
    return name?.charAt(0)?.toUpperCase() || 'A'
  }
  
  const formatDate = (dateString) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now - date
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)
    
    if (diffMins < 1) return t('fellowship.justNow')
    if (diffMins < 60) return t('fellowship.minutesAgo', { n: diffMins })
    if (diffHours < 24) return t('fellowship.hoursAgo', { n: diffHours })
    if (diffDays < 7) return t('fellowship.daysAgo', { n: diffDays })
    return date.toLocaleDateString()
  }
  
  const handleReaction = async (postId, reactionType) => {
    let oldUserReaction = null
    
    // Optimistic update
    setPostReactions(prev => {
      const reactions = prev[postId] || { praying: 0, fire: 0, love: 0, amen: 0, pray: 0, userReaction: null, hasPrayed: false }
      const newReactions = { ...reactions }
      
      // If user is un-reacting
      if (reactions.userReaction === reactionType) {
        newReactions[reactionType]--
        newReactions.userReaction = null
        if (reactionType === 'pray') newReactions.hasPrayed = false
      } else {
        // If user is changing reaction or adding new reaction
        if (reactions.userReaction) {
          newReactions[reactions.userReaction]--
        }
        newReactions[reactionType]++
        newReactions.userReaction = reactionType
        if (reactionType === 'pray') newReactions.hasPrayed = true
      }
      return { ...prev, [postId]: newReactions }
    })
    
    try {
      if (oldUserReaction === reactionType) {
        // Remove reaction
        await supabase
          .from('fellowship_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
          .eq('reaction_type', reactionType)
      } else {
        // Add or change reaction
        // First, remove existing reaction if any
        await supabase
          .from('fellowship_reactions')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id)
        
        // Then, insert new reaction
        await supabase
          .from('fellowship_reactions')
          .insert({
            post_id: postId,
            user_id: user.id,
            reaction_type: reactionType,
          })
      }
    } catch (error) {
      console.error('Error handling reaction:', error)
      // Revert optimistic update on error
      setPostReactions(prev => ({ ...prev, [postId]: oldUserReaction }))
    }
  }

  // Chat message handlers
  const handleSendMessage = async () => {
    if (!messageInput.trim() || !fellowship?.id || !user?.id) return
    try {
      setSendingMessage(true)
      await supabase
        .from('fellowship_messages')
        .insert({
          fellowship_id: fellowship.id,
          user_id: user.id,
          content: messageInput.trim(),
        })
      setMessageInput('')
    } catch (error) {
      console.error('Error sending message:', error)
    } finally {
      setSendingMessage(false)
    }
  }

  const handleMessageReaction = async (messageId, reactionType) => {
    setMessageReactions(prev => {
      const reactions = prev[messageId] || { praying: 0, fire: 0, love: 0, amen: 0, userReaction: null }
      const newReactions = { ...reactions }
      if (reactions.userReaction === reactionType) {
        newReactions[reactionType]--
        newReactions.userReaction = null
      } else {
        if (reactions.userReaction) newReactions[reactions.userReaction]--
        newReactions[reactionType]++
        newReactions.userReaction = reactionType
      }
      return { ...prev, [messageId]: newReactions }
    })

    try {
      await supabase.from('fellowship_message_reactions').delete()
        .eq('message_id', messageId).eq('user_id', user.id)

      const currentReaction = messageReactions[messageId]?.userReaction
      if (currentReaction !== reactionType) {
        await supabase.from('fellowship_message_reactions').insert({
          message_id: messageId,
          user_id: user.id,
          reaction_type: reactionType,
        })
      }
    } catch (error) {
      console.error('Error handling message reaction:', error)
    }
  }

  // Modals
  const createFellowshipModal = createPortal(
    <div className="sanctuary-fellowship-scrim">
      <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
        <h2>{t('fellowship.createFellowship')}</h2>
        <p>{t('fellowship.createFellowshipDescription')}</p>
        <input
          type="text"
          placeholder={t('fellowship.namePlaceholder')}
          aria-label={t('fellowship.namePlaceholder')}
          value={fellowshipName}
          onChange={(e) => setFellowshipName(e.target.value)}
        />
        <textarea
          placeholder={t('fellowship.descriptionPlaceholder')}
          aria-label={t('fellowship.descriptionPlaceholder')}
          value={fellowshipDescription}
          onChange={(e) => setFellowshipDescription(e.target.value)}
        />
        <label>
          {t('fellowship.kindLabel')}
          <select value={fellowshipKind} onChange={(e) => setFellowshipKind(e.target.value)}>
            <option value="fellowship">{t('fellowship.kindFellowship')}</option>
            <option value="bible_study">{t('fellowship.kindBibleStudy')}</option>
            <option value="prayer">{t('fellowship.kindPrayer')}</option>
          </select>
        </label>
        <textarea
          placeholder={t('fellowship.rulesPlaceholder')}
          aria-label={t('fellowship.rulesPlaceholder')}
          value={fellowshipRules}
          onChange={(e) => setFellowshipRules(e.target.value.slice(0, 1000))}
          rows="3"
        />
        {createError && <p className="text-red-500 mb-4">{createError}</p>}
        <div className="flex justify-end space-x-3">
          <button
            onClick={() => setView('none')}
            className="sanctuary-fellowship-quiet"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleCreateFellowship}
            disabled={creating || !fellowshipName.trim()}
            className="sanctuary-button-gold"
          >
            {creating ? t('common.creating') : t('fellowship.create')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )

  const joinFellowshipModal = createPortal(
    <div className="sanctuary-fellowship-scrim">
      <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
        <h2>{t('fellowship.joinFellowship')}</h2>
        <p>{t('fellowship.joinFellowshipDescription')}</p>
        <input
          type="text"
          placeholder={t('fellowship.inviteCodePlaceholder')}
          aria-label={t('fellowship.inviteCodePlaceholder')}
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value)}
        />
        {joinError && <p className="text-red-500 mb-4">{joinError}</p>}
        <div className="flex justify-end space-x-3">
          <button
            onClick={() => setShowJoinModal(false)}
            className="sanctuary-fellowship-quiet"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleJoinWithCode}
            disabled={joining || !inviteCode.trim()}
            className="sanctuary-button-gold"
          >
            {joining ? t('common.joining') : t('fellowship.join')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )

  const inviteMembersModal = createPortal(
    <div className="sanctuary-fellowship-scrim">
      <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-4">{t('fellowship.inviteMembers')}</h2>
        <p className="text-gray-600 dark:text-gray-300 mb-4">{t('fellowship.inviteMembersDescription')}</p>
        {generatedInviteCode ? (
          <div className="mb-4">
            <p className="text-gray-700 dark:text-gray-200 mb-2 font-medium">{t('fellowship.inviteCode')}:</p>
            <div className="sanctuary-fellowship-code">
              <code className="flex-grow text-gray-900 dark:text-white text-lg font-mono truncate">{generatedInviteCode}</code>
              <button
                onClick={handleCopyInviteLink}
                className="sanctuary-button-gold"
              >
                {copied ? t('common.copied') : t('common.copy')}
              </button>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">{t('fellowship.inviteCodeShareInstruction')}</p>
          </div>
        ) : (
          <button
            onClick={handleGenerateInvite}
            disabled={generatingInvite}
            className="sanctuary-button-gold"
          >
            {generatingInvite ? t('fellowship.generatingCode') : t('fellowship.generateInviteCode')}
          </button>
        )}
        {isAdmin && inviteRows.length > 0 ? (
          <div className="mt-4 text-left">
            <p className="mb-2">{t('fellowship.manageInvites')}</p>
            {inviteRows.map((invite) => (
              <div key={invite.id} className="flex items-center justify-between gap-2 mb-2">
                <code>{invite.invite_code}</code>
                <button
                  type="button"
                  className="sanctuary-fellowship-quiet"
                  onClick={async () => {
                    await supabase.rpc('revoke_fellowship_invite', { p_invite_id: invite.id })
                    setInviteRows((current) => current.filter((row) => row.id !== invite.id))
                  }}
                >
                  {t('fellowship.revokeInvite')}
                </button>
              </div>
            ))}
          </div>
        ) : null}
        
        <div className="flex justify-end space-x-3 mt-4">
          <button
            onClick={() => setShowInviteModal(false)}
            className="sanctuary-fellowship-quiet"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )

  const createPostModal = createPortal(
    <div className="sanctuary-fellowship-scrim">
      <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-4">{t('fellowship.createPost')}</h2>
        <textarea
          className="w-full p-3 mb-4 bg-gray-100 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-yellow-500"
          placeholder={t('fellowship.postContentPlaceholder')}
          value={postContent}
          onChange={(e) => setPostContent(e.target.value)}
          rows="5"
        />
        <div className="mb-4">
          <label className="block text-gray-700 dark:text-gray-300 text-sm font-bold mb-2">{t('fellowship.postType')}:</label>
          <div className="flex flex-wrap gap-2">
            {POST_TYPES.map((type) => (
              <button
                key={type.id}
                onClick={() => setPostType(type.id)}
                className="sanctuary-fellowship-type" aria-pressed={postType === type.id}
              >
                <type.Icon size={14} aria-hidden="true" /> {type.label}
              </button>
            ))}
          </div>
        </div>
        {postError && <p className="text-red-500 mb-4">{postError}</p>}
        <div className="flex justify-end space-x-3">
          <button
            onClick={() => setShowPostModal(false)}
            className="sanctuary-fellowship-quiet"
          >
            {t('common.cancel')}
          </button>
          <button
            onClick={handleCreatePost}
            disabled={posting || !postContent.trim()}
            className="sanctuary-button-gold"
          >
            {posting ? t('common.posting') : t('fellowship.post')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )

  const profileModal = createPortal(
    showProfileModal && profileData ? (
      <div className="sanctuary-fellowship-scrim">
        <style>{SHIMMER_KEYFRAMES}</style>
        <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
          <div className="flex items-center mb-4">
            <div className="w-16 h-16 rounded-full bg-yellow-200 dark:bg-yellow-700 flex items-center justify-center text-3xl font-bold text-yellow-800 dark:text-yellow-200 mr-4">
              {getInitials(getDisplayName(profileData))}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-800 dark:text-white" style={getNameStyle(profileData)}>{getDisplayName(profileData)}</h2>
              {profileData.username && (
                <p className="text-gray-600 dark:text-gray-400">@{profileData.username}</p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-sm">{t('profile.joined')}</p>
              <p className="text-gray-800 dark:text-gray-200">{new Date(profileData.created_at).toLocaleDateString()}</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-sm">{t('profile.lessonsCompleted')}</p>
              <p className="text-gray-800 dark:text-gray-200">{profileData.lessons_completed}</p>
            </div>
            <div>
              <p className="text-gray-500 dark:text-gray-400 text-sm">{t('profile.readingStreak')}</p>
              <p className="text-gray-800 dark:text-gray-200">{profileData.reading_streak} {t('profile.days')}</p>
            </div>
          </div>
          <button
            onClick={() => setShowProfileModal(null)}
            className="sanctuary-button-gold"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    ) : null,
    document.body
  )

  const deleteGroupConfirmModal = createPortal(
    showDeleteConfirm && fellowship ? (
      <div 
        onClick={() => setShowDeleteConfirm(false)}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.7)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          zIndex: 50,
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            background: '#211b20',
            backdropFilter: 'blur(20px)',
            border: isDaytime ? '1px solid rgba(0, 0, 0, 0.1)' : '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '16px',
            padding: '24px',
            width: '100%',
            maxWidth: '400px',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
          }}
        >
          <h2 style={{
            fontSize: '20px',
            fontWeight: '700',
            color: '#DC2626',
            marginBottom: '12px',
          }}>
            {t('fellowship.deleteGroupConfirmTitle')}
          </h2>
          <p style={{
            fontSize: '14px',
            color: isDaytime ? '#4B5563' : 'rgba(255, 255, 255, 0.8)',
            marginBottom: '20px',
            lineHeight: '1.5',
          }}>
            Are you sure you want to delete this fellowship? This cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
            <button
              onClick={() => setShowDeleteConfirm(false)}
              style={{
                padding: '10px 20px',
                borderRadius: '12px',
                color: isDaytime ? '#4B5563' : 'rgba(255, 255, 255, 0.8)',
                background: isDaytime ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.1)',
                border: isDaytime ? '1px solid rgba(0, 0, 0, 0.1)' : '1px solid rgba(255, 255, 255, 0.15)',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: '500',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.target.style.background = isDaytime ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.15)'
              }}
              onMouseLeave={(e) => {
                e.target.style.background = isDaytime ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.1)'
              }}
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleDeleteGroup}
              disabled={deletingGroup}
              style={{
                padding: '10px 20px',
                borderRadius: '12px',
                background: deletingGroup ? 'rgba(220, 38, 38, 0.5)' : 'linear-gradient(135deg, #DC2626, #EF4444)',
                color: '#FFFFFF',
                border: 'none',
                cursor: deletingGroup ? 'not-allowed' : 'pointer',
                fontSize: '14px',
                fontWeight: '600',
                transition: 'all 0.2s ease',
                opacity: deletingGroup ? 0.6 : 1,
                boxShadow: deletingGroup ? 'none' : '0 4px 12px rgba(220, 38, 38, 0.3)',
              }}
            >
              {deletingGroup ? t('common.deleting') : t('common.delete')}
            </button>
          </div>
        </div>
      </div>
    ) : null,
    document.body
  )

  const removeMemberConfirmModal = createPortal(
    showRemoveConfirm && fellowship ? (
      <div className="sanctuary-fellowship-scrim">
        <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
          <h2 className="text-2xl font-bold text-red-600 mb-4">{t('fellowship.removeMemberConfirmTitle')}</h2>
          <p className="text-gray-600 dark:text-gray-300 mb-4">{t('fellowship.removeMemberConfirmDescription', { memberName: getMemberDisplayName(members.find(m => m.user_id === showRemoveConfirm)) })}</p>
          <div className="flex justify-end space-x-3">
            <button
              onClick={() => setShowRemoveConfirm(null)}
              className="sanctuary-fellowship-quiet"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={() => handleRemoveMember(showRemoveConfirm, getMemberDisplayName(members.find(m => m.user_id === showRemoveConfirm)))}
              disabled={removingMember}
              className="sanctuary-fellowship-danger"
            >
              {removingMember ? t('common.removing') : t('common.remove')}
            </button>
          </div>
        </div>
      </div>
    ) : null,
    document.body
  )

  return (
    <main className="content-scroll sanctuary-fellowship">
      {view === 'none' && (
        <>
        <section className="sanctuary-fellowship-hero" aria-labelledby="sanctuary-fellowship-title">
          <img
            className="sanctuary-fellowship-hero-image"
            src={`${import.meta.env.BASE_URL}images/sanctuary-fellowship.webp`}
            alt=""
            fetchPriority="high"
            width="1600"
            height="900"
          />
          <div className="sanctuary-fellowship-hero-copy">
            <p className="sanctuary-hero-kicker">{t('fellowship.title')}</p>
            <h1 id="sanctuary-fellowship-title">{t('fellowship.title')}</h1>
            <p className="sanctuary-fellowship-lede">{t('fellowship.subtitle')}</p>
          </div>
        </section>
        <div className="sanctuary-fellowship-landing">
          <SanctuaryNavCard
            icon={BookOpen}
            title={t('communityHub.title')}
            description={t('fellowship.communityDesc')}
            onClick={() => navigate('/community')}
          />

          {fellowships.length > 0 && (
            <div className="sanctuary-fellowship-groups">
              <h2>{t('fellowship.yourFellowships')}</h2>
              {fellowships.map((group) => (
                <SanctuaryNavCard
                  key={group.id}
                  icon={Users}
                  title={group.name}
                  description={`${t(`communityHub.groupKind.${group.kind || 'fellowship'}`)}${group.description ? ` · ${group.description}` : ''}`}
                  onClick={() => selectFellowship(group.id)}
                />
              ))}
            </div>
          )}

          <button type="button" className="sanctuary-fellowship-primary" onClick={() => setView('create')}>
            {t('fellowship.createFellowship')}
          </button>
          <button type="button" className="sanctuary-fellowship-secondary" onClick={() => setShowJoinModal(true)}>
            {t('fellowship.joinWithCode')}
          </button>

          <blockquote className="sanctuary-fellowship-verse">
            {communityVerseLoading ? t('common.loading') : communityVerseText}
            <cite>Matthew 18:20</cite>
          </blockquote>
        </div>
        </>
      )}
      {view === 'create' && (
        <div className="flex flex-col items-center justify-center h-full p-4 text-center">
          {createFellowshipModal}
        </div>
      )}

      {showDetails && fellowship ? createPortal(
        <div className="sanctuary-fellowship-scrim">
          <div className="sanctuary-fellowship-dialog" role="dialog" aria-modal="true">
            <h2>{t('fellowship.groupDetails')}</h2>
            <input value={fellowshipName} onChange={(event) => setFellowshipName(event.target.value)} aria-label={t('fellowship.namePlaceholder')} />
            <textarea value={fellowshipDescription} onChange={(event) => setFellowshipDescription(event.target.value)} aria-label={t('fellowship.descriptionPlaceholder')} />
            <textarea value={fellowshipRules} onChange={(event) => setFellowshipRules(event.target.value.slice(0, 1000))} aria-label={t('fellowship.rulesLabel')} />
            <select value={fellowshipKind} onChange={(event) => setFellowshipKind(event.target.value)} aria-label={t('fellowship.kindLabel')}>
              <option value="fellowship">{t('fellowship.kindFellowship')}</option>
              <option value="bible_study">{t('fellowship.kindBibleStudy')}</option>
              <option value="prayer">{t('fellowship.kindPrayer')}</option>
            </select>
            <div className="flex justify-end space-x-3 mt-4">
              <button type="button" className="sanctuary-fellowship-quiet" onClick={() => setShowDetails(false)}>{t('common.cancel')}</button>
              <button type="button" className="sanctuary-button-gold" onClick={async () => {
                const { error: detailError } = await supabase.rpc('update_fellowship_details', {
                  p_fellowship_id: fellowship.id,
                  p_name: fellowshipName.trim(),
                  p_description: fellowshipDescription.trim(),
                  p_rules: fellowshipRules.trim(),
                  p_kind: fellowshipKind,
                })
                if (detailError) {
                  setCreateError(detailError.message)
                  return
                }
                setFellowship({
                  ...fellowship,
                  name: fellowshipName.trim() || fellowship.name,
                  description: fellowshipDescription.trim(),
                  rules: fellowshipRules.trim(),
                  kind: fellowshipKind,
                })
                setShowDetails(false)
              }}>{t('fellowship.saveDetails')}</button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}
      {showJoinModal && joinFellowshipModal}
      {showInviteModal && inviteMembersModal}
      {showPostModal && createPostModal}
      {showProfileModal && profileModal}
      {showDeleteConfirm && deleteGroupConfirmModal}
      {showRemoveConfirm && removeMemberConfirmModal}

      {view === 'inside' && fellowship && (
        <div className="sanctuary-fellowship-room">
          <header className="sanctuary-fellowship-room-bar">
            <button type="button" className="sanctuary-fellowship-icon" onClick={() => setView('none')} aria-label={t('journal.backStep')}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <h1>{fellowship.name}</h1>
            <div style={{ position: 'relative', display: 'flex' }}>
              {activeTab === 'chat' && (
                <button type="button" className="sanctuary-fellowship-icon" onClick={() => setShowChatSearch(!showChatSearch)} aria-label={t('journal.searchAria')}>
                  <Search size={18} aria-hidden="true" />
                </button>
              )}
              <button type="button" className="sanctuary-fellowship-icon" onClick={() => setShowDeleteMenu(!showDeleteMenu)} aria-label={t('nav.more')} aria-expanded={showDeleteMenu}>
                <MoreHorizontal size={20} aria-hidden="true" />
              </button>
              {showDeleteMenu && (
                <div className="sanctuary-fellowship-menu">
                  {isAdmin && (
                    <button type="button" onClick={() => { setShowInviteModal(true); setShowDeleteMenu(false) }}>
                      {t('fellowship.inviteMembers')}
                    </button>
                  )}
                  {isAdmin && (
                    <button type="button" onClick={() => {
                      setFellowshipName(fellowship.name || '')
                      setFellowshipDescription(fellowship.description || '')
                      setFellowshipRules(fellowship.rules || '')
                      setFellowshipKind(fellowship.kind || 'fellowship')
                      setShowDetails(true)
                      setShowDeleteMenu(false)
                    }}>
                      {t('fellowship.groupDetails')}
                    </button>
                  )}
                  {isAdmin && (
                    <button type="button" data-danger onClick={() => { setShowDeleteConfirm(true); setShowDeleteMenu(false) }}>
                      {t('fellowship.deleteGroup')}
                    </button>
                  )}
                </div>
              )}
            </div>
          </header>

          <div className="sanctuary-fellowship-tabs">
            <button type="button" aria-selected={activeTab === 'posts'} onClick={() => setActiveTab('posts')}>
              <MessageCircle size={16} aria-hidden="true" />
              Posts
            </button>
            <button type="button" aria-selected={activeTab === 'chat'} onClick={() => setActiveTab('chat')}>
              <MessagesSquare size={16} aria-hidden="true" />
              Chat
            </button>
          </div>

          <div style={{ display: activeTab === 'posts' ? 'block' : 'none' }}>
            <div className="sanctuary-fellowship-panel">
              <h2>{t('fellowship.membersLabel')} ({members.length})</h2>
              <div className="sanctuary-fellowship-members">
                {members.map((member) => (
                  <div key={member.user_id} className="sanctuary-fellowship-member" onClick={() => handleProfileTap(member.user_id)}>
                    <span className="sanctuary-fellowship-avatar">{getInitials(getMemberDisplayName(member))}</span>
                    <span>{getMemberDisplayName(member)}</span>
                    {member.role === 'admin' && <span className="sanctuary-fellowship-admin">{t('fellowship.admin')}</span>}
                    {isAdmin && member.user_id !== user?.id && (
                      <button
                        type="button"
                        className="sanctuary-fellowship-icon"
                        aria-label={t('common.remove')}
                        onClick={(event) => { event.stopPropagation(); setShowRemoveConfirm(member.user_id) }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <SanctuaryPanel className="sanctuary-fellowship-verse-card">
                <h2>{t('fellowship.rulesLabel')}</h2>
                <p>{fellowship.rules || t('fellowship.noRules')}</p>
              </SanctuaryPanel>
              <SanctuaryPanel className="sanctuary-fellowship-verse-card">
                <h2>{t('fellowship.communityVerseLabel')}</h2>
                <p>{communityVerseLoading ? t('common.loading') : `"${communityVerseText}"`}</p>
              </SanctuaryPanel>
              <button type="button" className="sanctuary-fellowship-primary sanctuary-fellowship-share" onClick={() => setShowPostModal(true)}>
                {t('fellowship.shareUpdate')}
              </button>
            </div>
            <div className="sanctuary-fellowship-feed">
              {posts.length === 0 && <p className="sanctuary-fellowship-empty">{t('fellowship.noPosts')}</p>}
              {posts.map((post) => (
                <article key={post.id} className="sanctuary-fellowship-post">
                  <div className="sanctuary-fellowship-post-top">
                    <span className="sanctuary-fellowship-avatar">{getInitials(getDisplayName(post.profile, post.user_id))}</span>
                    <div>
                      <strong style={getNameStyle(post.profile)}>{getDisplayName(post.profile, post.user_id)}</strong>
                      <p>{formatDate(post.created_at)}</p>
                    </div>
                  </div>
                  <p>{post.content}</p>
                  <div className="sanctuary-fellowship-post-actions">
                    <div>
                      {REACTION_TYPES.map((reactionType) => {
                        const count = postReactions[post.id]?.[reactionType.id] || 0
                        const userReacted = postReactions[post.id]?.userReaction === reactionType.id
                        return (
                          <button
                            key={reactionType.id}
                            type="button"
                            className="sanctuary-fellowship-react"
                            data-active={userReacted || undefined}
                            aria-label={reactionType.label}
                            aria-pressed={userReacted}
                            onClick={() => handleReaction(post.id, reactionType.id)}
                          >
                            <reactionType.Icon size={15} aria-hidden="true" />
                            {count > 0 ? <span>{count}</span> : null}
                          </button>
                        )
                      })}
                    </div>
                    <span>{t('fellowship.comments', { count: postComments[post.id]?.length || 0 })}</span>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div style={{ display: activeTab === 'chat' ? 'flex' : 'none', flexDirection: 'column', minHeight: '50vh' }}>
            <p className="sanctuary-fellowship-empty">{t('fellowship.groupConversation')}</p>
            {showChatSearch && (
              <div className="sanctuary-fellowship-search">
                <input
                  type="search"
                  placeholder="Search messages..."
                  value={chatSearch}
                  onChange={(event) => setChatSearch(event.target.value)}
                />
                {chatSearch ? (
                  <button type="button" className="sanctuary-fellowship-icon" onClick={() => setChatSearch('')} aria-label={t('common.close')}>
                    <X size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            )}
            <div ref={messagesContainerRef} className="sanctuary-fellowship-thread" style={{ flex: 1, overflowY: 'auto' }}>
              {messages
                .filter((msg) => (chatSearch ? msg.content.toLowerCase().includes(chatSearch.toLowerCase()) : true))
                .map((msg, index, arr) => {
                  const isOwn = msg.user_id === user?.id
                  const prevMsg = arr[index - 1]
                  const isSameAuthor = prevMsg && prevMsg.user_id === msg.user_id
                  const displayName = getDisplayName(msg.profile, msg.user_id)
                  const reactions = messageReactions[msg.id] || {}
                  return (
                    <div key={msg.id} style={{ marginTop: isSameAuthor ? 2 : 12 }}>
                      {!isSameAuthor && !isOwn && (
                        <button type="button" className="sanctuary-fellowship-member" onClick={() => handleProfileTap(msg.user_id)}>
                          <span className="sanctuary-fellowship-avatar">{getInitials(displayName)}</span>
                          <span style={getNameStyle(msg.profile)}>{displayName}</span>
                        </button>
                      )}
                      <div style={{ display: 'flex', justifyContent: isOwn ? 'flex-end' : 'flex-start' }}>
                        <div className="sanctuary-fellowship-bubble" data-own={isOwn || undefined}>
                          {msg.content}
                          <small>{formatDate(msg.created_at)}</small>
                        </div>
                      </div>
                      <div className="sanctuary-fellowship-members" style={{ justifyContent: isOwn ? 'flex-end' : 'flex-start' }}>
                        {REACTION_TYPES.map((rt) => {
                          const count = reactions[rt.id] || 0
                          const userReacted = reactions.userReaction === rt.id
                          if (count === 0 && !userReacted) return null
                          return (
                            <button
                              key={rt.id}
                              type="button"
                              className="sanctuary-fellowship-react"
                              data-active={userReacted || undefined}
                              aria-label={rt.label}
                              onClick={() => handleMessageReaction(msg.id, rt.id)}
                            >
                              <rt.Icon size={13} aria-hidden="true" />
                              <span>{count}</span>
                            </button>
                          )
                        })}
                        <button type="button" className="sanctuary-fellowship-react" aria-label="React" onClick={(event) => handleReactionPickerOpen(event, msg.id)}>+</button>
                      </div>
                    </div>
                  )
                })}
              {messages.filter((msg) => (chatSearch ? msg.content.toLowerCase().includes(chatSearch.toLowerCase()) : true)).length === 0 && (
                <p className="sanctuary-fellowship-empty">{chatSearch ? `No messages found for "${chatSearch}"` : 'No messages yet.'}</p>
              )}
              <div ref={messagesEndRef} />
            </div>
            {showScrollToBottom && (
              <button type="button" className="sanctuary-fellowship-secondary" onClick={scrollToBottom}>New messages</button>
            )}
            {showReactionPicker && (
              <div className="sanctuary-fellowship-scrim" style={{ background: 'transparent' }} onClick={() => setShowReactionPicker(false)}>
                <div
                  className="sanctuary-fellowship-pop"
                  style={{ position: 'absolute', top: reactionPickerPosition.top, left: reactionPickerPosition.left, display: 'flex', gap: 6, padding: 8, borderRadius: 14 }}
                  onClick={(event) => event.stopPropagation()}
                >
                  {REACTION_EMOJIS.map((emoji) => (
                    <button key={emoji} type="button" className="sanctuary-fellowship-icon" onClick={() => handleReactionEmojiSelect(emoji)}>{emoji}</button>
                  ))}
                </div>
              </div>
            )}
            {showEmojiPicker && (
              <div className="sanctuary-fellowship-picker" style={{ height: 220, overflow: 'auto', padding: 8 }}>
                {Object.entries(INPUT_EMOJIS).map(([category, emojis]) => (
                  <div key={category} id={`emoji-category-${category}`}>
                    <p>{category}</p>
                    {emojis.map((emoji, index) => (
                      <button key={emoji + index} type="button" className="sanctuary-fellowship-icon" onClick={() => handleEmojiInsert(emoji)}>{emoji}</button>
                    ))}
                  </div>
                ))}
              </div>
            )}
            <div className="sanctuary-fellowship-composer">
              <textarea
                ref={messageInputRef}
                placeholder="Message the fellowship..."
                value={messageInput}
                rows={1}
                onChange={(event) => setMessageInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    handleSendMessage()
                  }
                }}
              />
              <button type="button" className="sanctuary-fellowship-icon" aria-pressed={showEmojiPicker} aria-label="Emoji" onClick={() => setShowEmojiPicker(!showEmojiPicker)}>
                <Smile size={18} aria-hidden="true" />
              </button>
              <button type="button" className="sanctuary-fellowship-send" aria-label="Send" onClick={handleSendMessage} disabled={sendingMessage || !messageInput.trim()}>
                <Send size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
