import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../shared/dto/page-query.dto';
import { PriorityType, TaskStatusType } from '../task.entity';

export class TaskQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  declare readonly assignee?: string;

  @IsOptional()
  @IsEnum(TaskStatusType)
  declare readonly status?: TaskStatusType;

  @IsOptional()
  @IsEnum(PriorityType)
  declare readonly priority?: PriorityType;
}
