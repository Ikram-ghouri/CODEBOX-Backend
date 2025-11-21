# Real-time Metrics Dashboard Testing Guide

## 🚀 Quick Start Testing

### 1. Prerequisites Check

Before testing, ensure you have:
- **ClickHouse** running (for analytics data)
- **Redis** running (for message queues)  
- **MongoDB** running (for user/project data)
- Environment variables configured in `.env`

### 2. Start the Server

```bash
cd backend
npm start
```

Look for these initialization messages:
```
🚀 Server running on port 5000
QueueManager initialized successfully
AnalyticsProcessor initialized successfully  
WebhookManager initialized successfully
RealTimeMetricsService initialized successfully
✅ All system components initialized successfully
```

## 🔧 API Endpoint Testing

### Health Check Endpoints

```bash
# Check real-time service status
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:5000/api/realtime/status

# Get available metrics
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  http://localhost:5000/api/realtime/available-metrics
```

### Manual Metrics Fetching

```bash
# Get project metrics
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  "http://localhost:5000/api/realtime/metrics/project/PROJECT_ID?metrics=burndown,velocity,tasks"

# Get sprint metrics  
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  "http://localhost:5000/api/realtime/metrics/sprint/SPRINT_ID?metrics=burndown,progress,velocity"

# Get team metrics
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  "http://localhost:5000/api/realtime/metrics/team/PROJECT_ID?metrics=performance,utilization,productivity"

# Get dashboard overview
curl -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  "http://localhost:5000/api/realtime/metrics/dashboard?projectIds=PROJECT_ID1,PROJECT_ID2&metrics=overview,alerts,summary"
```

## 🌐 WebSocket Testing

### Using Browser Developer Console

1. **Open browser and navigate to your frontend**
2. **Open Developer Console (F12)**
3. **Test WebSocket connection:**

```javascript
// Connect to Socket.IO
const socket = io('http://localhost:5000', {
  auth: {
    token: 'YOUR_JWT_TOKEN' // Replace with actual token
  }
});

// Listen for connection
socket.on('connected', (data) => {
  console.log('✅ Connected to real-time service:', data);
});

// Subscribe to project metrics
socket.emit('subscribe:project', {
  projectId: 'YOUR_PROJECT_ID',
  metrics: ['burndown', 'velocity', 'tasks']
});

// Listen for project updates
socket.on('project:data', (data) => {
  console.log('📊 Project data received:', data);
});

socket.on('project:update', (data) => {
  console.log('🔄 Project update received:', data);
});

// Subscribe to sprint metrics
socket.emit('subscribe:sprint', {
  sprintId: 'YOUR_SPRINT_ID', 
  projectId: 'YOUR_PROJECT_ID',
  metrics: ['burndown', 'progress', 'velocity']
});

// Listen for sprint updates
socket.on('sprint:data', (data) => {
  console.log('🏃 Sprint data received:', data);
});

socket.on('sprint:update', (data) => {
  console.log('🔄 Sprint update received:', data);
});
```

### Using Node.js Test Script

Create `test-websocket.js`:

```javascript
const io = require('socket.io-client');

const socket = io('http://localhost:5000', {
  auth: {
    token: 'YOUR_JWT_TOKEN'
  }
});

socket.on('connect', () => {
  console.log('✅ Connected to real-time service');
  
  // Subscribe to project metrics
  socket.emit('subscribe:project', {
    projectId: 'YOUR_PROJECT_ID',
    metrics: ['burndown', 'velocity', 'tasks']
  });
});

socket.on('connected', (data) => {
  console.log('📡 Server info:', data);
});

socket.on('project:data', (data) => {
  console.log('📊 Project metrics:', JSON.stringify(data, null, 2));
});

socket.on('project:update', (data) => {
  console.log('🔄 Live update:', JSON.stringify(data, null, 2));
});

socket.on('error', (error) => {
  console.error('❌ Socket error:', error);
});

socket.on('disconnect', () => {
  console.log('❌ Disconnected from server');
});
```

Run: `node test-websocket.js`

## 🧪 Testing Real-time Updates

### 1. Trigger Manual Updates

```bash
# Trigger project metrics update
curl -X POST -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type": "project", "id": "YOUR_PROJECT_ID"}' \
  http://localhost:5000/api/realtime/trigger-update

# Trigger sprint metrics update  
curl -X POST -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"type": "sprint", "id": "YOUR_SPRINT_ID"}' \
  http://localhost:5000/api/realtime/trigger-update
```

