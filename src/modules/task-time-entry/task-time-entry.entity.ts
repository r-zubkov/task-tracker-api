import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../user/user.entity';
import { Task } from '../task/task.entity';

@Entity('task_time')
export class TaskTimeEntry {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column('datetime', { precision: 3, nullable: false })
  declare date: Date;

  @Column({ name: 'time_spent', unsigned: true, nullable: false })
  declare timeSpent: number;

  @Column('varchar', { name: 'change_reason', length: 150, nullable: true })
  declare changeReason: string | null;

  @Column('datetime', { precision: 3, name: 'updated_at', nullable: true })
  declare updatedAt: Date | null;

  @Column('datetime', { precision: 3, name: 'created_at', nullable: false })
  declare createdAt: Date;

  @ManyToOne(() => User, (user) => user.authoredTimeEntries, {
    nullable: false,
  })
  declare author: User;

  @ManyToOne(() => Task, (task) => task.taskTrackedTime, { nullable: false })
  declare task: Task;
}
