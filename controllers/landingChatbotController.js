/**
 * Landing Page Chatbot Controller
 * Provides interactive guidance about CodeBox features through predefined prompts
 */

// Chatbot conversation states
const CONVERSATION_STATES = {
  WELCOME: 'welcome',
  FEATURES: 'features',
  GETTING_STARTED: 'getting_started',
  PROJECT_MANAGEMENT: 'project_management',
  TASK_MANAGEMENT: 'task_management',
  TEAM_COLLABORATION: 'team_collaboration',
  INTEGRATIONS: 'integrations',
  ANALYTICS: 'analytics',
  SUPPORT: 'support'
};

// Predefined responses
const RESPONSES = {
  [CONVERSATION_STATES.WELCOME]: {
    message: `👋 Welcome to CodeBox - Your Complete Scrum Tool!

I'm here to help you understand what CodeBox offers. Choose from the options below:

1️⃣ **Features Overview** - Learn about all our capabilities
2️⃣ **Getting Started** - How to begin using CodeBox
3️⃣ **Project Management** - Scrum and agile project tools
4️⃣ **Task Management** - Issue tracking and task management
5️⃣ **Team Collaboration** - Communication and teamwork features
6️⃣ **Integrations** - GitLab and other integrations
7️⃣ **Analytics & Reports** - Insights and reporting
8️⃣ **Support & Help** - Get help and contact information

Reply with the number or type your question!`,
    options: ['1', '2', '3', '4', '5', '6', '7', '8']
  },

  [CONVERSATION_STATES.FEATURES]: {
    message: `🚀 **CodeBox Features Overview**

CodeBox is a comprehensive Scrum and project management platform that includes:

✅ **Project Management**: Create and manage Scrum projects with teams
✅ **Task Management**: Full task lifecycle with story points, priorities, and dependencies
✅ **Sprint Planning**: Plan and track sprints with product backlog integration
✅ **Real-time Collaboration**: Chat rooms, file sharing, and team communication
✅ **Voice/Video Calls**: Built-in WebRTC calling with screen sharing
✅ **GitLab Integration**: Connect your projects with GitLab repositories
✅ **Analytics Dashboard**: Track team performance and project metrics
✅ **Notifications**: Stay updated with real-time notifications
✅ **File Management**: Upload and share project files securely
✅ **User Management**: Role-based access (Admin, Scrum Master, Developer, Tester)
✅ **Mobile Ready**: Responsive design for all devices

Type 'back' to return to main menu or ask about a specific feature!`,
    options: ['back']
  },

  [CONVERSATION_STATES.GETTING_STARTED]: {
    message: `🎯 **Getting Started with CodeBox**

Follow these steps to begin:

1️⃣ **Sign Up**: Create your account at POST /api/auth/register
2️⃣ **Login**: Get your JWT token at POST /api/auth/login
3️⃣ **Create Project**: Set up your first Scrum project
4️⃣ **Invite Team**: Add team members to your project
5️⃣ **Plan Sprint**: Create product backlog items and plan your first sprint
6️⃣ **Start Working**: Create tasks, assign them, and track progress

**API Endpoints:**
- Authentication: POST /api/auth/register, POST /api/auth/login
- Projects: POST /api/projects, GET /api/projects
- Tasks: POST /api/tasks/:projectId, GET /api/tasks/:projectId

**Quick Tips:**
- Use JWT token in Authorization header: Bearer <token>
- All endpoints return JSON responses
- Proper error handling with status codes

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.PROJECT_MANAGEMENT]: {
    message: `📋 **Project Management in CodeBox**

Manage your Scrum projects effectively:

🎯 **Project Creation**: Set up projects with teams and descriptions
👥 **Team Management**: Add/remove team members with different roles
📊 **Project Dashboard**: Overview of tasks, sprints, and progress
📈 **Burndown Charts**: Track sprint progress visually
🎪 **Sprint Management**: Plan, execute, and review sprints
📝 **Product Backlog**: Maintain and prioritize backlog items
🏷️ **Labels & Tags**: Organize tasks with custom labels

**Key Endpoints:**
- GET /api/projects - List your projects
- POST /api/projects - Create new project
- PUT /api/projects/:id - Update project
- GET /api/projects/:id/sprints - View sprints
- GET /api/product-backlog - Manage backlog

**Roles & Permissions:**
- Project managers and admins can create projects
- Team leads can manage sprints
- All members can view project data

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.TASK_MANAGEMENT]: {
    message: `✅ **Task Management Features**

Comprehensive task tracking system:

🎫 **Task Creation**: Create tasks with detailed descriptions
📊 **Status Tracking**: todo → in-progress → done workflow
⭐ **Story Points**: Estimate task complexity (1-21 points)
🎯 **Priority Levels**: Set task importance (1-5 scale)
👤 **Assignments**: Assign tasks to team members
🔗 **Dependencies**: Link related tasks together
💬 **Comments**: Add discussion threads to tasks
📎 **Attachments**: Upload files to tasks
⏰ **Due Dates**: Set and track deadlines
🏷️ **Tags**: Categorize tasks with custom tags
📈 **Time Tracking**: Log actual vs estimated hours

**Task Statuses**: todo, in-progress, done, blocked, cancelled

**API Endpoints:**
- POST /api/tasks/:projectId - Create task
- GET /api/tasks/:projectId - List tasks
- PUT /api/tasks/task/:taskId - Update task
- PATCH /api/tasks/task/:taskId/status - Update status
- GET /api/tasks/user/:userId - User's tasks

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.TEAM_COLLABORATION]: {
    message: `🤝 **Team Collaboration Tools**

Work together seamlessly:

💬 **Real-time Chat**: Create chat rooms for projects and teams
📞 **Voice/Video Calls**: WebRTC-based calling with screen sharing
📱 **Instant Messaging**: Send messages, files, and media
👥 **User Presence**: See who's online and available
⌨️ **Typing Indicators**: Know when someone is typing
📢 **Notifications**: Get notified of important updates
📁 **File Sharing**: Upload and share project files
🔒 **Secure Access**: Role-based permissions and security
📊 **Activity Feeds**: Track team activities and changes
🎯 **Task Updates**: Real-time task status notifications

**Call Features:**
- Video and voice calls
- Screen sharing during calls
- Multi-participant support
- Call history tracking

**Chat Features:**
- Direct and group messages
- File attachments
- Message history
- Read receipts

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.INTEGRATIONS]: {
    message: `🔗 **Integrations & Connections**

Connect CodeBox with your favorite tools:

🦊 **GitLab Integration**:
- Connect repositories to projects
- View commits, branches, and issues
- Track code changes with tasks
- Sync project data

**GitLab Endpoints:**
- GET /api/gitlab/projects - List user projects
- GET /api/gitlab/commits - View commits
- POST /api/gitlab/sync - Sync project data

**Future Integrations** (Coming Soon):
- GitHub integration
- Slack notifications
- Calendar sync (Google/Outlook)
- Email notifications
- Jira import/export
- Trello migration

**Webhook Support:**
- Real-time GitLab events
- Custom webhook endpoints
- Event filtering

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.ANALYTICS]: {
    message: `📊 **Analytics & Reporting**

Gain insights into your team's performance:

📈 **Dashboard Metrics**:
- Project completion rates
- Team velocity and productivity
- Sprint burndown charts
- Task completion trends

👥 **Team Analytics**:
- Individual performance metrics
- Workload distribution
- Time tracking reports
- Skill utilization

📋 **Project Reports**:
- Sprint retrospectives
- Project health indicators
- Risk assessment
- Timeline analysis

🎯 **Custom Reports**:
- Filter by date ranges
- Export to various formats
- Real-time dashboards
- Historical data analysis

**Analytics Endpoints:**
- GET /api/analytics/dashboard - Main dashboard
- GET /api/analytics/projects/:id - Project analytics
- GET /api/analytics/team-performance - Team stats
- GET /api/analytics/sprints/:projectId - Sprint metrics

Type 'back' to return to main menu!`,
    options: ['back']
  },

  [CONVERSATION_STATES.SUPPORT]: {
    message: `🆘 **Support & Help**

Need assistance? We're here to help!

📚 **Documentation**:
- Complete API documentation
- Interactive API playground
- Code examples and tutorials
- Integration guides

💬 **Community Support**:
- GitHub Issues for bug reports
- Feature requests and discussions
- Community forums

📧 **Contact Information**:
- Email: support@codebox.com
- API Status: Check /health endpoint
- Documentation: View API docs

🛠️ **Technical Support**:
- Rate Limits: 100 req/15min general, 5 req/15min auth
- File Upload: 10 req/min, 10MB max size
- WebSocket: Real-time event support

**Quick Links:**
- Health Check: GET /health
- Root API: GET /

**Common Issues:**
- Authentication: Ensure JWT token is valid
- Permissions: Check user role requirements
- Rate limits: Implement exponential backoff

Type 'back' to return to main menu!`,
    options: ['back']
  }
};

// In-memory conversation storage (in production, use database or Redis)
const conversations = new Map();

// Cleanup old conversations periodically (every 1 hour)
// Avoid scheduling background timers during tests
if (process.env.NODE_ENV !== 'test') {
  setInterval(() => {
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    conversations.forEach((value, key) => {
      if (value.timestamp < oneHourAgo) {
        conversations.delete(key);
      }
    });
  }, 60 * 60 * 1000);
}

/**
 * Handle chatbot message
 */
exports.handleMessage = async (req, res) => {
  try {
    const { message, sessionId } = req.body;

    if (!message || !sessionId) {
      return res.status(400).json({
        success: false,
        error: 'Message and sessionId are required'
      });
    }

    // Validate session ID format
    if (typeof sessionId !== 'string' || sessionId.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Invalid sessionId format'
      });
    }

    // Get or create conversation state
    const conversation = conversations.get(sessionId) || { 
      state: CONVERSATION_STATES.WELCOME,
      timestamp: Date.now()
    };
    let state = conversation.state;

    // Process user input
    const userInput = message.toLowerCase().trim();

    // Handle navigation
    if (userInput === 'back' || userInput === 'menu') {
      state = CONVERSATION_STATES.WELCOME;
    } else if (userInput === '1' || userInput.includes('features') || userInput.includes('overview')) {
      state = CONVERSATION_STATES.FEATURES;
    } else if (userInput === '2' || userInput.includes('getting started') || userInput.includes('start')) {
      state = CONVERSATION_STATES.GETTING_STARTED;
    } else if (userInput === '3' || userInput.includes('project')) {
      state = CONVERSATION_STATES.PROJECT_MANAGEMENT;
    } else if (userInput === '4' || userInput.includes('task')) {
      state = CONVERSATION_STATES.TASK_MANAGEMENT;
    } else if (userInput === '5' || userInput.includes('team') || userInput.includes('collaboration')) {
      state = CONVERSATION_STATES.TEAM_COLLABORATION;
    } else if (userInput === '6' || userInput.includes('integration') || userInput.includes('gitlab')) {
      state = CONVERSATION_STATES.INTEGRATIONS;
    } else if (userInput === '7' || userInput.includes('analytics') || userInput.includes('report')) {
      state = CONVERSATION_STATES.ANALYTICS;
    } else if (userInput === '8' || userInput.includes('support') || userInput.includes('help')) {
      state = CONVERSATION_STATES.SUPPORT;
    } else {
      // Handle general questions
      const response = handleGeneralQuery(userInput);
      return res.json({
        success: true,
        response: response,
        state: state,
        sessionId: sessionId
      });
    }

    // Update conversation state with timestamp
    conversations.set(sessionId, {
      state,
      timestamp: Date.now()
    });

    // Get response for current state
    const responseData = RESPONSES[state];

    console.log(`[CHATBOT] Session ${sessionId} navigated to ${state}`);

    res.json({
      success: true,
      response: responseData.message,
      state: state,
      options: responseData.options,
      sessionId: sessionId
    });

  } catch (error) {
    console.error('[CHATBOT] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      response: 'Sorry, I encountered an error. Please try again.',
      message: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Handle general queries that don't match specific options
 */
function handleGeneralQuery(input) {
  const lowerInput = input.toLowerCase();

  if (lowerInput.includes('hello') || lowerInput.includes('hi') || lowerInput.includes('hey')) {
    return "Hello! Welcome to CodeBox. I'm here to help you learn about our Scrum tool. Type 'menu' to see all available options!";
  }

  if (lowerInput.includes('scrum') || lowerInput.includes('agile')) {
    return "CodeBox is built specifically for Scrum and Agile methodologies. We support sprints, product backlogs, user stories, and all traditional Scrum ceremonies. Type '3' to learn more!";
  }

  if (lowerInput.includes('api') || lowerInput.includes('documentation')) {
    return "Our complete API documentation includes all endpoints, request/response formats, and authentication details. For getting started, type '2'!";
  }

  if (lowerInput.includes('call') || lowerInput.includes('video') || lowerInput.includes('voice')) {
    return "CodeBox includes built-in voice and video calling with WebRTC, plus screen sharing! Type '5' to learn more about collaboration features!";
  }

  if (lowerInput.includes('login') || lowerInput.includes('register') || lowerInput.includes('auth')) {
    return "To get started, you'll need to register at POST /api/auth/register and then login at POST /api/auth/login to get your JWT token. Type '2' for the complete getting started guide!";
  }

  if (lowerInput.includes('chat') || lowerInput.includes('message') || lowerInput.includes('communication')) {
    return "CodeBox includes real-time chat features for team collaboration. You can create chat rooms, send messages, share files, and see typing indicators. Type '5' to learn more!";
  }

  if (lowerInput.includes('file') || lowerInput.includes('upload') || lowerInput.includes('download')) {
    return "File sharing is fully supported in CodeBox. You can upload files to projects and tasks, with secure download links. Type '5' to see all collaboration features!";
  }

  if (lowerInput.includes('gitlab') || lowerInput.includes('git')) {
    return "We have GitLab integration to connect your repositories with projects. You can view commits, branches, and track code changes. Type '6' for integration details!";
  }

  if (lowerInput.includes('price') || lowerInput.includes('cost') || lowerInput.includes('pricing')) {
    return "For pricing information, please visit our website or contact our sales team at support@codebox.com. Type '8' for more contact options!";
  }

  // Default response
  return `I'm not sure about that specific question. Here are the main topics I can help with:

1️⃣ Features Overview
2️⃣ Getting Started
3️⃣ Project Management
4️⃣ Task Management
5️⃣ Team Collaboration
6️⃣ Integrations
7️⃣ Analytics & Reports
8️⃣ Support & Help

Type a number or ask about something specific!`;
}

/**
 * Reset conversation
 */
exports.resetConversation = async (req, res) => {
  try {
    const { sessionId } = req.body;

    if (sessionId) {
      conversations.delete(sessionId);
      console.log(`[CHATBOT] Session ${sessionId} reset`);
    }

    res.json({
      success: true,
      message: 'Conversation reset successfully',
      response: RESPONSES[CONVERSATION_STATES.WELCOME].message,
      state: CONVERSATION_STATES.WELCOME,
      options: RESPONSES[CONVERSATION_STATES.WELCOME].options,
      sessionId: sessionId || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    });

  } catch (error) {
    console.error('[CHATBOT] Reset error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};

/**
 * Get chatbot status
 */
exports.getStatus = async (req, res) => {
  res.json({
    success: true,
    status: 'active',
    message: 'CodeBox landing chatbot is ready to help!',
    version: '1.0.0',
    activeConversations: conversations.size,
    features: Object.keys(CONVERSATION_STATES),
    maxConversations: 10000
  });
};

module.exports = exports;