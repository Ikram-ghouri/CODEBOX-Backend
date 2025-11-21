const io = require('socket.io-client');

// Configuration
const SERVER_URL = 'http://localhost:5000';
const JWT_TOKEN = 'YOUR_JWT_TOKEN_HERE'; // Replace with actual token
const PROJECT_ID = 'YOUR_PROJECT_ID_HERE'; // Replace with actual project ID
const SPRINT_ID = 'YOUR_SPRINT_ID_HERE'; // Replace with actual sprint ID

console.log('🔄 Starting Real-time Dashboard Test...\n');

// Connect to Socket.IO server
const socket = io(SERVER_URL, {
  auth: {
    token: JWT_TOKEN
  },
  transports: ['websocket', 'polling']
});

// Connection events
socket.on('connect', () => {
  console.log('✅ Connected to real-time service');
  console.log(`📡 Socket ID: ${socket.id}\n`);
  
  // Start testing after connection
  runTests();
});

socket.on('connected', (data) => {
  console.log('📊 Server connection info:');
  console.log(`   - Client ID: ${data.clientId}`);
  console.log(`   - Server Time: ${data.serverTime}`);
  console.log(`   - Available Metrics: ${JSON.stringify(data.availableMetrics)}\n`);
});

socket.on('disconnect', (reason) => {
  console.log(`❌ Disconnected from server: ${reason}`);
});

socket.on('connect_error', (error) => {
  console.error('❌ Connection error:', error.message);
});

socket.on('error', (error) => {
  console.error('❌ Socket error:', error);
});

// Test functions
function runTests() {
  console.log('🧪 Running test suite...\n');
  
  // Test 1: Project metrics subscription
  testProjectMetrics();
  
  // Test 2: Sprint metrics subscription (after 2 seconds)
  setTimeout(() => testSprintMetrics(), 2000);
  
  // Test 3: Dashboard subscription (after 4 seconds)
  setTimeout(() => testDashboardMetrics(), 4000);
  
  // Test 4: Request current data (after 6 seconds)
  setTimeout(() => testCurrentDataRequest(), 6000);
  
  // Test 5: Unsubscribe (after 8 seconds)
  setTimeout(() => testUnsubscribe(), 8000);
}

function testProjectMetrics() {
  console.log('📊 Test 1: Project Metrics Subscription');
  
  // Subscribe to project metrics
  socket.emit('subscribe:project', {
    projectId: PROJECT_ID,
    metrics: ['burndown', 'velocity', 'tasks']
  });
  
  // Listen for initial data
  socket.on('project:data', (data) => {
    console.log('✅ Received project data:');
    console.log(`   - Project ID: ${data.projectId}`);
    console.log(`   - Timestamp: ${data.timestamp}`);
    console.log(`   - Data keys: ${Object.keys(data.data)}`);
    console.log(`   - Burndown dates: ${data.data.burndown?.dates?.length || 0}`);
    console.log(`   - Total tasks: ${data.data.tasks?.totalTasks || 0}\n`);
  });
  
  // Listen for real-time updates
  socket.on('project:update', (data) => {
    console.log('🔄 Received project update:');
    console.log(`   - Project ID: ${data.projectId}`);
    console.log(`   - Update timestamp: ${data.timestamp}\n`);
  });
}

function testSprintMetrics() {
  console.log('🏃 Test 2: Sprint Metrics Subscription');
  
  // Subscribe to sprint metrics
  socket.emit('subscribe:sprint', {
    sprintId: SPRINT_ID,
    projectId: PROJECT_ID,
    metrics: ['burndown', 'progress', 'velocity']
  });
  
  // Listen for sprint data
  socket.on('sprint:data', (data) => {
    console.log('✅ Received sprint data:');
    console.log(`   - Sprint ID: ${data.sprintId}`);
    console.log(`   - Timestamp: ${data.timestamp}`);
    console.log(`   - Data keys: ${Object.keys(data.data)}`);
    console.log(`   - Completion rate: ${data.data.progress?.completionRate || 0}%\n`);
  });
  
  // Listen for sprint updates
  socket.on('sprint:update', (data) => {
    console.log('🔄 Received sprint update:');
    console.log(`   - Sprint ID: ${data.sprintId}`);
    console.log(`   - Update timestamp: ${data.timestamp}\n`);
  });
}

function testDashboardMetrics() {
  console.log('📈 Test 3: Dashboard Metrics Subscription');
  
  // Subscribe to dashboard metrics
  socket.emit('subscribe:dashboard', {
    projectIds: [PROJECT_ID],
    metrics: ['overview', 'alerts', 'summary']
  });
  
  // Listen for dashboard data
  socket.on('dashboard:data', (data) => {
    console.log('✅ Received dashboard data:');
    console.log(`   - Timestamp: ${data.timestamp}`);
    console.log(`   - Data keys: ${Object.keys(data.data)}`);
    console.log(`   - Total projects: ${data.data.overview?.totalProjects || 0}`);
    console.log(`   - Total alerts: ${data.data.alerts?.totalAlerts || 0}\n`);
  });
  
  // Listen for dashboard updates
  socket.on('dashboard:update', (data) => {
    console.log('🔄 Received dashboard update:');
    console.log(`   - Update timestamp: ${data.timestamp}\n`);
  });
}

function testCurrentDataRequest() {
  console.log('📋 Test 4: Current Data Request');
  
  // Request current project data
  socket.emit('request:current-data', {
    type: 'project',
    projectId: PROJECT_ID,
    metrics: ['burndown', 'velocity']
  });
  
  // Listen for current data response
  socket.on('current-data', (data) => {
    console.log('✅ Received current data:');
    console.log(`   - Type: ${data.type}`);
    console.log(`   - Timestamp: ${data.timestamp}`);
    console.log(`   - Data available: ${!!data.data}\n`);
  });
}

function testUnsubscribe() {
  console.log('❌ Test 5: Unsubscribe');
  
  // Unsubscribe from project metrics
  socket.emit('unsubscribe', {
    subscriptionKey: `project:${PROJECT_ID}`
  });
  
  console.log('✅ Unsubscribed from project metrics\n');
  
  // End test after a few more seconds
  setTimeout(() => {
    console.log('🏁 Test suite completed!');
    console.log('Disconnecting in 3 seconds...');
    setTimeout(() => {
      socket.disconnect();
      process.exit(0);
    }, 3000);
  }, 2000);
}

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n🛑 Test interrupted by user');
  socket.disconnect();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Test terminated');
  socket.disconnect();
  process.exit(0);
});

// Error handling
process.on('uncaughtException', (error) => {
  console.error('💥 Uncaught exception:', error);
  socket.disconnect();
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('💥 Unhandled rejection at:', promise, 'reason:', reason);
  socket.disconnect();
  process.exit(1);
});

console.log('⏳ Attempting to connect to server...');
console.log(`📡 Server URL: ${SERVER_URL}`);
console.log(`🔑 Using JWT token: ${JWT_TOKEN.substring(0, 20)}...`);
console.log(`📊 Test Project ID: ${PROJECT_ID}`);
console.log(`🏃 Test Sprint ID: ${SPRINT_ID}\n`);