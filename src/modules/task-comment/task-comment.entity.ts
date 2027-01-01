import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from '../user/user.entity';
import { Task } from '../task/task.entity';

@Entity()
export class TaskComment {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column({ length: 1000, nullable: false })
  declare text: string;

  @Column('varchar', { name: 'change_reason', length: 150, nullable: true })
  declare changeReason: string | null;

  @Column('datetime', { precision: 3, name: 'updated_at', nullable: true })
  declare updatedAt: Date | null;

  @Column('datetime', { precision: 3, name: 'created_at', nullable: false })
  declare createdAt: Date;

  @ManyToOne(() => User, (user) => user.authoredComments, { nullable: false })
  declare author: User;

  @ManyToOne(() => Task, (task) => task.taskComments, { nullable: false })
  declare task: Task;
}
