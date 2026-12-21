import {
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength
} from 'class-validator';

import { Transform } from 'class-transformer';

export class SendMessageDto {

  @IsUUID('4', {
    message: 'Invalid match ID'
  })
  matchId!: string;

  @IsUUID('4', {
    message: 'Invalid client message ID'
  })
  clientMessageId!: string;

  @Transform(({ value }) =>
    typeof value === 'string'
      ? value.trim()
      : value
  )
  @IsString({
    message: 'Message must be text'
  })
  @IsNotEmpty({
    message: 'Message cannot be empty'
  })
  @MaxLength(2000, {
    message: 'Message cannot exceed 2000 characters'
  })
  content!: string;

}