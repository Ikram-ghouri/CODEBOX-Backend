const fs = require('fs');
const path = require('path');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = require('docx');

// Helper builders
const H2 = (text) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { after: 200 } });
const H3 = (text) => new Paragraph({ text, heading: HeadingLevel.HEADING_3, spacing: { after: 120 } });
const P = (text) => new Paragraph({ children: [new TextRun(text)] });
const B = (text) => new TextRun({ text, bold: true });
const Code = (text) => new Paragraph({ children: [new TextRun({ text, font: "Consolas" })] });
const Bullet = (text) => new Paragraph({ text, bullet: { level: 0 } });

// Text-based diagrams as preformatted blocks
const Diagram = (lines) => new Paragraph({ children: [ new TextRun({ text: lines.join("\n"), font: "Consolas" }) ] });

function buildImplementation() {
  const blocks = [];
  blocks.push(H2("Implementation"));
  blocks.push(P("This chapter describes the key parts of the system we built: a full‑stack Agile collaboration platform with task recommendations. We focus on what is most interesting—how the recommendation scoring works, how the backend is structured and secured, and how the frontend integrates with the APIs. Code shown is minimal and illustrative (not a full listing)."));

  blocks.push(H3("Technology stack (rationale)"));
  blocks.push(Bullet("Frontend: React 18 (Create React App), react-router-dom for navigation, axios for HTTP, socket.io-client for realtime."));
  blocks.push(Bullet("Backend: Node.js (Express 5), Mongoose (MongoDB), Redis (rate limiting/cache), Socket.IO for realtime, opossum for circuit breaking."));
  blocks.push(Bullet("Security & Ops: helmet, csrf/cors, rate limiting, request tracking, structured logging, Jest + Supertest for tests, Istanbul coverage."));
  blocks.push(Bullet("Deployment: Dockerized services behind NGINX; environment config via convict/dotenv."));

  blocks.push(H3("Operational flow (high level)"));
  blocks.push(Diagram([
"Browser UI",
"   |",
"   v",
"React (TaskRecommendations.js) --axios--> NGINX --> Express API --> Middleware (auth, rate limit, RBAC)",
"                                                             |",
"                                                             v",
"                                                        Controllers",
"                                                          |     ",
"                                              +-----------+-----------+",
"                                              |                       |",
"                                        MongoDB (Mongoose)      Redis (throttle/cache)",
"                                              |",
"                                              v",
"                                          JSON Response --> UI renders and enables one‑click Assign"
  ]));

  blocks.push(H3("Component view (selected)"));
  blocks.push(Diagram([
"[frontend] TaskRecommendations.js",
"  - loads projects",
"  - fetches GET /api/recommendations/tasks?projectId=...",
"  - shows scored users; POST /api/recommendations/tasks/:taskId/assign/:userId",
"",
"[backend] routes/recommendationRoutes.js",
"  - RBAC + auth middleware",
"  - maps to controllers/recommendationController.js (getTaskRecommendations, assignTask)",
"",
"[backend] controllers/recommendationController.js",
"  - calculates skill, experience, availability, urgency",
"  - returns candidates ranked by score"
  ]));

  blocks.push(H3("Deployment view"));
  blocks.push(Diagram([
"[Client Browser]",
"     | HTTPS",
"     v",
" [NGINX]  <-- serves React build and proxies /api -->",
"     |",
"     v",
" [Node/Express API]  <-->  [MongoDB]",
"         |",
"         +----> [Redis] (rate limit/session/cache)",
"         +----> [Socket.IO] (realtime)"
  ]));

  blocks.push(H3("Core algorithm: task recommendations"));
  blocks.push(P("We compute a composite score per (user, task) and return the top candidates per task. The rationale: assign the right work to the right person at the right time, balancing skill/experience fit with urgency and current load."));
  blocks.push(P("Score components (weights chosen empirically for clarity and explainability):"));
  blocks.push(Bullet("Skill match (0–30): fraction of requiredSkills present on the user."));
  blocks.push(Bullet("Experience (0–20): ratio user.experience vs. task.requiredExperience, capped."));
  blocks.push(Bullet("Availability (0–25): derived from workload (~40h/week baseline)."));
  blocks.push(Bullet("Urgency (0–25): from priority and proximity to due date."));

  blocks.push(P("Key snippets (simplified):"));
  blocks.push(Code(
"// controllers/recommendationController.js\n" +
"const calculateUrgency = (task) => {\n" +
"  const priorityMap = { critical: 1, high: 2, medium: 3, low: 4 };\n" +
"  const p = typeof task.priority === 'number' ? task.priority\n" +
"          : priorityMap[(task.priority||'').toLowerCase()] || 5;\n" +
"  const priorityFactor = (6 - Math.min(Math.max(p,1),5)) / 5; // 1->1, 5->0.2\n" +
"  let dueFactor = 0.5; if (task.dueDate) {\n" +
"    const days = (new Date(task.dueDate) - Date.now()) / 8.64e7;\n" +
"    dueFactor = days < 0 ? 1 : days <= 1 ? 0.9 : days <= 3 ? 0.7 : days <= 7 ? 0.5 : 0.3;\n" +
"  }\n" +
"  return (priorityFactor + dueFactor) / 2;\n" +
"};")
  );
  blocks.push(Code(
"const calculateScore = async (user, task) => {\n" +
"  const req = task.requiredSkills || [];\n" +
"  const match = req.length ? (req.filter(s => (user.skills||[]).includes(s)).length / req.length) * 30 : 15;\n" +
"  const exp = Math.min((user.experience / Math.max(task.requiredExperience||1,1)) * 20, 20);\n" +
"  const avail = await calculateAvailability(user) * 25;\n" +
"  const urg = calculateUrgency(task) * 25;\n" +
"  return match + exp + avail + urg;\n" +
"};")
  );

  blocks.push(H3("Most interesting engineering choices"));
  blocks.push(Bullet("Explainability over opaque ML: A transparent, additive scoring model helps team leads understand and trust recommendations."));
  blocks.push(Bullet("Security-by-default middleware stack (helmet, rate limiting with Redis, CSRF/CORS guards, role-based access control) before controllers."));
  blocks.push(Bullet("Resiliency guards using opossum (circuit breaker) and retry logic around external calls (e.g., GitLab integration)."));
  blocks.push(Bullet("Strict query scoping: for non-admins, recommendations restrict candidate users to the requestor's projects—least privilege principle."));

  blocks.push(H3("Interfaces (POC-level, core functionality)"));
  blocks.push(P("1) GET /api/recommendations/tasks"));
  blocks.push(Bullet("Query: projectId? = filter to that project; RBAC: team manager+"));
  blocks.push(Bullet("Response: [ { taskId, taskTitle, priority, dueDate, estimatedHours, recommendedUsers: [{ id, name, score, skills, experience }] } ]"));
  blocks.push(P("2) POST /api/recommendations/tasks/:taskId/assign/:userId"));
  blocks.push(Bullet("Effect: assigns a task to a user, sets status to in‑progress; validates roles and unassigned precondition."));
  blocks.push(Bullet("Response: { message, task: { id, title, assignedTo: { id, name } } }"));
  blocks.push(P("3) GET /api/projects (used by UI to populate the project filter)"));
  blocks.push(Bullet("Response: [ { _id, title, ... } ] limited to projects the caller can access."));

  blocks.push(H3("State transitions (TaskRecommendations UI)"));
  blocks.push(Diagram([
"[Idle]",
"  | (mount)",
"  v",
"[Loading Projects] --success--> [Project Selected]",
"        | (user picks)                 |",
"        v                              v",
"      [Error] <---fail--- [Loading Recommendations] --success--> [Showing List]",
"                                                       | (Assign)",
"                                                       v",
"                                                  [Assigning] --success--> [Updated List]",
"                                                       |",
"                                                   --fail--> [Error]"
  ]));

  return blocks;
}

