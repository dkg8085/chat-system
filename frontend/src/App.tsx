import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import { io, Socket } from 'socket.io-client'
import './chat.css'

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5000'

type User = { id: number; name: string; email: string }
type DirectoryUser = Pick<User, 'id' | 'name'>
type Chat = { chatId: number; type: 'direct' | 'group'; name: string | null; memberIds: number[] }
type Message = {
  id: string
  chatId: number
  senderId: number
  text: string
  timestamp: string | null
  edited?: boolean
  deleted?: boolean
}
type Auth = { user: User; token: string }

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'U'

const errorMessage = (error: unknown, fallback: string) =>
  axios.isAxiosError<{ message?: string }>(error)
    ? error.response?.data?.message ?? fallback
    : fallback

function App() {
  const [auth, setAuth] = useState<Auth | null>(() => {
    const saved = localStorage.getItem('chat-auth')
    return saved ? JSON.parse(saved) as Auth : null
  })
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [chats, setChats] = useState<Chat[]>([])
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([])
  const [directoryLoaded, setDirectoryLoaded] = useState(false)
  const [userSearch, setUserSearch] = useState('')
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedGroupUserIds, setSelectedGroupUserIds] = useState<number[]>([])
  const [isGroup, setIsGroup] = useState(false)
  const [chatName, setChatName] = useState('')
  const [activeChat, setActiveChat] = useState<number | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [socketConnected, setSocketConnected] = useState(false)
  const socketRef = useRef<Socket | null>(null)
  const activeChatRef = useRef<number | null>(null)

  const token = auth?.token
  const api = useMemo(
    () => axios.create({
      baseURL: API_URL,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    }),
    [token],
  )

  useEffect(() => {
    activeChatRef.current = activeChat
  }, [activeChat])

  useEffect(() => {
    if (!auth) return
    let cancelled = false

    Promise.all([
      api.get<Chat[]>(`/user/${auth.user.id}/chats`),
      api.get<DirectoryUser[]>('/user/directory'),
    ]).then(([chatResponse, userResponse]) => {
      if (cancelled) return
      setChats(chatResponse.data)
      setDirectoryUsers(userResponse.data)
      setError('')
    }).catch((requestError: unknown) => {
      if (!cancelled) setError(errorMessage(requestError, 'Could not load chats and users'))
    }).finally(() => {
      if (!cancelled) setDirectoryLoaded(true)
    })

    const socket = io(API_URL, { auth: { token: auth.token } })
    socketRef.current = socket
    const joinActiveChat = () => {
      const chatId = activeChatRef.current
      if (chatId === null) return
      socket.emit('chat:join', chatId, (result: { joined: boolean }) => {
        if (!result.joined) setError('Could not join this chat for live updates. Reopen the conversation and try again.')
      })
    }
    socket.on('connect', () => {
      setSocketConnected(true)
      joinActiveChat()
    })
    socket.on('disconnect', () => setSocketConnected(false))
    socket.on('connect_error', (connectionError) => {
      setSocketConnected(false)
      setError(`Live updates disconnected: ${connectionError.message}`)
    })
    socket.on('message:new', (message: Message) => {
      if (message.chatId !== activeChatRef.current) return
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? current : [...current, message],
      )
    })
    socket.on('message:edit', (message: Message) => {
      setMessages((current) =>
        current.map((item) => (item.id === message.id ? message : item)),
      )
    })
    socket.on('message:delete', (messageId: string) => {
      setMessages((current) => current.filter((item) => item.id !== messageId))
    })

    return () => {
      cancelled = true
      socket.disconnect()
      socketRef.current = null
      setSocketConnected(false)
    }
  }, [auth, api])

  useEffect(() => {
    if (!auth || activeChat === null) return

    let cancelled = false
    const socket = socketRef.current
    socket?.emit('chat:join', activeChat, (result: { joined: boolean }) => {
      if (!result.joined) setError('Could not join this chat for live updates. Reopen the conversation and try again.')
    })
    api.get<Message[]>(`/chat/${activeChat}/messages?limit=50`).then(({ data }) => {
      if (!cancelled) setMessages(data)
    }).catch((requestError: unknown) => {
      if (!cancelled) setError(errorMessage(requestError, 'Could not load messages'))
    })

    return () => {
      cancelled = true
      socket?.emit('chat:leave', activeChat)
    }
  }, [activeChat, auth, api])

  const authenticate = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const path = authMode === 'login' ? '/auth/login' : '/auth/register'
      const body = authMode === 'login' ? { email, password } : { name, email, password }
      const { data } = await axios.post<Auth>(`${API_URL}${path}`, body)
      localStorage.setItem('chat-auth', JSON.stringify(data))
      setAuth(data)
    } catch (requestError: unknown) {
      setError(errorMessage(requestError, 'Authentication failed'))
    }
  }

  const createChat = async (event: FormEvent) => {
    event.preventDefault()
    if (!auth) return

    if (isGroup ? (!chatName.trim() || selectedGroupUserIds.length === 0) : !selectedUserId) {
      setError(isGroup ? 'Add a group name and select at least one member.' : 'Choose someone to start a conversation.')
      return
    }

    setError('')
    try {
      let chatId: number
      if (isGroup) {
        const memberIds = [auth.user.id, ...selectedGroupUserIds]
        const { data } = await api.post<{ chatId: number }>('/chat/group/create', { name: chatName.trim(), memberIds })
        chatId = data.chatId
      } else {
        const { data } = await api.post<{ chatId: number }>('/chat/create', {
          userAId: auth.user.id,
          userBId: Number(selectedUserId),
        })
        chatId = data.chatId
      }

      const { data } = await api.get<Chat[]>(`/user/${auth.user.id}/chats`)
      setChats(data)
      setMessages([])
      setActiveChat(chatId)
      setSelectedUserId('')
      setSelectedGroupUserIds([])
      setChatName('')
    } catch (requestError: unknown) {
      setError(errorMessage(requestError, 'Could not create chat'))
    }
  }

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault()
    if (!auth || activeChat === null || !text.trim()) return
    try {
      const { data: message } = await api.post<Message>(
        `/chat/${activeChat}/message/send`,
        { senderId: auth.user.id, text: text.trim() },
      )
      setMessages((current) =>
        current.some((item) => item.id === message.id) ? current : [...current, message],
      )
      setText('')
      setError('')
    } catch (requestError: unknown) {
      setError(errorMessage(requestError, 'Could not send message'))
    }
  }

  const editMessage = async (message: Message) => {
    if (activeChat === null) return
    const nextText = window.prompt('Edit your message', message.text)
    if (nextText === null || !nextText.trim()) return
    try {
      await api.patch(`/chat/${activeChat}/message/${message.id}`, { text: nextText.trim() })
      setError('')
    } catch (requestError: unknown) {
      setError(errorMessage(requestError, 'Could not edit message'))
    }
  }

  const deleteMessage = async (messageId: string) => {
    if (activeChat === null || !window.confirm('Delete this message?')) return
    try {
      await api.delete(`/chat/${activeChat}/message/${messageId}`)
      setError('')
    } catch (requestError: unknown) {
      setError(errorMessage(requestError, 'Could not delete message'))
    }
  }

  const filteredUsers = directoryUsers.filter((user) =>
    `${user.name} ${user.id}`.toLowerCase().includes(userSearch.trim().toLowerCase()),
  )
  const openChat = (chatId: number) => {
    setMessages([])
    setActiveChat(chatId)
  }

  const chatTitle = (chat: Chat) => {
    if (chat.type === 'group') return chat.name || 'Group chat'
    const peerId = chat.memberIds.find((id) => id !== auth?.user.id)
    return directoryUsers.find((user) => user.id === peerId)?.name ?? `User #${peerId ?? ''}`
  }

  const activeChatData = chats.find((chat) => chat.chatId === activeChat)

  if (!auth) {
    return (
      <main className="auth-page">
        <form className="auth-card" onSubmit={authenticate}>
          <div className="brand-mark">C</div>
          <p className="eyebrow">YOUR SPACE TO CONNECT</p>
          <h1>{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="auth-description">A quieter, more personal place to catch up.</p>
          {authMode === 'register' && (
            <label className="auth-field">
              <span>Name</span>
              <input
                autoComplete="name"
                placeholder="How should we call you?"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
          )}
          <label className="auth-field">
            <span>Email</span>
            <input
              autoComplete="email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="auth-field">
            <span>Password</span>
            <input
              autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="primary-button auth-submit" type="submit">
            {authMode === 'login' ? 'Sign in' : 'Create account'}
          </button>
          <button className="link-button" type="button" onClick={() => {
            setAuthMode(authMode === 'login' ? 'register' : 'login')
            setError('')
          }}>
            {authMode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </button>
        </form>
      </main>
    )
  }

  return (
    <main className="chat-app">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark brand-mark-small">C</div>
          <div><strong>Chat System</strong></div>
        </div>

        <div className="profile-card">
          <div className="avatar avatar-self">{initials(auth.user.name)}</div>
          <div className="profile-copy"><strong>{auth.user.name}</strong><span>Available to chat</span></div>
          <button className="logout" type="button" onClick={() => {
            localStorage.removeItem('chat-auth')
            setAuth(null)
            setChats([])
            setDirectoryUsers([])
            setDirectoryLoaded(false)
            setMessages([])
          }}>Sign out</button>
        </div>

        <section className="new-chat-panel">
          <div className="section-heading">
            <div><p className="eyebrow">GET CONNECTED</p><h2>Start a chat</h2></div>
          </div>
          <div className="mode-switch" aria-label="Conversation type">
            <button type="button" className={!isGroup ? 'selected' : ''} aria-pressed={!isGroup} onClick={() => setIsGroup(false)}>Direct</button>
            <button type="button" className={isGroup ? 'selected' : ''} aria-pressed={isGroup} onClick={() => setIsGroup(true)}>Group</button>
          </div>

          <form onSubmit={createChat} className="create-chat-form">
            {isGroup && (
              <label className="field-label">
                <span>Group name</span>
                <input value={chatName} onChange={(event) => setChatName(event.target.value)} placeholder="e.g. Weekend plans" maxLength={150} />
              </label>
            )}
            <label className="field-label">
              <span>{isGroup ? 'Add people' : 'Choose a person'}</span>
              <input className="user-search" value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search by name or ID" />
            </label>

            {isGroup ? (
              <div className="directory-picker" aria-label="Available people">
                {!directoryLoaded && <p className="picker-note">Loading people…</p>}
                {directoryLoaded && filteredUsers.length === 0 && <p className="picker-note">No other users found.</p>}
                {filteredUsers.map((user) => (
                  <label className="directory-option" key={user.id}>
                    <input
                      type="checkbox"
                      checked={selectedGroupUserIds.includes(user.id)}
                      onChange={(event) => setSelectedGroupUserIds((current) =>
                        event.target.checked ? [...current, user.id] : current.filter((id) => id !== user.id),
                      )}
                    />
                    <span className="avatar avatar-tiny">{initials(user.name)}</span>
                    <span className="directory-name">{user.name}<small>Member #{user.id}</small></span>
                  </label>
                ))}
              </div>
            ) : (
              <select value={selectedUserId} onChange={(event) => setSelectedUserId(event.target.value)}>
                <option value="">{directoryLoaded ? 'Select a person…' : 'Loading people…'}</option>
                {filteredUsers.map((user) => <option key={user.id} value={user.id}>{user.name} · #{user.id}</option>)}
              </select>
            )}
            {error && <div className="error" role="alert">{error}</div>}
            <button className="primary-button start-chat-button" type="submit" disabled={!directoryLoaded}>
              {isGroup ? 'Create group' : 'Start conversation'}
            </button>
          </form>
        </section>

        <section className="conversations-section">
          <div className="conversation-title">
            <h2>Conversations</h2><span>{chats.length}</span>
          </div>
          <div className="chat-list">
            {chats.map((chat) => {
              const title = chatTitle(chat)
              const subtitle = chat.type === 'group' ? `${chat.memberIds.length} members` : 'Direct message'
              return (
                <button key={chat.chatId} className={`chat-row ${activeChat === chat.chatId ? 'active' : ''}`} onClick={() => openChat(chat.chatId)}>
                  <span className={`avatar ${chat.type === 'group' ? 'avatar-group' : ''}`}>{initials(title)}</span>
                  <span className="chat-row-copy"><strong>{title}</strong><small>{subtitle}</small></span>
                  {activeChat === chat.chatId && <span className="active-dot" aria-label="Selected conversation" />}
                </button>
              )
            })}
            {chats.length === 0 && <p className="sidebar-empty">Your conversations will show up here.</p>}
          </div>
        </section>
      </aside>

      <section className="conversation">
        {activeChat === null ? (
          <div className="conversation-empty">
            <div className="empty-art"><span>✦</span><span>✦</span><span>✦</span><div className="empty-logo">C</div></div>
            <p className="eyebrow">A LITTLE LESS DISTANT</p>
            <h1>Good conversations<br />start with hello.</h1>
            <p>Choose someone from the directory to start a conversation.</p>
          </div>
        ) : (
          <>
            <header className="conversation-header">
              <div className={`avatar ${activeChatData?.type === 'group' ? 'avatar-group' : ''}`}>{initials(activeChatData ? chatTitle(activeChatData) : 'Chat')}</div>
              <div className="conversation-heading">
                <strong>{activeChatData ? chatTitle(activeChatData) : `Conversation #${activeChat}`}</strong>
                <span>{activeChatData?.type === 'group' ? `${activeChatData.memberIds.length} members` : 'Private conversation'}</span>
              </div>
              <div className={`secure-label ${socketConnected ? 'connected' : 'disconnected'}`}>
                <span /> {socketConnected ? 'Live updates on' : 'Connecting to live updates…'}
              </div>
            </header>

            <div className="messages">
              {messages.length === 0 ? (
                <div className="messages-empty"><span>✦</span><p>No messages yet</p><small>Send the first message to get things going.</small></div>
              ) : messages.map((message) => {
                const ownMessage = message.senderId === auth.user.id
                const senderName = directoryUsers.find((user) => user.id === message.senderId)?.name ?? `User #${message.senderId}`
                const time = message.timestamp ? new Date(message.timestamp) : null
                return (
                  <article key={message.id} className={`message ${ownMessage ? 'mine' : 'theirs'}`}>
                    {!ownMessage && activeChatData?.type === 'group' && <span className="message-author">{senderName}</span>}
                    <div className="message-bubble">
                      <p>{message.text}</p>
                      <div className="message-meta">
                        {message.edited && <span>edited</span>}
                        {time && !Number.isNaN(time.getTime()) && <time>{time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</time>}
                      </div>
                    </div>
                    {ownMessage && !message.deleted && (
                      <div className="message-actions">
                        <button type="button" title="Edit message" aria-label="Edit message" onClick={() => void editMessage(message)}>Edit</button>
                        <button type="button" title="Delete message" aria-label="Delete message" onClick={() => void deleteMessage(message.id)}>Delete</button>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>

            <form className="composer" onSubmit={sendMessage}>
              <input aria-label="Message" placeholder="Write a message…" value={text} onChange={(event) => setText(event.target.value)} />
              <button className="primary-button send-button" type="submit" disabled={!text.trim()}>Send <span aria-hidden="true">↗</span></button>
            </form>
          </>
        )}
      </section>
    </main>
  )
}

export default App
