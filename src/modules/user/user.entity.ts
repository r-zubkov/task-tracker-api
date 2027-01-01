import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Project } from '../project/project.entity';
import { Task } from '../task/task.entity';
import { TaskComment } from '../task-comment/task-comment.entity';
import { TaskTimeEntry } from '../task-time-entry/task-time-entry.entity';
import { ProjectParticipant } from '../project-participant/project-participant.entity';
import { Exclude } from 'class-transformer';

export enum UserRole {
  user = 'user',
  admin = 'admin',
}

@Entity()
@Index('IDX_user_created_id', { synchronize: false })
export class User {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column({ name: 'is_active', default: true })
  declare isActive: boolean;

  @Column('int', {
    name: 'token_version',
    unsigned: true,
    default: 0,
    select: false,
  })
  @Exclude()
  declare tokenVersion: number;

  @Column({ length: 32, unique: true, nullable: false })
  declare email: string;

  @Column({ length: 100, nullable: false })
  @Exclude()
  declare password: string;

  @Column('enum', {
    enum: [UserRole.user, UserRole.admin],
    default: UserRole.user,
  })
  declare role: UserRole;

  @Column({ name: 'first_name', length: 30, nullable: false })
  declare firstName: string;

  @Column('varchar', { name: 'middle_name', length: 30, nullable: true })
  declare middleName: string | null;

  @Column({ name: 'last_name', length: 30, nullable: false })
  declare lastName: string;

  @Column('date', { name: 'birth_date', nullable: true })
  declare birthDate: string | null;

  @Column('varchar', { length: 15, nullable: true })
  declare number: string | null;

  @Column('varchar', { length: 500, nullable: true })
  declare description: string | null;

  @CreateDateColumn()
  declare created: Date;

  @UpdateDateColumn()
  declare updated: Date;

  @OneToMany(() => Project, (projectOwner) => projectOwner.owner)
  declare projectOwner: Project[];

  @OneToMany(
    () => ProjectParticipant,
    (projectParticipant) => projectParticipant.user,
  )
  declare projectParticipants: ProjectParticipant[];

  @OneToMany(() => Task, (task) => task.author)
  declare authoredTasks: Task[];

  @OneToMany(() => TaskTimeEntry, (taskTimeEntry) => taskTimeEntry.author)
  declare authoredTimeEntries: TaskTimeEntry[];

  @OneToMany(() => Task, (task) => task.assignee)
  declare assignedTasks: Task[];

  @OneToMany(() => TaskComment, (comment) => comment.author)
  declare authoredComments: TaskComment[];

  get isAdmin(): boolean {
    return this.role === UserRole.admin;
  }
}
