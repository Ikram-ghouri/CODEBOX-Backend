# CodeBox Frontend Route Map

## Overview
This document outlines the API endpoints and WebSocket events that the frontend needs to interact with for the CodeBox Scrum Tool. It serves as a comprehensive guide for frontend developers to understand the backend API structure.

## Base URL
```
http://localhost:5000/api
```

## Authentication Flow

### 1. User Registration/Login
```javascript
// Register new user
POST /auth/register
Body: { name, email, password, role }

// Login
POST /auth/login
Body: { email, password }
Response: {
  status: 'success',
  message: 'Login successful',
  data: {
    user: { id, name, email, role, status },
    token: 'jwt_token_string'
  }
}

// Store token in localStorage/sessionStorage
localStorage.setItem('token', response.token);

// Include in all authenticated requests
headers: {
  'Authorization': `Bearer ${token}`
}
```

### 2. Authentication Middleware
All protected routes require the Authorization header with Bearer token.

## Core Features Route Map

### Authentication & User Management
```javascript
// Get current user profile
GET /auth/profile

// Update profile
PUT /auth/profile
Body: { name, email, ... }

// Get all users (for team management)
GET /auth/users

// Get specific user
GET /auth/users/:id
```

### Project Management
```javascript
// Get user's projects
GET /projects

// Create project (Team Lead/Admin only)
POST /projects
Body: {
  title: "Project Name",
  description: "Description",
  team: ["userId1", "userId2"]
}

// Update project (Team Lead/Admin only)
PUT /projects/:id
Body: { title, description, team }

// Delete project (Team Lead/Admin only)
DELETE /projects/:id

// Product Backlog Management
GET /projects/:projectId/productBacklog
POST /projects/:projectId/productBacklog
PUT /projects/:projectId/productBacklog/:productBacklogId
DELETE /projects/:projectId/productBacklog/:productBacklogId
```

### Task Management
```javascript
// Get project tasks
GET /tasks/:projectId

// Get specific task
GET /tasks/task/:taskId

// Get user's assigned tasks
GET /tasks/user/:userId

// Create task (Scrum Master/Team Lead/Admin)
POST /tasks/:projectId
Body: {
  title: "Task Title",
  description: "Description",
  assignedTo: "userId",
  priority: "high|medium|low",
  storyPoints: 5
}

// Update task (Scrum Master/Team Lead/Admin)
PUT /tasks/task/:taskId

// Delete task (Scrum Master/Team Lead/Admin)
DELETE /tasks/task/:taskId

// Update task status (All users)
PATCH /tasks/task/:taskId/status
Body: { status: "todo|in_progress|review|done" }
```

### Chat System
```javascript
// Create chat room
POST /chat/rooms
Body: {
  name: "Chat Name",
  members: ["userId1", "userId2"],
  type: "direct" | "group"
}

// Get user's chat rooms
GET /chat/rooms

// Send message
POST /chat/messages
Body: {
  chatRoomId: "roomId",
  content: "Message content",
  type: "text"
}

// Get messages for room
GET /chat/messages/:chatRoomId
```

### Video Calls
```javascript
// Initiate call
POST /calls/initiate
Body: {
  participants: ["userId1", "userId2"],
  callType: "video" | "voice",
  chatRoomId: "roomId" // optional
}

// Accept call
POST /calls/:callId/accept

// Reject call
POST /calls/:callId/reject

// End call
POST /calls/:callId/end

// Screen sharing
POST /calls/:callId/screen-share/start
POST /calls/:callId/screen-share/stop

// Get call info
GET /calls/:callId

// Get active calls
GET /calls/active

// Get call history
GET /calls/history
```

### Notifications
```javascript
// Get notifications
GET /notifications?page=1&limit=10&unreadOnly=true

// Get unread count
GET /notifications/unread-count

// Mark as read
PUT /notifications/:id/read

// Mark all as read
PUT /notifications/mark-all-read

// Delete notification
DELETE /notifications/:id
```

### Analytics (Team Lead/Admin)
```javascript
// Project analytics
GET /analytics/projects/:projectId?startDate=2024-01-01&endDate=2024-12-31

// Team performance
GET /analytics/team-performance

// Sprint metrics
GET /analytics/sprints/:projectId

// Dashboard overview
GET /analytics/dashboard
```

### Landing Chatbot (Public)
```javascript
// Send message to chatbot
POST /chatbot/message
Body: { message: "Hello" }

// Reset conversation
POST /chatbot/reset

// Get chatbot status
GET /chatbot/status
```

## WebSocket Integration

### Socket.IO Setup
```javascript
import io from 'socket.io-client';

const socket = io('http://localhost:5000');

// Authenticate socket
socket.emit('authenticate', token);

// Join rooms
socket.emit('joinRoom', chatRoomId);
socket.emit('joinProject', projectId);
socket.emit('joinCall', { callId, userId });

// Listen for events
socket.on('chatMessage', (message) => {
  // Handle new message
});

socket.on('taskUpdated', (data) => {
  // Handle task update
});

socket.on('userStatus', (status) => {
  // Handle user online/offline
});
```

### Real-time Events

#### Chat Events
```javascript
// Send message
socket.emit('chatMessage', {
  chatRoom: "roomId",
  sender: "userId",
  content: "Message",
  type: "text"
});

// Receive message
socket.on('chatMessage', (message) => {
  // Add to chat UI
});

// Typing indicator
socket.emit('typing', { room: "roomId", isTyping: true });
socket.on('userTyping', (data) => {
  // Show typing indicator
});
```

