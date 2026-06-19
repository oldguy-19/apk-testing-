/* ═══════════════════════════════════════════════════════════════════
   NexChat — Client Application
   ═══════════════════════════════════════════════════════════════════ */

// ─── Socket ────────────────────────────────────────────────────────────────────
const _serverUrl = window.NEXCHAT_SERVER_URL || '';
const socket = io(_serverUrl, {
  transports: ['websocket', 'polling'],
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  timeout: 10000,
});


// ─── State ─────────────────────────────────────────────────────────────────────
const state = {
  me: null,
  currentRoom: null,
  typingUsers: new Map(),  // userId -> timeout
  typingTimer: null,
  pendingPhoto: null,      // { url, file }
  emojiOpen: false,
  lastMsgSenderId: null,
  lastMsgTime: 0,
};

// ─── DOM Refs ──────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const loginScreen   = $('login-screen');
const app           = $('app');
const usernameInput = $('username-input');
const loginBtn      = $('login-btn');

const sidebar         = $('sidebar');
const sidebarOverlay  = $('sidebar-overlay');
const sidebarToggle   = $('sidebar-toggle');
const menuBtn         = $('menu-btn');

const userAvatar    = $('user-avatar');
const userName      = $('user-name');
const userBadge     = $('user-badge');
const userCountEl   = $('user-count');

const roomList      = $('room-list');
const userList      = $('user-list');
const currentRoomName  = $('current-room-name');
const currentRoomUsers = $('current-room-users');

const messagesArea      = $('messages-area');
const messagesContainer = $('messages-container');
const typingIndicator   = $('typing-indicator');
const typingText        = $('typing-text');

const messageInput  = $('message-input');
const sendBtn       = $('send-btn');
const photoBtn      = $('photo-btn');
const photoInput    = $('photo-input');
const emojiBtn      = $('emoji-btn');
const emojiPicker   = $('emoji-picker');

const newRoomBtn    = $('new-room-btn');
const joinRoomBtn   = $('join-room-btn');

const lightbox      = $('lightbox');
const lightboxImg   = $('lightbox-img');
const lightboxClose = $('lightbox-close');

const toastContainer = $('toast-container');

// ─── Login ─────────────────────────────────────────────────────────────────────
loginBtn.addEventListener('click', doLogin);
usernameInput.addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });

function doLogin() {
  const username = usernameInput.value.trim();
  if (!username) { usernameInput.classList.add('shake'); setTimeout(() => usernameInput.classList.remove('shake'), 500); return; }
  socket.emit('user_join', { username });
}

// ─── Socket Events ─────────────────────────────────────────────────────────────

socket.on('joined', ({ user, room, messages }) => {
  state.me = user;
  state.currentRoom = room;

  // Show app
  loginScreen.classList.add('hidden');
  app.classList.remove('hidden');

  // Set user badge
  setAvatar(userAvatar, user.username, user.color);
  userName.textContent = user.username;

  // Load messages
  messagesContainer.innerHTML = '';
  state.lastMsgSenderId = null;
  state.lastMsgTime = 0;
  messages.forEach(appendMessage);
  scrollToBottom(true);

  updateRoomHeader(room);
});

socket.on('message', (msg) => {
  appendMessage(msg);
  scrollToBottom();
});

socket.on('room_list', (rooms) => {
  renderRoomList(rooms);
});

socket.on('room_users', (users) => {
  renderUserList(users);
  const count = users.length;
  userCountEl.textContent = count;
  currentRoomUsers.textContent = `${count} member${count !== 1 ? 's' : ''}`;
});

socket.on('room_created', ({ roomId, code, name, isPrivate }) => {
  if (isPrivate) {
    $('room-invite-code').textContent = code;
    openModal('room-code-modal');
  } else {
    showToast(`Room "${name}" created!`, 'success');
  }
});

socket.on('join_room_request', ({ roomId }) => {
  socket.emit('join_room', { roomId });
});

socket.on('room_joined', ({ room, messages }) => {
  state.currentRoom = room;
  messagesContainer.innerHTML = '';
  state.lastMsgSenderId = null;
  state.lastMsgTime = 0;
  messages.forEach(appendMessage);
  scrollToBottom(true);
  updateRoomHeader(room);
  updateActiveRoom(room.id);
  closeSidebar();
});

