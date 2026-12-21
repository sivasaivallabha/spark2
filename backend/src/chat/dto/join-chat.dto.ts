import { IsUUID } from 'class-validator';

export class JoinChatDto {

  @IsUUID('4', {
    message: 'Invalid match ID'
  })
  matchId!: string;

}