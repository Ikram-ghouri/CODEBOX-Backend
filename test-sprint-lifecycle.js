/**
 * Sprint Lifecycle Test Script
 * Tests the sprint start and complete endpoints
 */

const axios = require('axios');

const API_BASE = process.env.API_BASE || 'http://localhost:5000/api';

// Configuration - update these with real values from your database
const CONFIG = {
  projectId: process.env.PROJECT_ID || 'YOUR_PROJECT_ID_HERE',
  sprintId: process.env.SPRINT_ID || 'YOUR_SPRINT_ID_HERE',
  token: process.env.AUTH_TOKEN || 'YOUR_AUTH_TOKEN_HERE'
};

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Authorization': `Bearer ${CONFIG.token}`,
    'Content-Type': 'application/json'
  }
});

async function testSprintLifecycle() {
  console.log('🧪 Sprint Lifecycle Test\n');
  console.log('Configuration:');
  console.log(`  API Base: ${API_BASE}`);
  console.log(`  Project ID: ${CONFIG.projectId}`);
  console.log(`  Sprint ID: ${CONFIG.sprintId}\n`);

  try {
    // Test 1: Get sprint current status
    console.log('📋 Test 1: Get current sprint status');
    const sprintResponse = await api.get(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}`);
    const sprint = sprintResponse.data;
    console.log(`✅ Current status: ${sprint.status || sprint.data?.status || 'unknown'}`);
    console.log(`   Sprint name: ${sprint.name || sprint.data?.name || 'N/A'}`);
    console.log(`   Sprint goal: ${sprint.goal || sprint.data?.goal || 'N/A'}\n`);

    // Test 2: Start sprint (if planned)
    if (sprint.status === 'planned' || sprint.data?.status === 'planned') {
      console.log('🚀 Test 2: Starting sprint');
      const startResponse = await api.post(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}/start`);
      console.log(`✅ Sprint started successfully`);
      console.log(`   Response:`, JSON.stringify(startResponse.data, null, 2));
      console.log('');

      // Verify status changed
      const verifyStart = await api.get(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}`);
      console.log(`✅ Verified new status: ${verifyStart.data.status || verifyStart.data.data?.status}\n`);
    } else {
      console.log('⏭️  Test 2: Skipped (sprint not in planned status)\n');
    }

    // Test 3: Attempt to change goal (should fail if active)
    console.log('🔒 Test 3: Attempt to change sprint goal (should fail if active)');
    try {
      await api.put(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}`, {
        goal: 'Modified goal - this should fail if sprint is active'
      });
      console.log('❌ FAIL: Goal change was allowed (should have been blocked)\n');
    } catch (error) {
      if (error.response?.status === 400 && error.response?.data?.scrumRule === 'NO_GOAL_CHANGE_DURING_SPRINT') {
        console.log('✅ PASS: Goal change correctly blocked');
        console.log(`   Message: ${error.response.data.message}\n`);
      } else {
        console.log('⚠️  Unexpected error:', error.response?.data || error.message);
        console.log('');
      }
    }

    // Test 4: Complete sprint (if active)
    const currentStatus = await api.get(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}`);
    if (currentStatus.data.status === 'active' || currentStatus.data.data?.status === 'active') {
      console.log('🏁 Test 4: Completing sprint');
      const completeResponse = await api.post(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}/complete`);
      console.log(`✅ Sprint completed successfully`);
      console.log(`   Response:`, JSON.stringify(completeResponse.data, null, 2));
      console.log('');

      // Verify status changed
      const verifyComplete = await api.get(`/projects/${CONFIG.projectId}/sprints/${CONFIG.sprintId}`);
      console.log(`✅ Verified final status: ${verifyComplete.data.status || verifyComplete.data.data?.status}\n`);
    } else {
      console.log('⏭️  Test 4: Skipped (sprint not in active status)\n');
    }

    console.log('✅ All tests completed successfully!\n');

  } catch (error) {
    console.error('❌ Test failed:');
    if (error.response) {
      console.error(`   Status: ${error.response.status}`);
      console.error(`   Data:`, JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(`   Error: ${error.message}`);
    }
    console.error('\n💡 Troubleshooting:');
    console.error('   1. Ensure backend is running on http://localhost:5000');
    console.error('   2. Update CONFIG with valid projectId, sprintId, and token');
    console.error('   3. Ensure the sprint exists and is in "planned" status');
    console.error('   4. Check that your auth token has MANAGE_SPRINT permission\n');
    process.exit(1);
  }
}

// Run the test
if (require.main === module) {
  console.log('='.repeat(60));
  console.log('Sprint Lifecycle Endpoint Test');
  console.log('='.repeat(60));
  console.log('');
  
  if (CONFIG.projectId === 'YOUR_PROJECT_ID_HERE' || 
      CONFIG.sprintId === 'YOUR_SPRINT_ID_HERE' || 
      CONFIG.token === 'YOUR_AUTH_TOKEN_HERE') {
    console.log('⚠️  Please configure the test:');
    console.log('   Set environment variables:');
    console.log('   - PROJECT_ID=<your-project-id>');
    console.log('   - SPRINT_ID=<your-sprint-id>');
    console.log('   - AUTH_TOKEN=<your-auth-token>');
    console.log('');
    console.log('   Or edit the CONFIG object in this file.\n');
    process.exit(1);
  }

  testSprintLifecycle();
}

module.exports = { testSprintLifecycle };