socket.on('typing', ({ userId, username, typing }) => {
  if (userId === state.me?.id) return;
  if (typing) {
    state.typingUsers.set(userId, username);
  } else {
    state.typingUsers.delete(userId);
  }
  updateTypingIndicator();
});

socket.on('error', ({ message }) => {
  showToast(message, 'error');
});

socket.on('disconnect', () => {
  showToast('Disconnected from server. Reconnecting…', 'error');
});
socket.on('connect', () => {
  if (state.me) showToast('Reconnected!', 'success');
});

// ─── Message Rendering ─────────────────────────────────────────────────────────
function appendMessage(msg) {
  if (msg.type === 'system') {
    const el = document.createElement('div');
    el.className = 'msg msg--system';
    el.innerHTML = `<span class="msg-system-text">${escapeHtml(msg.text)}</span>`;
    el.dataset.msgId = msg.id;
    messagesContainer.appendChild(el);
    state.lastMsgSenderId = null;
    state.lastMsgTime = 0;
    return;
  }

  const isOwn = msg.sender?.id === state.me?.id;
  const now = msg.timestamp || Date.now();
  const sameUser = msg.sender?.id === state.lastMsgSenderId;
  const closeInTime = (now - state.lastMsgTime) < 60000; // 60 seconds
  const grouped = sameUser && closeInTime;

  state.lastMsgSenderId = msg.sender?.id;
  state.lastMsgTime = now;

  const el = document.createElement('div');
  el.className = `msg${isOwn ? ' msg--own' : ''}${grouped ? ' grouped' : ''}`;
  el.dataset.msgId = msg.id;

  const timeStr = formatTime(now);

  let contentHtml = '';
  if (msg.type === 'photo') {
    contentHtml = `<img src="${msg.url}" alt="Shared photo" loading="lazy" data-src="${msg.url}" />`;
  } else {
    contentHtml = escapeHtml(msg.text).replace(/\n/g, '<br/>');
  }

  el.innerHTML = `
    <div class="msg-avatar">
      <div class="avatar avatar--sm" style="background:${msg.sender?.color || '#7C3AED'}" title="${escapeHtml(msg.sender?.username || '')}">
        ${getInitial(msg.sender?.username)}
      </div>
    </div>
    <div class="msg-body">
      <div class="msg-meta">
        <span class="msg-sender" style="color:${msg.sender?.color || '#7C3AED'}">${escapeHtml(msg.sender?.username || '')}</span>
        <span class="msg-time">${timeStr}</span>
      </div>
      <div class="msg-bubble">${contentHtml}</div>
    </div>
  `;

  // Lightbox for photos
  if (msg.type === 'photo') {
    const imgEl = el.querySelector('img');
    imgEl?.addEventListener('click', () => openLightbox(msg.url));
  }

  messagesContainer.appendChild(el);
}

function scrollToBottom(force = false) {
  const area = messagesContainer;
  const nearBottom = area.scrollHeight - area.scrollTop - area.clientHeight < 200;
  if (force || nearBottom) {
    requestAnimationFrame(() => {
      area.scrollTop = area.scrollHeight;
    });
  }
}

// ─── Room List ─────────────────────────────────────────────────────────────────
function renderRoomList(rooms) {
  roomList.innerHTML = '';
  rooms.forEach(room => {
    const el = document.createElement('div');
    el.className = `room-item${state.currentRoom?.id === room.id ? ' active' : ''}`;
    el.dataset.roomId = room.id;
    el.innerHTML = `
      <span class="room-item-name">${escapeHtml(room.name)}</span>
      <span class="room-item-count">${room.userCount}</span>
    `;
    el.addEventListener('click', () => {
      if (state.currentRoom?.id !== room.id) {
        socket.emit('join_room', { roomId: room.id });
      } else {
        closeSidebar();
      }
    });
    roomList.appendChild(el);
  });
}

function updateActiveRoom(roomId) {
  document.querySelectorAll('.room-item').forEach(el => {
    el.classList.toggle('active', el.dataset.roomId === roomId);
  });
}

