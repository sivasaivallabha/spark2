import { IsUUID } from 'class-validator';

export class ReadMessageDto {

  @IsUUID('4', {
    message: 'Invalid match ID'
  })
  matchId!: string;

}