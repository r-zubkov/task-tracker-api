import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageQueryDto } from '../../../shared/dto/page-query.dto';
import { TaskPriority, TaskStatus } from '../task.entity';

export class TaskQueryDto extends PageQueryDto {
  @IsOptional()
  @IsUUID()
  @ApiPropertyOptional({
    format: 'uuid',
    example: 'e5cfca96-bc87-4d4a-9b6b-65933ccbdf8f',
  })
  declare readonly assignee?: string;

  @IsOptional()
  @IsEnum(TaskStatus)
  @ApiPropertyOptional({ enum: TaskStatus })
  declare readonly status?: TaskStatus;

  @IsOptional()
  @IsEnum(TaskPriority)
  @ApiPropertyOptional({ enum: TaskPriority })
  declare readonly priority?: TaskPriority;
}
