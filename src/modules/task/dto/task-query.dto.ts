import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../shared/dto/page-query.dto';
import { TaskPriority, TaskStatus } from '../task.entity';

export class TaskQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  declare readonly assignee?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  declare readonly status?: TaskStatus;

  @IsOptional()
  @IsEnum(TaskPriority)
  declare readonly priority?: TaskPriority;
}
