const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 10e6 // 10 MB for file uploads
});

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

// ─── Uploads Directory ────────────────────────────────────────────────────────
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// ─── Multer Config ────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|gif|webp/;
  if (allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files allowed'), false);
  }
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Upload Endpoint ──────────────────────────────────────────────────────────
app.post('/upload', upload.single('photo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const url = `/uploads/${req.file.filename}`;
  res.json({ url, filename: req.file.filename });
});

// ─── State ────────────────────────────────────────────────────────────────────
const rooms = new Map(); // roomId -> { name, code, isPrivate, messages, users }
const users = new Map(); // socketId -> { id, username, color, roomId, avatar }

// Predefined avatar colors
const COLORS = [
  '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
  '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
  '#F1948A', '#82E0AA', '#F8C471', '#AED6F1', '#A9DFBF'
];

// Create default General room
rooms.set('general', {
  id: 'general',
  name: '# General',
  code: 'general',
  isPrivate: false,
  messages: [],
  users: new Set()
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getRoomList() {
  return Array.from(rooms.values()).map(r => ({
    id: r.id,
    name: r.name,
    code: r.code,
    isPrivate: r.isPrivate,
    userCount: r.users.size
  }));
}

function getRoomUsers(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return Array.from(room.users).map(sid => users.get(sid)).filter(Boolean);
}

function getRandomColor() {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

function broadcastRoomList() {
  io.emit('room_list', getRoomList());
}

// ─── Socket.IO Events ─────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[+] Client connected: ${socket.id}`);

  // ── Join / Login ────────────────────────────────────────────────────────────
  socket.on('user_join', ({ username }) => {
    const user = {
      id: socket.id,
      username: username.trim().slice(0, 24),
      color: getRandomColor(),
      roomId: 'general',
      joinedAt: Date.now()
    };
    users.set(socket.id, user);

    // Join general room
    socket.join('general');
    rooms.get('general').users.add(socket.id);

    // Send initial state
    socket.emit('joined', {
      user,
      room: { id: 'general', name: '# General', isPrivate: false },
      messages: rooms.get('general').messages.slice(-50)
    });

    // Send room list
    socket.emit('room_list', getRoomList());

    // Broadcast updated users in general
    io.to('general').emit('room_users', getRoomUsers('general'));

    // System message
    const sysMsg = {
      id: uuidv4(),
      type: 'system',
      text: `${user.username} joined the chat`,
      timestamp: Date.now()
    };
    rooms.get('general').messages.push(sysMsg);
    io.to('general').emit('message', sysMsg);

    broadcastRoomList();
    console.log(`[+] ${user.username} joined (${socket.id})`);
  });

  // ── Send Message ────────────────────────────────────────────────────────────
  socket.on('send_message', ({ text, roomId }) => {
    const user = users.get(socket.id);
    if (!user || !text?.trim()) return;
    const room = rooms.get(roomId || user.roomId);
    if (!room) return;

    const msg = {
      id: uuidv4(),
      type: 'text',
      text: text.trim().slice(0, 2000),
      sender: { id: user.id, username: user.username, color: user.color },
      roomId: room.id,
      timestamp: Date.now()
    };
    room.messages.push(msg);
    // Keep last 200 messages
    if (room.messages.length > 200) room.messages.shift();

    io.to(room.id).emit('message', msg);
  });

  // ── Send Photo ──────────────────────────────────────────────────────────────
  socket.on('send_photo', ({ url, roomId }) => {
    const user = users.get(socket.id);
    if (!user || !url) return;
    const room = rooms.get(roomId || user.roomId);
    if (!room) return;

    const msg = {
      id: uuidv4(),
      type: 'photo',
      url,
      sender: { id: user.id, username: user.username, color: user.color },
      roomId: room.id,
      timestamp: Date.now()
    };
    room.messages.push(msg);
    if (room.messages.length > 200) room.messages.shift();

    io.to(room.id).emit('message', msg);
  });

  // ── Typing Indicator ────────────────────────────────────────────────────────
  socket.on('typing_start', ({ roomId }) => {
    const user = users.get(socket.id);
    if (!user) return;
    socket.to(roomId || user.roomId).emit('typing', { userId: user.id, username: user.username, typing: true });
  });

  socket.on('typing_stop', ({ roomId }) => {
    const user = users.get(socket.id);
    if (!user) return;
    socket.to(roomId || user.roomId).emit('typing', { userId: user.id, username: user.username, typing: false });
  });

  // ── Create Room ─────────────────────────────────────────────────────────────
  socket.on('create_room', ({ name, isPrivate }) => {
    const user = users.get(socket.id);
    if (!user) return;

    const roomId = uuidv4();
    const code = isPrivate
      ? Math.random().toString(36).substring(2, 8).toUpperCase()
      : name.toLowerCase().replace(/\s+/g, '-').slice(0, 20);

    const room = {
      id: roomId,
      name: isPrivate ? `🔒 ${name.trim()}` : `# ${name.trim()}`,
      code,
      isPrivate: !!isPrivate,
      messages: [],
      users: new Set()
    };
    rooms.set(roomId, room);

    socket.emit('room_created', { roomId, code, name: room.name, isPrivate: room.isPrivate });
    broadcastRoomList();

    // Auto-join the creator
    socket.emit('join_room_request', { roomId });
  });

  // ── Join Room ───────────────────────────────────────────────────────────────
  socket.on('join_room', ({ roomId, code }) => {
    const user = users.get(socket.id);
    if (!user) return;

    // Find room by ID or code
    let room = rooms.get(roomId);
    if (!room && code) {
      room = Array.from(rooms.values()).find(r => r.code === code.toUpperCase() || r.code === code);
    }
    if (!room) {
      socket.emit('error', { message: 'Room not found. Check the room code.' });
      return;
    }

    // Leave current room
    const oldRoom = rooms.get(user.roomId);
    if (oldRoom) {
      oldRoom.users.delete(socket.id);
      socket.leave(user.roomId);
      const leaveMsg = {
        id: uuidv4(),
        type: 'system',
        text: `${user.username} left the room`,
        timestamp: Date.now()
      };
      oldRoom.messages.push(leaveMsg);
      io.to(user.roomId).emit('message', leaveMsg);
      io.to(user.roomId).emit('room_users', getRoomUsers(user.roomId));
    }

    // Join new room
    user.roomId = room.id;
    room.users.add(socket.id);
    socket.join(room.id);

    socket.emit('room_joined', {
      room: { id: room.id, name: room.name, isPrivate: room.isPrivate, code: room.code },
      messages: room.messages.slice(-50)
    });

    io.to(room.id).emit('room_users', getRoomUsers(room.id));

    const joinMsg = {
      id: uuidv4(),
      type: 'system',
      text: `${user.username} joined the room`,
      timestamp: Date.now()
    };
    room.messages.push(joinMsg);
    io.to(room.id).emit('message', joinMsg);

    broadcastRoomList();
  });

  // ── Disconnect ──────────────────────────────────────────────────────────────
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (!user) return;

    const room = rooms.get(user.roomId);
    if (room) {
      room.users.delete(socket.id);
      const leaveMsg = {
        id: uuidv4(),
        type: 'system',
        text: `${user.username} left the chat`,
        timestamp: Date.now()
      };
      room.messages.push(leaveMsg);
      io.to(user.roomId).emit('message', leaveMsg);
      io.to(user.roomId).emit('room_users', getRoomUsers(user.roomId));
    }

    users.delete(socket.id);
    broadcastRoomList();
    console.log(`[-] ${user.username} disconnected`);
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`\n🚀 Chat server running at http://localhost:${PORT}`);
  console.log(`📦 Uploads stored at: ${uploadsDir}\n`);
});