// ─── User List ─────────────────────────────────────────────────────────────────
function renderUserList(users) {
  userList.innerHTML = '';
  users.forEach(user => {
    const el = document.createElement('div');
    el.className = 'user-item';
    const isMe = user.id === state.me?.id;
    el.innerHTML = `
      <div class="avatar avatar--sm" style="background:${user.color}">${getInitial(user.username)}</div>
      <span class="user-item-name">${escapeHtml(user.username)}${isMe ? ' <em style="color:var(--text-muted);font-style:normal">(you)</em>' : ''}</span>
      <div class="online-dot"></div>
    `;
    userList.appendChild(el);
  });
}

// ─── Room Header ───────────────────────────────────────────────────────────────
function updateRoomHeader(room) {
  currentRoomName.textContent = room.name;
}

// ─── Typing ────────────────────────────────────────────────────────────────────
function updateTypingIndicator() {
  const names = Array.from(state.typingUsers.values());
  if (names.length === 0) {
    typingIndicator.classList.add('hidden');
    return;
  }
  typingIndicator.classList.remove('hidden');
  if (names.length === 1) typingText.textContent = `${names[0]} is typing…`;
  else if (names.length === 2) typingText.textContent = `${names[0]} and ${names[1]} are typing…`;
  else typingText.textContent = `Several people are typing…`;
  scrollToBottom();
}

// ─── Message Input ─────────────────────────────────────────────────────────────
messageInput.addEventListener('input', () => {
  // Auto-resize textarea
  messageInput.style.height = 'auto';
  messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + 'px';

  // Typing events
  if (!state.typingTimer) {
    socket.emit('typing_start', { roomId: state.currentRoom?.id });
  }
  clearTimeout(state.typingTimer);
  state.typingTimer = setTimeout(() => {
    state.typingTimer = null;
    socket.emit('typing_stop', { roomId: state.currentRoom?.id });
  }, 1500);
});

messageInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

sendBtn.addEventListener('click', sendMessage);

function sendMessage() {
  // If there's a pending photo, send it first
  if (state.pendingPhoto) {
    socket.emit('send_photo', { url: state.pendingPhoto.url, roomId: state.currentRoom?.id });
    clearPendingPhoto();
  }

  const text = messageInput.value.trim();
  if (!text) return;

  socket.emit('send_message', { text, roomId: state.currentRoom?.id });
  messageInput.value = '';
  messageInput.style.height = 'auto';

  // Clear typing
  clearTimeout(state.typingTimer);
  state.typingTimer = null;
  socket.emit('typing_stop', { roomId: state.currentRoom?.id });

  // Close emoji picker
  closeEmojiPicker();
}

// ─── Photo Upload ──────────────────────────────────────────────────────────────
photoBtn.addEventListener('click', () => photoInput.click());

photoInput.addEventListener('change', async () => {
  const file = photoInput.files?.[0];
  if (!file) return;
  photoInput.value = '';

  if (file.size > 10 * 1024 * 1024) {
    showToast('File too large. Max 10MB.', 'error');
    return;
  }

  showToast('Uploading photo…');

  const formData = new FormData();
  formData.append('photo', file);

  try {
    const res = await fetch('/upload', { method: 'POST', body: formData });
    const data = await res.json();
    if (data.url) {
      // Send photo immediately
      socket.emit('send_photo', { url: data.url, roomId: state.currentRoom?.id });
      showToast('Photo shared!', 'success');
    } else {
      showToast(data.error || 'Upload failed', 'error');
    }
  } catch (err) {
    showToast('Upload failed. Check connection.', 'error');
  }
});

function clearPendingPhoto() {
  state.pendingPhoto = null;
  const preview = document.querySelector('.upload-preview');
  preview?.remove();
}

// ─── Emoji Picker ──────────────────────────────────────────────────────────────
// Render once
EmojiPicker.render('emoji-picker', (emoji) => {
  const pos = messageInput.selectionStart;
  const val = messageInput.value;
  messageInput.value = val.slice(0, pos) + emoji + val.slice(pos);
  messageInput.focus();
  messageInput.selectionStart = messageInput.selectionEnd = pos + emoji.length;
  // Trigger input event for resize
  messageInput.dispatchEvent(new Event('input'));
});

emojiBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleEmojiPicker();
});

document.addEventListener('click', (e) => {
  if (state.emojiOpen && !emojiPicker.contains(e.target) && e.target !== emojiBtn) {
    closeEmojiPicker();
  }
});

function toggleEmojiPicker() {
  if (state.emojiOpen) closeEmojiPicker();
  else openEmojiPicker();
}

function openEmojiPicker() {
  emojiPicker.classList.remove('hidden');
  state.emojiOpen = true;
  $('emoji-search-input')?.focus();
}

function closeEmojiPicker() {
  emojiPicker.classList.add('hidden');
  state.emojiOpen = false;
}

// ─── Modals ────────────────────────────────────────────────────────────────────
function openModal(id) {
  $(id)?.classList.remove('hidden');
}
function closeModal(id) {
  $(id)?.classList.add('hidden');
}

document.querySelectorAll('.modal-close, [data-modal]').forEach(btn => {
  btn.addEventListener('click', () => {
    const modalId = btn.dataset.modal;
    if (modalId) closeModal(modalId);
  });
});

// Close modal on overlay click
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal(overlay.id);
  });
});

// ─── Create Room ───────────────────────────────────────────────────────────────
newRoomBtn.addEventListener('click', () => openModal('create-room-modal'));

$('create-room-confirm').addEventListener('click', () => {
  const name = $('room-name-input').value.trim();
  if (!name) { showToast('Please enter a room name', 'error'); return; }
  const isPrivate = $('private-toggle').checked;
  socket.emit('create_room', { name, isPrivate });
  $('room-name-input').value = '';
  $('private-toggle').checked = false;
  closeModal('create-room-modal');
});

$('room-name-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('create-room-confirm').click();
});

// ─── Join Room ─────────────────────────────────────────────────────────────────
joinRoomBtn.addEventListener('click', () => openModal('join-room-modal'));

$('join-room-confirm').addEventListener('click', () => {
  const code = $('room-code-input').value.trim();
  if (!code) { showToast('Please enter a room code', 'error'); return; }
  socket.emit('join_room', { code });
  $('room-code-input').value = '';
  closeModal('join-room-modal');
});

$('room-code-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') $('join-room-confirm').click();
});

// ─── Copy Invite Code ──────────────────────────────────────────────────────────
$('copy-code-btn').addEventListener('click', () => {
  const code = $('room-invite-code').textContent;
  navigator.clipboard?.writeText(code).then(() => showToast('Code copied!', 'success'));
});

// ─── Sidebar ───────────────────────────────────────────────────────────────────
menuBtn.addEventListener('click', openSidebar);
sidebarToggle.addEventListener('click', closeSidebar);
sidebarOverlay.addEventListener('click', closeSidebar);

function openSidebar() {
  sidebar.classList.add('open');
  sidebarOverlay.classList.remove('hidden');
}
function closeSidebar() {
  sidebar.classList.remove('open');
  sidebarOverlay.classList.add('hidden');
}

// ─── Lightbox ─────────────────────────────────────────────────────────────────
function openLightbox(src) {
  lightboxImg.src = src;
  lightbox.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

lightboxClose.addEventListener('click', closeLightbox);
lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeLightbox(); closeEmojiPicker(); } });

function closeLightbox() {
  lightbox.classList.add('hidden');
  lightboxImg.src = '';
  document.body.style.overflow = '';
}

// ─── Toast ─────────────────────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast--${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  el.textContent = `${icon} ${message}`;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.animation = 'toast-out 0.3s ease forwards';
    setTimeout(() => el.remove(), 300);
  }, 3000);
}

// ─── Avatar ────────────────────────────────────────────────────────────────────
function setAvatar(el, username, color) {
  el.style.background = color;
  el.textContent = getInitial(username);
}

function getInitial(name) {
  if (!name) return '?';
  return name.trim()[0].toUpperCase();
}

// ─── Helpers ───────────────────────────────────────────────────────────────────
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
