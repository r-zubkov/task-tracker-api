import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { User } from '../user/user.entity';
import { Project } from '../project/project.entity';

@Entity()
export class ProjectParticipant {
  @Column({ name: 'is_active', default: true })
  declare isActive: boolean;

  @PrimaryColumn('uuid', { name: 'user_id', length: 36 })
  @Exclude({ toPlainOnly: true })
  declare userId: string;

  @PrimaryColumn('uuid', { name: 'project_id', length: 36 })
  @Exclude({ toPlainOnly: true })
  declare projectId: string;

  @ManyToOne(() => User, (user) => user.projectParticipants, {
    nullable: false,
  })
  @JoinColumn({ name: 'user_id' })
  declare user: User;

  @ManyToOne(() => Project, (project) => project.projectParticipants, {
    nullable: false,
  })
  @JoinColumn({ name: 'project_id' })
  declare project: Project;

  @CreateDateColumn()
  declare created: Date;

  @UpdateDateColumn()
  declare updated: Date;

  get isActiveParticipant(): boolean {
    return this.isActive === true;
  }
}
