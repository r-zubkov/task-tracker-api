import { Injectable } from '@nestjs/common';
import { TaskStatus } from './task.entity';

@Injectable()
export class TaskFlowService {
  getNextStatuses = (currentTaskStatus: string): string[] => {
    switch (currentTaskStatus) {
      case 'new': {
        return [TaskStatus.inWork, TaskStatus.rejected, TaskStatus.delayed];
      }

      case 'in_work': {
        return [TaskStatus.completed, TaskStatus.delayed];
      }

      case 'completed': {
        return [TaskStatus.returned];
      }

      case 'delayed': {
        return [TaskStatus.inWork, TaskStatus.rejected];
      }

      case 'returned': {
        return [TaskStatus.inWork, TaskStatus.rejected];
      }

      case 'rejected': {
        return [];
      }
    }
    return [];
  };

  canTransitionTo(currentTaskStatus: string, newTaskStatus: string): boolean {
    return this.getNextStatuses(currentTaskStatus).includes(newTaskStatus);
  }
}
