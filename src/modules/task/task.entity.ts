import { Transform } from 'class-transformer';
import {
  Column,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { TaskComment } from '../task-comment/task-comment.entity';
import { TaskTimeEntry } from '../task-time-entry/task-time-entry.entity';
import { Project } from '../project/project.entity';

export enum TaskPriority {
  low = 'low',
  regular = 'regular',
  high = 'high',
}

export enum TaskStatus {
  new = 'new',
  inWork = 'in_work',
  delayed = 'delayed',
  rejected = 'rejected',
  completed = 'completed',
  returned = 'returned',
}

export const closedTaskStatuses = [TaskStatus.completed, TaskStatus.rejected];

@Entity()
@Index('IDX_task_project_created_id', ['project', 'createdAt', 'id'])
@Index('IDX_task_project_status_created_id', [
  'project',
  'status',
  'createdAt',
  'id',
])
@Index('IDX_task_project_priority_created_id', [
  'project',
  'priority',
  'createdAt',
  'id',
])
@Index('IDX_task_project_assignee_created_id', [
  'project',
  'assignee',
  'createdAt',
  'id',
])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column({ length: 50, nullable: false })
  declare name: string;

  @Column('enum', {
    enum: [TaskPriority.low, TaskPriority.regular, TaskPriority.high],
  })
  declare priority: TaskPriority;

  @Column('enum', {
    enum: [
      TaskStatus.new,
      TaskStatus.inWork,
      TaskStatus.delayed,
      TaskStatus.rejected,
      TaskStatus.completed,
      TaskStatus.returned,
    ],
    default: TaskStatus.new,
  })
  declare status: TaskStatus;

  @Column({ name: 'estimated_time', unsigned: true, nullable: false })
  declare estimatedTime: number;

  @Column('varchar', { length: 5000, nullable: true })
  declare description: string | null;

  @Column('datetime', { precision: 3, name: 'time_start', nullable: true })
  declare timeStart: Date | null;

  @Column('datetime', { precision: 3, name: 'time_end', nullable: true })
  declare timeEnd: Date | null;

  // Tasks returned before the cycle reset can still carry the previous dates.
  @Transform(
    ({ obj }: { obj: Task }) =>
      obj.status === TaskStatus.returned ? null : obj.startedAt,
    { toPlainOnly: true },
  )
  @Column('datetime', { precision: 3, name: 'started_at', nullable: true })
  declare startedAt: Date | null;

  @Transform(
    ({ obj }: { obj: Task }) =>
      obj.status === TaskStatus.completed ? obj.executedAt : null,
    { toPlainOnly: true },
  )
  @Column('datetime', { precision: 3, name: 'executed_at', nullable: true })
  declare executedAt: Date | null;

  @Column('datetime', { precision: 3, name: 'updated_at', nullable: true })
  declare updatedAt: Date | null;

  @Column('datetime', { precision: 3, name: 'created_at', nullable: false })
  declare createdAt: Date;

  @ManyToOne(() => Project, (project) => project.tasks, { nullable: false })
  declare project: Project;

  @ManyToOne(() => User, (user) => user.assignedTasks, { nullable: false })
  declare assignee: User;

  @ManyToOne(() => User, (user) => user.authoredTasks, { nullable: false })
  declare author: User;

  @OneToMany(() => TaskComment, (taskComment) => taskComment.task)
  declare taskComments: TaskComment[];

  @OneToMany(() => TaskTimeEntry, (taskTimeEntry) => taskTimeEntry.task)
  declare taskTrackedTime: TaskTimeEntry[];
}
