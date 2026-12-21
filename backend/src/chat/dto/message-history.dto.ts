import {
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min
} from 'class-validator';

import { Type } from 'class-transformer';

export class MessageHistoryDto {

  @IsUUID('4', {
    message: 'Invalid match ID'
  })
  matchId!: string;

  @IsOptional()
  @IsUUID('4', {
    message: 'Invalid cursor'
  })
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 30;

}