import { TaskFlowService } from './task-flow.service';
import { TaskStatusType } from './task.entity';

describe('TaskFlowService', () => {
  const taskFlow = new TaskFlowService();
  const {
    new: newTask,
    inWork,
    completed,
    delayed,
    rejected,
    returned,
  } = TaskStatusType;
  const transitions: [string, TaskStatusType[]][] = [
    [newTask, [inWork, rejected, delayed]],
    [inWork, [completed, delayed]],
    [completed, [returned]],
    [delayed, [inWork, rejected]],
    [rejected, []],
    [returned, [inWork, rejected]],
    ['unknown', []],
  ];

  it.each(transitions)(
    'allows only the valid transitions from %s',
    (from, to) => {
      const allowed = Object.values(TaskStatusType).filter((status) =>
        taskFlow.isAvailableNextStatus(from, status),
      );

      expect(new Set(allowed)).toEqual(new Set(to));
    },
  );
});
