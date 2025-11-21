# Kanban Board API

This project includes a simple Kanban board per project.

## Data model
- KanbanBoard: one per Project
- KanbanColumn: columns within a board (name, optional Task.status mapping, order)
- Task: extended with optional `kanbanColumn` and `kanbanPosition` for ordering within a column

## Endpoints
- GET /api/kanban/:projectId — returns `{ board, columns, tasksByColumn }`
- POST /api/kanban/:projectId/columns — create a column
- PATCH /api/kanban/columns/:columnId — update a column
- DELETE /api/kanban/columns/:columnId — delete a column
- POST /api/kanban/:projectId/move-task — move and reorder a task between columns

Body for move-task:
```
{ taskId, fromColumnId, toColumnId, toIndex }
```

## Realtime
Moves emit `taskUpdated` events to Socket.IO room `project_<projectId>`.
