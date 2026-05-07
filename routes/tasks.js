const express = require('express');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
const DB_PATH = path.join(__dirname, '..', 'db.json');

// Helper: Read database
function readDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify({ users: [], tasks: [] }, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
}

// Helper: Write database
function writeDB(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// All task routes require authentication
router.use(authMiddleware);

// =====================
// GET /api/tasks — Get all tasks for the logged-in user
// =====================
router.get('/', (req, res) => {
  const db = readDB();
  const userTasks = db.tasks.filter(t => t.userId === req.user.id);

  // Sort by creation date (newest first)
  userTasks.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  res.json(userTasks);
});

// =====================
// POST /api/tasks — Create a new task
// =====================
router.post('/', (req, res) => {
  const { title, description, status, priority, dueDate } = req.body;

  if (!title) {
    return res.status(400).json({ message: 'Task title is required.' });
  }

  const db = readDB();

  const newTask = {
    id: uuidv4(),
    userId: req.user.id,
    title,
    description: description || '',
    status: status || 'pending',      // pending, in-progress, completed
    priority: priority || 'medium',   // low, medium, high
    dueDate: dueDate || null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  db.tasks.push(newTask);
  writeDB(db);

  // Broadcast via WebSocket (handled in server.js)
  if (global.broadcast) {
    global.broadcast(req.user.id, { type: 'TASK_CREATED', task: newTask });
  }

  res.status(201).json(newTask);
});

// =====================
// PUT /api/tasks/:id — Update a task
// =====================
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { title, description, status, priority, dueDate } = req.body;

  const db = readDB();
  const taskIndex = db.tasks.findIndex(t => t.id === id && t.userId === req.user.id);

  if (taskIndex === -1) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  // Update only provided fields
  if (title !== undefined) db.tasks[taskIndex].title = title;
  if (description !== undefined) db.tasks[taskIndex].description = description;
  if (status !== undefined) db.tasks[taskIndex].status = status;
  if (priority !== undefined) db.tasks[taskIndex].priority = priority;
  if (dueDate !== undefined) db.tasks[taskIndex].dueDate = dueDate;
  db.tasks[taskIndex].updatedAt = new Date().toISOString();

  writeDB(db);

  // Broadcast via WebSocket
  if (global.broadcast) {
    global.broadcast(req.user.id, { type: 'TASK_UPDATED', task: db.tasks[taskIndex] });
  }

  res.json(db.tasks[taskIndex]);
});

// =====================
// DELETE /api/tasks/:id — Delete a task
// =====================
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  const db = readDB();
  const taskIndex = db.tasks.findIndex(t => t.id === id && t.userId === req.user.id);

  if (taskIndex === -1) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  const deletedTask = db.tasks.splice(taskIndex, 1)[0];
  writeDB(db);

  // Broadcast via WebSocket
  if (global.broadcast) {
    global.broadcast(req.user.id, { type: 'TASK_DELETED', taskId: id });
  }

  res.json({ message: 'Task deleted successfully.', task: deletedTask });
});

module.exports = router;