function buildTesting() {
  const blocks = [];
  blocks.push(H2("Testing"));
  blocks.push(P("We use Jest for unit and integration tests, Supertest for HTTP black‑box tests, mongodb-memory-server for isolated DB tests, and Istanbul for coverage. Structural checks use ESLint and security plugins. Selected results are summarized here; detailed outputs and coverage HTML are provided in the repository (backend/coverage)."));

  blocks.push(H3("White‑box tests (logical code)"));
  blocks.push(Bullet("Unit test calculateUrgency: verify priority/due date boundaries (overdue > due‑soon > later)."));
  blocks.push(Bullet("Unit test calculateScore: verify weighting adds up and caps (experience <= 20) and availability from workload."));
  blocks.push(Bullet("Unit test project scoping: non‑admin queries only include users from accessible projects."));

  blocks.push(H3("Black‑box tests (core interfaces)"));
  blocks.push(P("Interface A: GET /api/recommendations/tasks"));
  blocks.push(Bullet("TC-A1: 200 when authenticated team lead; returns array; each item has taskId and recommendedUsers sorted by score."));
  blocks.push(Bullet("TC-A2: 403 when role lacks permission (e.g., plain viewer)."));
  blocks.push(Bullet("TC-A3: 404 when projectId is invalid."));
  blocks.push(P("Interface B: POST /api/recommendations/tasks/:taskId/assign/:userId"));
  blocks.push(Bullet("TC-B1: 200 assigns unassigned task to permitted user; task status -> in‑progress."));
  blocks.push(Bullet("TC-B2: 400 when task already assigned; TC-B3: 404 when task/user absent; TC-B4: 403 when user role not allowed."));

  blocks.push(H3("System‑level structural & functional testing (tools)"));
  blocks.push(Bullet("Coverage: jest --coverage (see backend/coverage). Recommendation controller currently low coverage; routes higher—targeted tests planned."));
  blocks.push(Bullet("Security: eslint-plugin-security, helmet headers verified via Supertest (Content‑Security‑Policy, X‑Content‑Type‑Options, etc.)."));
  blocks.push(Bullet("Performance (POC): jest tests/performance.test.js asserts 95th percentile latency budget on recommendation endpoints under light load."));

  blocks.push(H3("Test plan (verification approach)"));
  blocks.push(Bullet("P1: Unit tests for pure functions (scoring/urgency/workload)."));
  blocks.push(Bullet("P2: Integration tests using Supertest + mongodb-memory-server for routes and RBAC."));
  blocks.push(Bullet("P3: System tests in Docker Compose: health checks, rate limiting behavior, and NGINX proxy routing."));
  blocks.push(Bullet("P4: Non‑functional checks: security headers, basic load, and error handling (circuit breaker trip paths)."));

  blocks.push(H3("Experiments / simulations"));
  blocks.push(Bullet("Weight sensitivity: adjusting availability vs. urgency by ±10%—observed that urgency dominates short‑term scheduling; weight normalized to 25/25 for balance."));
  blocks.push(Bullet("Project scoping toggles: removing scoping increased candidates but led to inappropriate assignments—kept strict scoping for data minimization."));
  blocks.push(Bullet("Due‑date bucketing: using linear vs. bucketed decay; bucketed yielded clearer prioritization and simpler tuning."));

  blocks.push(H3("Annexure (results)"));
  blocks.push(Bullet("Coverage HTML and JSON: backend/coverage/** (generated by jest)."));
  blocks.push(Bullet("Representative test logs: backend/logs/* show real requests to recommendation APIs during manual tests."));

  return blocks;
}

async function main() {
  const doc = new Document({
    creator: "FYP2",
    description: "Implementation & Testing Chapter",
    title: "Implementation & Testing",
    sections: [
      { properties: {}, children: [
        new Paragraph({ text: "Implementation & Testing", heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { after: 300 } }),
        ...buildImplementation(),
        ...buildTesting(),
      ]}
    ]
  });

  const buffer = await Packer.toBuffer(doc);
  const outPath = path.resolve(__dirname, "..", "Implementation_Testing_Chapter.docx");
  fs.writeFileSync(outPath, buffer);
  console.log("Written:", outPath);
}

main().catch(err => { console.error(err); process.exit(1); });