import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../user/user.entity';
import { Task } from '../task/task.entity';

@Entity()
export class TaskTime {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column('datetime', { nullable: false })
  declare date: Date;

  @Column({ name: 'time_spent', unsigned: true, nullable: false })
  declare timeSpent: number;

  @Column('varchar', { name: 'change_reason', length: 150, nullable: true })
  declare changeReason: string | null;

  @Column('datetime', { name: 'updated_at', nullable: true })
  declare updatedAt: string | null;

  @Column('datetime', { name: 'created_at', nullable: false })
  declare createdAt: string;

  @ManyToOne(() => User, (user) => user.taskAuthorTrackedTime, {
    nullable: false,
  })
  declare author: User;

  @ManyToOne(() => Task, (task) => task.taskTrackedTime, { nullable: false })
  declare task: Task;
}
