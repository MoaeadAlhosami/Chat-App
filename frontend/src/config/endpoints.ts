export const API = {
  auth: {
    register: '/auth/register',
    login: '/auth/login',
    refresh: '/auth/refresh',
    me: '/auth/me',
    logoutAll: '/auth/logout-all'
  },
  users: {
    online: '/users/online',
    get: (id: string) => `/users/${id}`,
    list: '/users'
  },
  messages: {
    list: (conversationId: string) => `/messages/${encodeURIComponent(conversationId)}`,
    // kept as a function for compatibility with existing calls
    send: (_unused: string) => '/messages',
    delivered: '/messages/delivered',
    seen: '/messages/seen',
    delete: '/messages/delete',
    edit: '/messages/edit'
  },
  conversations: {
    create: '/conversations',
    list: '/conversations',
    delete: (otherUserId: string) => `/conversations/${otherUserId}`,
    lastRead: '/conversations/last-read'
  },
  presence: {
    typing: '/presence/typing'
  },
  upload: {
    file: '/upload'
  },
  download: {
    file: (file: string, name?: string) => `/download/${encodeURIComponent(file)}${name ? `?name=${encodeURIComponent(name)}` : ''}`
  }
} as const;

export type ApiType = typeof API;


