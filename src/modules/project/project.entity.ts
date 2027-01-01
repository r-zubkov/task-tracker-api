import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Task } from '../task/task.entity';
import { ProjectParticipant } from '../project-participant/project-participant.entity';

@Entity()
@Index('IDX_project_created_id', { synchronize: false })
export class Project {
  @PrimaryGeneratedColumn('uuid')
  declare id: string;

  @Column({ name: 'is_active', default: true })
  declare isActive: boolean;

  @Column({ length: 50, nullable: false })
  declare name: string;

  @Column('varchar', { length: 500, nullable: true })
  declare description: string | null;

  @CreateDateColumn()
  declare created: Date;

  @UpdateDateColumn()
  declare updated: Date;

  @ManyToOne(() => User, (user) => user.projectOwner, { nullable: false })
  @JoinColumn({ name: 'owner_id' })
  declare owner: User;

  @OneToMany(
    () => ProjectParticipant,
    (projectParticipant) => projectParticipant.project,
  )
  declare projectParticipants: ProjectParticipant[];

  @OneToMany(() => Task, (task) => task.project, { nullable: false })
  declare tasks: Task[];
}
