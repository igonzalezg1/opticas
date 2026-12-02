import { IsBoolean, IsOptional } from 'class-validator';
import { PageQueryDto } from '../common/pagination';
import { QueryBoolean } from '../sales/dto/query.dto';

export class NotificationQueryDto extends PageQueryDto {
  @IsOptional()
  @QueryBoolean()
  @IsBoolean()
  unread?: boolean;
}