### 2. Simulate Data Changes

Modify tasks/sprints in your application and watch for real-time updates via:
- WebSocket listeners
- Queue job processing
- Automatic periodic updates (every 15-60 seconds)

### 3. Test Multiple Clients

Open multiple browser tabs/windows and connect different clients to test:
- Multiple users receiving same updates
- User-specific project access filtering
- Load handling with multiple connections

## 📊 Expected Data Structures

### Project Metrics Response
```json
{
  "success": true,
  "data": {
    "projectId": "project_id",
    "metrics": {
      "burndown": {
        "dates": ["2025-10-01", "2025-10-02"],
        "remainingStoryPoints": [50, 45],
        "completedStoryPoints": [0, 5],
        "idealRemaining": [50, 40],
        "lastUpdated": "2025-10-30T10:00:00Z"
      },
      "velocity": {
        "sprints": ["Sprint 1", "Sprint 2"],
        "completedStoryPoints": [25, 30],
        "averageVelocity": 27.5,
        "lastUpdated": "2025-10-30T10:00:00Z"
      },
      "tasks": {
        "byStatus": {"todo": 10, "in-progress": 5, "done": 15},
        "byPriority": {"high": 8, "medium": 12, "low": 10},
        "totalTasks": 30,
        "lastUpdated": "2025-10-30T10:00:00Z"
      }
    },
    "timestamp": "2025-10-30T10:00:00Z"
  }
}
```

### Real-time Update Event
```json
{
  "projectId": "project_id",
  "data": {
    "burndown": { /* updated burndown data */ },
    "velocity": { /* updated velocity data */ },
    "tasks": { /* updated task data */ }
  },
  "timestamp": "2025-10-30T10:00:00Z"
}
```

## 🔍 Troubleshooting

### Common Issues

1. **Connection Refused**
   - Check if server is running on correct port
   - Verify JWT token is valid and not expired
   - Ensure CORS settings allow your frontend origin

2. **No Real-time Updates**
   - Check if ClickHouse has data in analytics tables
   - Verify queue system is processing jobs
   - Check browser console for WebSocket errors

3. **Authentication Errors**
   - Ensure JWT token includes required fields (_id, role)
   - Check user has access to requested projects
   - Verify token format: `Bearer YOUR_TOKEN`

4. **Empty Metrics**
   - Check if ClickHouse analytics tables have data
   - Run analytics processing jobs manually
   - Verify project/sprint IDs exist in database

### Debug Commands

```bash
# Check ClickHouse data
curl "http://localhost:8123/" -d "SELECT COUNT(*) FROM project_metrics"

# Check Redis queue status  
redis-cli LLEN bull:analytics-processing:waiting

# Check server logs
tail -f logs/app.log

# Test queue processing
curl -X POST http://localhost:5000/api/analytics/process-project/PROJECT_ID
```

### Log Monitoring

Watch these log messages:
- `Client connected:` - WebSocket connections
- `Client ... subscribed to ...` - Subscription events  
- `Broadcasting ... update` - Real-time updates sent
- `Failed to ...` - Error conditions

## ✅ Success Criteria

Your real-time dashboard is working correctly if you see:

1. **✅ Server starts with all components initialized**
2. **✅ WebSocket clients can connect and authenticate**  
3. **✅ Clients receive initial data upon subscription**
4. **✅ Real-time updates are broadcast every 15-60 seconds**
5. **✅ Manual triggers cause immediate updates**
6. **✅ Multiple clients receive the same updates simultaneously**
7. **✅ User access control prevents unauthorized project access**

## 🎯 Next Steps

Once testing is successful:
1. **Frontend Integration** - Connect your React/Vue dashboard components
2. **Chart Visualization** - Implement Chart.js/D3.js for the received data
3. **User Experience** - Add loading states, error handling, reconnection logic
4. **Performance Testing** - Test with multiple concurrent users
5. **Production Deployment** - Configure for production environment

## 📞 Need Help?

If you encounter issues:
1. Check the console logs for error messages
2. Verify all prerequisites are running
3. Test individual API endpoints before WebSocket functionality  
4. Start with simple project/sprint subscriptions before complex dashboard views

Happy testing! 🚀