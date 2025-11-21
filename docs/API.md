# CodeBox API Documentation

## Overview
The CodeBox API is a comprehensive backend service for project management and team collaboration. It provides RESTful endpoints for user management, project tracking, task management, real-time communication, and analytics.

## Base URL
```
http://localhost:5000/api
```

## Authentication
Most endpoints require authentication using JWT tokens. Include the token in the Authorization header:
```
Authorization: Bearer <your-jwt-token>
```

## Rate Limiting
- General API: 100 requests per 15 minutes
- Authentication: 5 requests per 15 minutes
- File uploads: 10 requests per minute
- Chat messages: 30 requests per minute

## Error Handling
All errors follow this format:
```json
{
  "status": "error",
  "message": "Error description",
  "errors": [] // Validation errors (if applicable)
}
```

## Endpoints

### Authentication

#### POST /auth/register
Register a new user.

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "password123",
  "role": "user"
}
```

**Response:**
```json
{
  "msg": "User registered successfully",
  "user": {
    "_id": "user_id",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "user"
  }
}
```

#### POST /auth/login
Login user and get JWT token.

**Request Body:**
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

**Response:**
```json
{
  "token": "jwt_token_here",
  "user": {
    "id": "user_id",
    "name": "John Doe",
    "email": "john@example.com",
    "role": "user"
  }
}
```

#### GET /auth/profile
Get current user profile.

**Headers:** Authorization required

**Response:**
```json
{
  "_id": "user_id",
  "name": "John Doe",
  "email": "john@example.com",
  "role": "user",
  "skills": ["JavaScript", "React"],
  "experience": 3,
  "avatar": "avatar_url",
  "bio": "Software developer",
  "isActive": true,
  "lastActive": "2024-01-01T00:00:00.000Z",
  "preferences": {
    "theme": "dark",
    "notifications": {
      "email": true,
      "push": true,
      "taskUpdates": true,
      "projectUpdates": true
    }
  },
  "timezone": "UTC"
}
```

#### PUT /auth/profile
Update user profile.

**Headers:** Authorization required

**Request Body:**
```json
{
  "name": "John Doe Updated",
  "bio": "Senior Software Developer",
  "skills": ["JavaScript", "React", "Node.js"],
  "experience": 5
}
```

### Projects

#### GET /projects
Get all projects for the authenticated user.

**Headers:** Authorization required

**Response:**
```json
[
  {
    "_id": "project_id",
    "title": "Project Name",
    "description": "Project description",
    "owner": "user_id",
    "team": ["user_id1", "user_id2"],
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

#### POST /projects
Create a new project.

**Headers:** Authorization required

**Request Body:**
```json
{
  "title": "New Project",
  "description": "Project description",
  "team": ["user_id1", "user_id2"]
}
```

### Tasks

#### GET /tasks/:projectId
Get all tasks for a project.

**Headers:** Authorization required

**Response:**
```json
[
  {
    "_id": "task_id",
    "title": "Task title",
    "description": "Task description",
    "status": "todo",
    "priority": 3,
    "assignedTo": "user_id",
    "estimatedHours": 8,
    "actualHours": 6,
    "dueDate": "2024-01-15T00:00:00.000Z",
    "storyPoints": 5,
    "tags": ["frontend", "bug"],
    "createdBy": "user_id",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
]
```

#### POST /tasks/:projectId
Create a new task.

**Headers:** Authorization required

**Request Body:**
```json
{
  "title": "New Task",
  "description": "Task description",
  "assignedTo": "user_id",
  "priority": 2,
  "estimatedHours": 4,
  "dueDate": "2024-01-15T00:00:00.000Z",
  "storyPoints": 3,
  "tags": ["frontend"]
}
```

### Notifications

#### GET /notifications
Get user notifications.

**Headers:** Authorization required

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 10)
- `unreadOnly`: Filter unread only (true/false)

**Response:**
```json
{
  "notifications": [
    {
      "_id": "notification_id",
      "title": "Task Assigned",
      "message": "You have been assigned a new task",
      "type": "info",
      "isRead": false,
      "projectId": "project_id",
      "taskId": "task_id",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "totalPages": 5,
  "currentPage": 1,
  "total": 50
}
```

#### POST /notifications
Create a notification.

**Headers:** Authorization required

**Request Body:**
```json
{
  "title": "Notification Title",
  "message": "Notification message",
  "type": "info",
  "userId": "user_id",
  "projectId": "project_id",
  "taskId": "task_id"
}
```

### Analytics

#### GET /analytics/projects/:projectId
Get project analytics.

**Headers:** Authorization required

**Query Parameters:**
- `startDate`: Start date (ISO 8601)
- `endDate`: End date (ISO 8601)

**Response:**
```json
{
  "project": {
    "id": "project_id",
    "title": "Project Name",
    "description": "Project description"
  },
  "taskStats": [
    {
      "_id": "todo",
      "count": 10,
      "totalStoryPoints": 50,
      "totalEstimatedHours": 80,
      "totalActualHours": 60
    }
  ],
  "priorityStats": [
    {
      "_id": 1,
      "count": 5
    }
  ],
  "teamPerformance": [
    {
      "_id": "user_id",
      "user": {
        "name": "John Doe",
        "email": "john@example.com"
      },
      "totalTasks": 10,
      "completedTasks": 8,
      "completionRate": 80,
      "totalStoryPoints": 50,
      "completedStoryPoints": 40
    }
  ],
  "velocityData": [
    {
      "name": "Sprint 1",
      "startDate": "2024-01-01T00:00:00.000Z",
      "endDate": "2024-01-15T00:00:00.000Z",
      "totalStoryPoints": 50,
      "completedStoryPoints": 40
    }
  ],
  "overdueTasks": 3,
  "summary": {
    "totalTasks": 25,
    "totalStoryPoints": 100,
    "totalEstimatedHours": 200,
    "totalActualHours": 150
  }
}
```

#### GET /analytics/team-performance
Get team performance analytics.

**Headers:** Authorization required

**Query Parameters:**
- `startDate`: Start date (ISO 8601)
- `endDate`: End date (ISO 8601)

#### GET /analytics/dashboard
Get dashboard overview.

**Headers:** Authorization required

**Response:**
```json
{
  "projects": 5,
  "taskCounts": [
    {
      "_id": "todo",
      "count": 10
    },
    {
      "_id": "in-progress",
      "count": 5
    },
    {
      "_id": "done",
      "count": 20
    }
  ],
  "overdueTasks": 3,
  "recentTasks": [
    {
      "_id": "task_id",
      "title": "Task title",
      "status": "in-progress",
      "project": {
        "title": "Project Name"
      },
      "assignedTo": {
        "name": "John Doe"
      },
      "updatedAt": "2024-01-01T00:00:00.000Z"
    }
  ],
  "teamMembers": [
    {
      "name": "John Doe",
      "email": "john@example.com",
      "role": "developer",
      "lastActive": "2024-01-01T00:00:00.000Z"
    }
  ],
  "summary": {
    "totalTasks": 35,
    "completedTasks": 20,
    "inProgressTasks": 5,
    "todoTasks": 10
  }
}
```

## WebSocket Events

### Connection
Connect to WebSocket and authenticate:
```javascript
const socket = io('http://localhost:5000');
socket.emit('authenticate', token);
```

### Events

#### Client to Server
- `authenticate`: Authenticate with JWT token
- `joinRoom`: Join a chat room
- `joinProject`: Join a project room for real-time updates
- `chatMessage`: Send a chat message
- `taskUpdate`: Update a task
- `typing`: Send typing indicator
- `userOnline`: Set user as online

#### Server to Client
- `chatMessage`: Receive a chat message
- `taskUpdated`: Receive task update
- `userTyping`: Receive typing indicator
- `userStatus`: Receive user status update
- `auth_error`: Authentication error

## Status Codes

- `200`: Success
- `201`: Created
- `400`: Bad Request
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `429`: Too Many Requests
- `500`: Internal Server Error

## Pagination

Many endpoints support pagination using query parameters:
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 10, max: 100)

## Filtering and Sorting

Some endpoints support filtering and sorting:
- `sort`: Sort field (e.g., `createdAt`, `-createdAt` for descending)
- `filter`: Filter criteria (varies by endpoint)

## Health Check

#### GET /health
Check API health status.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "memory": {
    "rss": 50000000,
    "heapTotal": 20000000,
    "heapUsed": 15000000,
    "external": 1000000
  },
  "environment": "development"
}
```