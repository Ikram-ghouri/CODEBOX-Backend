const KanbanBoard = require('../models/kanbanBoard');
const KanbanColumn = require('../models/kanbanColumn');
const Task = require('../models/task');

async function ensureBoard(projectId) {
  let board = await KanbanBoard.findOne({ project: projectId });
  if (!board) {
    board = await KanbanBoard.create({ project: projectId });
    const defaults = [
      { name: 'To Do', statusMapping: 'todo' },
      { name: 'In Progress', statusMapping: 'in-progress' },
      { name: 'In Review', statusMapping: 'in-review' },
      { name: 'Done', statusMapping: 'done' }
    ];
    await Promise.all(defaults.map((c, i) =>
      KanbanColumn.create({ board: board._id, project: projectId, name: c.name, statusMapping: c.statusMapping, order: i })
    ));
  }
  return board;
}

exports.getBoard = async (req, res) => {
  try {
    const { projectId } = req.params;
    const board = await ensureBoard(projectId);

    const columns = await KanbanColumn.find({ board: board._id, project: projectId }).sort({ order: 1 }).lean();

    // For each column, fetch tasks assigned to it. If no explicit kanbanColumn, fall back by status mapping
    const tasksByColumn = {};
    for (const col of columns) {
      const query = col.statusMapping
        ? { project: projectId, $or: [ { kanbanColumn: col._id }, { kanbanColumn: { $exists: false } } ], status: col.statusMapping, isArchived: false }
        : { project: projectId, kanbanColumn: col._id, isArchived: false };

      const tasks = await Task.find(query)
        .sort({ kanbanPosition: 1, createdAt: -1 })
        .select('title status priority assignedTo kanbanColumn kanbanPosition createdAt')
        .populate('assignedTo', 'name email')
        .lean();
      tasksByColumn[col._id] = tasks;
    }

    res.json({ board, columns, tasksByColumn });
  } catch (err) {
    console.error('getBoard error:', err);
    res.status(500).json({ msg: 'Failed to load kanban board' });
  }
};

exports.createColumn = async (req, res) => {
  try {
    const { projectId } = req.params;
    const { name, statusMapping, wipLimit, color } = req.body;
    const board = await ensureBoard(projectId);
    const max = await KanbanColumn.find({ project: projectId, board: board._id }).sort({ order: -1 }).limit(1).lean();
    const order = max[0]?.order + 1 || 0;
    const col = await KanbanColumn.create({ board: board._id, project: projectId, name, statusMapping: statusMapping || null, wipLimit: wipLimit || 0, color: color || '#2d2f36', order });
    res.status(201).json(col);
  } catch (err) {
    console.error('createColumn error:', err);
    res.status(500).json({ msg: 'Failed to create column' });
  }
};

exports.updateColumn = async (req, res) => {
  try {
    const { columnId } = req.params;
    const { name, statusMapping, order, wipLimit, color } = req.body;
    const col = await KanbanColumn.findByIdAndUpdate(
      columnId,
      { $set: { name, statusMapping, order, wipLimit, color } },
      { new: true }
    );
    if (!col) return res.status(404).json({ msg: 'Column not found' });
    res.json(col);
  } catch (err) {
    console.error('updateColumn error:', err);
    res.status(500).json({ msg: 'Failed to update column' });
  }
};

exports.deleteColumn = async (req, res) => {
  try {
    const { columnId } = req.params;
    const col = await KanbanColumn.findByIdAndDelete(columnId);
    if (!col) return res.status(404).json({ msg: 'Column not found' });
    // Unassign tasks from this column
    await Task.updateMany({ kanbanColumn: columnId }, { $set: { kanbanColumn: null, kanbanPosition: 0 } });
    res.json({ msg: 'Column deleted' });
  } catch (err) {
    console.error('deleteColumn error:', err);
    res.status(500).json({ msg: 'Failed to delete column' });
  }
};

exports.moveTask = async (req, res) => {
  try {
    const io = req.app.get('io');
    const { projectId } = req.params;
    const { taskId, fromColumnId, toColumnId, toIndex } = req.body;

    const task = await Task.findById(taskId);
    if (!task) return res.status(404).json({ msg: 'Task not found' });

    // Fetch tasks in both columns ordered
    const [fromTasks, toTasks] = await Promise.all([
      fromColumnId ? Task.find({ project: projectId, kanbanColumn: fromColumnId }).sort({ kanbanPosition: 1 }).select('_id').lean() : [],
      Task.find({ project: projectId, kanbanColumn: toColumnId }).sort({ kanbanPosition: 1 }).select('_id').lean()
    ]);

    // Remove from source array if applicable
    let toArray = toTasks.map(t => String(t._id));
    if (fromColumnId) {
      const fromArray = fromTasks.map(t => String(t._id)).filter(id => id !== String(task._id));
      // Reindex source
      await Promise.all(fromArray.map((id, idx) => Task.updateOne({ _id: id }, { $set: { kanbanPosition: idx } })));
    }

    // Insert into destination
    toArray.splice(Math.max(0, Math.min(toIndex || 0, toArray.length)), 0, String(task._id));
    await Promise.all(toArray.map((id, idx) => Task.updateOne({ _id: id }, { $set: { kanbanColumn: toColumnId, kanbanPosition: idx } })));

    // Optionally update status based on destination column mapping
    const destCol = await KanbanColumn.findById(toColumnId).lean();
    if (destCol?.statusMapping) {
      await Task.updateOne({ _id: task._id }, { $set: { status: destCol.statusMapping } });
    }

    const updated = await Task.findById(taskId).populate('assignedTo', 'name email');

    // Emit real-time update in project room
    try { io.to(`project_${projectId}`).emit('taskUpdated', updated); } catch (e) {}

    res.json({ ok: true, task: updated });
  } catch (err) {
    console.error('moveTask error:', err);
    res.status(500).json({ msg: 'Failed to move task' });
  }
};