#### Video Call Events
```javascript
// WebRTC Signaling
socket.emit('webrtc-offer', { callId, offer, targetUserId });
socket.on('webrtc-offer', (data) => { /* handle offer */ });

socket.emit('webrtc-answer', { callId, answer, targetUserId });
socket.on('webrtc-answer', (data) => { /* handle answer */ });

socket.emit('webrtc-ice-candidate', { callId, candidate, targetUserId });
socket.on('webrtc-ice-candidate', (data) => { /* handle ICE */ });

// Screen Sharing
socket.emit('screenShareOffer', { callId, offer, targetUserId });
socket.on('screenShareOffer', (data) => { /* handle screen share */ });

// Media controls
socket.emit('toggleMedia', { callId, mediaType: 'video', enabled: false });
socket.on('participantMediaToggled', (data) => { /* update UI */ });
```

#### Task Updates
```javascript
// Task updates
socket.emit('taskUpdate', {
  taskId: "taskId",
  projectId: "projectId",
  updates: { status: "in_progress" }
});

socket.on('taskUpdated', (data) => {
  // Update task in UI
});
```

#### User Presence
```javascript
// User status
socket.emit('userOnline');
socket.on('userStatus', (data) => {
  // Update user status in UI
});
```

## Error Handling

### Standard Error Response
```javascript
{
  status: 400,
  message: "Error message",
  errors: ["Field is required"]
}
```

### Common HTTP Status Codes
- 200: Success
- 201: Created
- 400: Bad Request
- 401: Unauthorized (invalid/missing token)
- 403: Forbidden (insufficient permissions)
- 404: Not Found
- 429: Too Many Requests (rate limited)
- 500: Internal Server Error

## Frontend Architecture Suggestions

### State Management
```javascript
// Redux/Context structure
{
  auth: {
    user: null,
    token: null,
    loading: false
  },
  projects: {
    list: [],
    current: null,
    loading: false
  },
  tasks: {
    list: [],
    current: null,
    loading: false
  },
  chat: {
    rooms: [],
    currentRoom: null,
    messages: [],
    typing: []
  },
  calls: {
    active: null,
    history: [],
    participants: []
  },
  notifications: {
    list: [],
    unreadCount: 0
  }
}
```

### API Service Layer
```javascript
// api.js
const API_BASE = 'http://localhost:5000/api';

class ApiService {
  constructor() {
    this.token = localStorage.getItem('token');
  }

  getAuthHeaders() {
    return {
      'Authorization': `Bearer ${this.token}`,
      'Content-Type': 'application/json'
    };
  }

  async request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const config = {
      headers: this.getAuthHeaders(),
      ...options
    };

    const response = await fetch(url, config);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    return response.json();
  }

  // Auth methods
  async login(credentials) {
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials)
    });
    return response.json();
  }

  // Project methods
  async getProjects() {
    return this.request('/projects');
  }

  async createProject(project) {
    return this.request('/projects', {
      method: 'POST',
      body: JSON.stringify(project)
    });
  }

  // Task methods
  async getTasks(projectId) {
    return this.request(`/tasks/${projectId}`);
  }

  async updateTaskStatus(taskId, status) {
    return this.request(`/tasks/task/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  }

  // Chat methods
  async getChatRooms() {
    return this.request('/chat/rooms');
  }

  async sendMessage(message) {
    return this.request('/chat/messages', {
      method: 'POST',
      body: JSON.stringify(message)
    });
  }
}

export default new ApiService();
```

### WebSocket Service
```javascript
// socket.js
import io from 'socket.io-client';

class SocketService {
  constructor() {
    this.socket = null;
    this.token = localStorage.getItem('token');
  }

  connect() {
    this.socket = io('http://localhost:5000');

    this.socket.on('connect', () => {
      console.log('Connected to server');
      this.socket.emit('authenticate', this.token);
    });

    return this.socket;
  }

  joinRoom(roomId) {
    this.socket.emit('joinRoom', roomId);
  }

  joinProject(projectId) {
    this.socket.emit('joinProject', projectId);
  }

  sendMessage(message) {
    this.socket.emit('chatMessage', message);
  }

  onMessage(callback) {
    this.socket.on('chatMessage', callback);
  }

  onTaskUpdate(callback) {
    this.socket.on('taskUpdated', callback);
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
    }
  }
}

export default new SocketService();
```

## Security Considerations

1. **Token Storage**: Store JWT tokens securely (localStorage for web, SecureStorage for mobile)
2. **Token Refresh**: Implement token refresh logic before expiration
3. **Input Validation**: Validate all user inputs on frontend before sending
4. **Error Handling**: Implement proper error handling for all API calls
5. **Rate Limiting**: Respect API rate limits and implement client-side throttling
6. **HTTPS**: Ensure all production requests use HTTPS

## Development Setup

1. Start backend server: `npm start` (port 5000)
2. Frontend connects to `http://localhost:5000/api`
3. WebSocket connects to `http://localhost:5000`
4. Use the health endpoint (`/health`) to verify backend status

## Testing Strategy

1. **Unit Tests**: Test individual components and API service methods
2. **Integration Tests**: Test complete user flows
3. **E2E Tests**: Use tools like Cypress for full application testing
4. **API Testing**: Use Postman/Insomnia for manual API testing

This route map provides everything needed to build a complete frontend for the CodeBox Scrum Tool. The backend handles authentication, authorization, real-time communication, and all business logic, allowing the frontend to focus on user experience and interface design.
