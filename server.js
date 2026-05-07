const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const authRoutes = require('./routes/auth');
const taskRoutes = require('./routes/tasks');

const app = express();
const server = http.createServer(app);
const PORT = 3000;

// =====================
// Middleware
// =====================
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// =====================
// API Routes
// =====================
app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);

// Serve the frontend for any non-API route
app.get('{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// =====================
// WebSocket Server
// =====================
const wss = new WebSocket.Server({ server });

// Store connected clients with their user IDs
const clients = new Map();

wss.on('connection', (ws) => {
  console.log('🔌 New WebSocket connection');

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);

      // Client sends their userId after connecting
      if (data.type === 'AUTH') {
        clients.set(ws, data.userId);
        console.log(`✅ User ${data.userId} authenticated on WebSocket`);
      }
    } catch (e) {
      console.error('WebSocket message error:', e);
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    console.log('❌ WebSocket connection closed');
  });
});

// Global broadcast function — sends updates to all connections of a specific user
global.broadcast = (userId, data) => {
  clients.forEach((uid, ws) => {
    if (uid === userId && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  });
};

// =====================
// Start Server
// =====================
server.listen(PORT, () => {
  console.log(`
  ╔═══════════════════════════════════════════════╗
  ║   🚀 Task Manager Server is running!          ║
  ║   📡 http://localhost:${PORT}                    ║
  ║   🔌 WebSocket ready on same port             ║
  ╚═══════════════════════════════════════════════╝
  `);
});
